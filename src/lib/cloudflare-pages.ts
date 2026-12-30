import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { blake3Hex } from "@/lib/blake3";
import { enderecoPublico, integracao } from "@/lib/config";
import { db } from "@/lib/db";
import { arquivosDoEstudio, branchDoLink, branchDoSlug, comFotosJunto } from "@/lib/endereco-previa";
import { paginaSimples } from "@/lib/html-seguro";
import { renderizarPrevia } from "@/lib/previas";
import { comRastreio, scriptRastreio } from "@/lib/rastreamento";

/**
 * Prévias no Cloudflare Pages (upload direto, o mesmo caminho do `wrangler pages deploy`):
 * cada prévia é um deploy num branch próprio do projeto, então ganha o endereço
 * <slug>.<projeto>.pages.dev e fica no ar mesmo com o Garimpo desligado.
 */

const API = "https://api.cloudflare.com/client/v4";
const PROJETO_PADRAO = "garimpo-previas";

type Cfg = { accountId: string; apiToken: string; projeto: string; automatico: boolean };
type Resposta<T> = { success: boolean; errors?: { code: number; message: string }[]; result: T };

export class CloudflareErro extends Error {}

export async function configPages(): Promise<Cfg | null> {
  const v = await integracao("publicacao", "cloudflare_pages");
  if (!v?.accountId || !v?.apiToken) return null;
  const projeto = String(v.projeto ?? "").trim().toLowerCase() || PROJETO_PADRAO;
  return { accountId: String(v.accountId).trim(), apiToken: String(v.apiToken).trim(), projeto, automatico: v.automatico === true };
}

async function chamar<T>(cfg: Cfg | { apiToken: string }, caminho: string, init: RequestInit = {}, token?: string): Promise<{ status: number; corpo: Resposta<T> }> {
  const r = await fetch(`${API}${caminho}`, {
    ...init,
    headers: { authorization: `Bearer ${token ?? cfg.apiToken}`, ...(init.body && typeof init.body === "string" ? { "content-type": "application/json" } : {}), ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(60_000),
    cache: "no-store",
  });
  const corpo = (await r.json().catch(() => ({ success: false, errors: [{ code: r.status, message: `HTTP ${r.status}` }] }))) as Resposta<T>;
  return { status: r.status, corpo };
}

const erroDe = (c: Resposta<unknown>, status: number) => c.errors?.map((e) => e.message).join(" · ") || `Cloudflare respondeu ${status}.`;

async function garantirProjeto(cfg: Cfg) {
  const caminho = `/accounts/${cfg.accountId}/pages/projects/${cfg.projeto}`;
  const r = await chamar<{ name: string; subdomain: string }>(cfg, caminho);
  if (r.corpo.success) return r.corpo.result;
  if (r.status !== 404) throw new CloudflareErro(erroDe(r.corpo, r.status));
  const c = await chamar<{ name: string; subdomain: string }>(cfg, `/accounts/${cfg.accountId}/pages/projects`, { method: "POST", body: JSON.stringify({ name: cfg.projeto, production_branch: "main" }) });
  if (!c.corpo.success) throw new CloudflareErro(`Não consegui criar o projeto "${cfg.projeto}": ${erroDe(c.corpo, c.status)}`);
  return c.corpo.result;
}

type Arquivo = { caminho: string; conteudo: string | Buffer; tipo: string };

/** Hash que o Pages usa para cada arquivo: BLAKE3(base64 do conteúdo + extensão), 32 hex. */
function hashDo(a: Arquivo) {
  const b64 = Buffer.from(a.conteudo).toString("base64");
  const ext = a.caminho.includes(".") ? a.caminho.slice(a.caminho.lastIndexOf(".") + 1) : "";
  return { b64, hash: blake3Hex(Buffer.from(b64 + ext)).slice(0, 32) };
}

/** Sobe os arquivos e cria o deploy no branch. Devolve o endereço fixo do branch. */
async function publicar(cfg: Cfg, branch: string, arquivos: Arquivo[], mensagem: string, headers?: string): Promise<string> {
  const projeto = await garantirProjeto(cfg);
  const tk = await chamar<{ jwt: string }>(cfg, `/accounts/${cfg.accountId}/pages/projects/${cfg.projeto}/upload-token`);
  if (!tk.corpo.success) throw new CloudflareErro(erroDe(tk.corpo, tk.status));
  const jwt = tk.corpo.result.jwt;
  const itens = arquivos.map((a) => ({ a, ...hashDo(a) }));
  const hashes = itens.map((i) => i.hash);

  const faltam = await chamar<string[]>(cfg, "/pages/assets/check-missing", { method: "POST", body: JSON.stringify({ hashes }) }, jwt);
  if (!faltam.corpo.success) throw new CloudflareErro(erroDe(faltam.corpo, faltam.status));
  const subir = itens.filter((i) => faltam.corpo.result.includes(i.hash));
  if (subir.length) {
    const up = await chamar<unknown>(
      cfg,
      "/pages/assets/upload",
      { method: "POST", body: JSON.stringify(subir.map((i) => ({ key: i.hash, value: i.b64, metadata: { contentType: i.a.tipo }, base64: true }))) },
      jwt,
    );
    if (!up.corpo.success) throw new CloudflareErro(erroDe(up.corpo, up.status));
  }
  await chamar(cfg, "/pages/assets/upsert-hashes", { method: "POST", body: JSON.stringify({ hashes }) }, jwt).catch(() => null);

  const form = new FormData();
  form.append("manifest", JSON.stringify(Object.fromEntries(itens.map((i) => [`/${i.a.caminho}`, i.hash]))));
  form.append("branch", branch);
  form.append("commit_message", mensagem.slice(0, 300));
  form.append("commit_dirty", "true");
  // _headers não é arquivo do site: vai como campo do deploy (como o wrangler faz).
  if (headers) form.append("_headers", new Blob([headers], { type: "text/plain" }), "_headers");
  const d = await chamar<{ url: string; aliases?: string[] | null }>(cfg, `/accounts/${cfg.accountId}/pages/projects/${cfg.projeto}/deployments`, { method: "POST", body: form });
  if (!d.corpo.success) throw new CloudflareErro(erroDe(d.corpo, d.status));
  // O alias do branch não muda entre deploys (o url de cada deploy muda).
  return d.corpo.result.aliases?.[0] || `https://${branchDoSlug(branch)}.${projeto.subdomain || `${cfg.projeto}.pages.dev`}`;
}

/** Outra prévia usa este endereço? */
const outraNoEndereco = async (id: string, link: string, soAtivas: boolean) =>
  !!(await db.previa.findFirst({ where: { id: { not: id }, linkPublico: link, ...(soAtivas ? { status: { not: "DESCARTADA" } } : {}) }, select: { id: true } }));

/** Endereço já publicado não muda (o cliente pode ter o link), a não ser que outra prévia ativa o use. */
async function branchDaPrevia(p: { id: string; slug: string; linkPublico: string | null }) {
  const atual = p.linkPublico && branchDoLink(p.linkPublico);
  if (atual && !(await outraNoEndereco(p.id, p.linkPublico!, true))) return atual;
  const novo = branchDoSlug(p.slug);
  const ocupado = novo === atual || (await db.previa.findFirst({ where: { id: { not: p.id }, linkPublico: { startsWith: `https://${novo}.` } }, select: { id: true } }));
  return ocupado ? branchDoSlug(`${p.slug}-${p.id.slice(-8)}`) : novo;
}

/** Endereço público do painel (https), se houver: sem ele a prévia no Cloudflare não tem para onde avisar. */
async function basePublica() {
  const base = await enderecoPublico().catch(() => "");
  return /^https:\/\//.test(base) && !/localhost|127\.0\.0\.1/.test(base) ? base : "";
}

/** Contador de visitas e rastreamento (cliques, rolagem, tempo): só com endereço público em https. */
async function pixelDeVisita(slug: string) {
  const base = await basePublica();
  if (!base) return "";
  return scriptRastreio(`${base}/p/${encodeURIComponent(slug)}/evento`, "cloudflare") + `<img src="${base}/p/${encodeURIComponent(slug)}/visita" alt="" width="1" height="1" style="position:absolute;left:-9999px" referrerpolicy="no-referrer-when-downgrade">`;
}

const TIPOS: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", woff2: "font/woff2" };

/** Fotos e fontes do Estúdio sobem com a página: abre mais rápido e não depende do painel. O Cloudflare só recebe as que ainda não tem. */
async function arquivosDaPagina(html: string): Promise<Arquivo[]> {
  const lidos = await Promise.all(
    arquivosDoEstudio(html.replace(/<meta property="og:image"[^>]*>/, "")).map(async (c) => {
      // Faltou no disco: a página busca no painel.
      const conteudo = await readFile(join(process.cwd(), "public", c)).catch(() => null);
      return conteudo && { caminho: c.slice(1), conteudo, tipo: TIPOS[c.slice(c.lastIndexOf(".") + 1)] };
    }),
  );
  return lidos.filter((a) => a !== null);
}

/** Publica (ou republica) uma prévia no Cloudflare Pages e guarda o endereço. */
export async function publicarPrevia(previaId: string): Promise<{ link: string }> {
  const cfg = await configPages();
  if (!cfg) throw new CloudflareErro("Ligue o Cloudflare Pages em Conexões → Publicação.");
  const p = await db.previa.findUnique({ where: { id: previaId }, select: { id: true, slug: true, linkPublico: true, negocio: { select: { nome: true } } } });
  if (!p) throw new CloudflareErro("Prévia não encontrada.");
  const pagina = await renderizarPrevia(p.slug, false);
  if (pagina === null || pagina === "expirada") throw new CloudflareErro("Essa prévia está expirada ou descartada: gere outra para publicar.");
  const junto = await arquivosDaPagina(pagina);
  const html = comFotosJunto(pagina, await basePublica(), junto.map((a) => `/${a.caminho}`));
  const pixel = await pixelDeVisita(p.slug);
  const final = pixel ? comRastreio(html, pixel) : html;
  const link = await publicar(
    cfg,
    await branchDaPrevia(p),
    [{ caminho: "index.html", conteudo: final, tipo: "text/html" }, ...junto],
    `Prévia de ${p.negocio.nome}`,
    "/*\n  X-Robots-Tag: noindex\n  Referrer-Policy: strict-origin-when-cross-origin\n/modelos/*\n  Cache-Control: public, max-age=604800\n",
  );
  await db.previa.update({ where: { id: p.id }, data: { linkPublico: link, publicadaEm: new Date() } });
  return { link };
}

/** Troca a prévia publicada por um aviso de "fora do ar" (expirada ou descartada). */
export async function tirarPreviaDoAr(previaId: string) {
  const cfg = await configPages();
  const p = await db.previa.findUnique({ where: { id: previaId }, select: { id: true, slug: true, linkPublico: true } });
  if (!cfg || !p?.linkPublico) return;
  // Endereço dividido com outra prévia ativa: tirar do ar derrubaria a dela.
  const branch = branchDoLink(p.linkPublico) ?? branchDoSlug(p.slug);
  if (!(await outraNoEndereco(p.id, p.linkPublico, true))) await publicar(cfg, branch, [{ caminho: "index.html", conteudo: paginaSimples("Prévia fora do ar", "Esta prévia ficou no ar pelo tempo combinado. Peça um link novo."), tipo: "text/html" }], "Prévia retirada");
  await db.previa.update({ where: { id: p.id }, data: { publicadaEm: null } });
}

/** Link que vai para o cliente: o do Cloudflare quando houver, senão o do painel. */
export async function linkParaCliente(p: { slug: string; linkPublico?: string | null }, req?: Request) {
  return p.linkPublico || `${await enderecoPublico(req)}/p/${p.slug}`;
}

/** Teste da conexão: confere o token e o acesso aos projetos, sem publicar nada. */
export async function testarPages(): Promise<{ ok: boolean; mensagem: string }> {
  const cfg = await configPages();
  if (!cfg) return { ok: false, mensagem: "Preencha o Account ID e o API token." };
  const r = await chamar<{ name: string; subdomain: string }>(cfg, `/accounts/${cfg.accountId}/pages/projects/${cfg.projeto}`);
  if (r.corpo.success) return { ok: true, mensagem: `Conectado. As prévias vão para *.${r.corpo.result.subdomain}.` };
  if (r.status === 404) {
    const lista = await chamar<unknown[]>(cfg, `/accounts/${cfg.accountId}/pages/projects`);
    if (lista.corpo.success) return { ok: true, mensagem: `Conectado. O projeto "${cfg.projeto}" ainda não existe: é criado na primeira publicação (${cfg.projeto}.pages.dev).` };
    return { ok: false, mensagem: erroDe(lista.corpo, lista.status) };
  }
  return { ok: false, mensagem: r.status === 403 || r.status === 401 ? "O Cloudflare recusou o token: ele precisa da permissão Cloudflare Pages → Edit nesta conta." : erroDe(r.corpo, r.status) };
}
