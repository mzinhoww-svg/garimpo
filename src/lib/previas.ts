import "server-only";

import { aleatorio } from "@/lib/cripto";
import { configGeral, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { ramoEstudioDe } from "@/lib/estudio/escolha";
import { montarPagina, ramoDoEstudio } from "@/lib/estudio/pagina";
import { aplicarTrocas, preencher, valoresDoNegocio, type Troca } from "@/lib/modelos";
import { garantirModelosProntos } from "@/lib/semente";
import { avancarEtapa, registrarEvento, type Autor } from "@/lib/negocios";

const slugDe = (nome: string) =>
  nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "previa";

/** O modelo do Estúdio para o ramo do negócio, quando ninguém escolheu um. */
export async function modeloDoRamo(negocioId: string): Promise<string> {
  const n = await db.negocio.findUnique({ where: { id: negocioId }, select: { nome: true, categoria: true } });
  if (!n) throw new Error("Negócio não encontrado.");
  const ramo = ramoEstudioDe(n.categoria, n.nome);
  await garantirModelosProntos();
  const m = ramo && (await db.modelo.findUnique({ where: { slug: `estudio-${ramo}` }, select: { id: true, ativo: true } }));
  if (!m || !m.ativo) throw new Error("O Estúdio não tem modelo para esse ramo. Escolha um modelo em GET /api/v1/modelos e mande o modeloId.");
  return m.id;
}

export async function gerarPrevia(negocioId: string, modeloId: string, valores: Record<string, string>, autor: Autor) {
  const [n, m, geral] = await Promise.all([
    db.negocio.findUnique({ where: { id: negocioId }, select: { id: true, nome: true } }),
    db.modelo.findUnique({ where: { id: modeloId }, select: { id: true, nome: true } }),
    configGeral(),
  ]);
  if (!n) throw new Error("Negócio não encontrado.");
  if (!m) throw new Error("Modelo não encontrado.");
  const slug = `${slugDe(n.nome)}-${aleatorio(4).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "x"}`;
  const previa = await db.previa.create({
    data: {
      slug,
      modeloId: m.id,
      negocioId: n.id,
      valores: JSON.stringify(valores ?? {}),
      expiraEm: new Date(Date.now() + Math.max(1, geral.validadePreviaDias) * 86_400_000),
    },
  });
  await registrarEvento({ negocioId: n.id, ...autor, tipo: "PREVIA_GERADA", texto: `Prévia gerada com o modelo "${m.nome}"` });
  await avancarEtapa(n.id, "PREVIA_PRONTA", autor);
  // Cloudflare Pages com "publicar sozinho": a prévia já nasce no ar lá (falha não impede a prévia local).
  try {
    const cf = await import("@/lib/cloudflare-pages");
    if ((await cf.configPages())?.automatico) {
      const { link } = await cf.publicarPrevia(previa.id);
      return { ...previa, linkPublico: link };
    }
  } catch (e) {
    await registrarEvento({ negocioId: n.id, ...autor, tipo: "NOTA", texto: `Não publiquei a prévia no Cloudflare: ${e instanceof Error ? e.message : String(e)}` }).catch(() => null);
  }
  return previa;
}

export async function linkDaPrevia(slug: string, req?: Request) {
  // Publicada no Cloudflare Pages: o cliente recebe o link de lá.
  const p = await db.previa.findUnique({ where: { slug }, select: { linkPublico: true } });
  return p?.linkPublico || `${await enderecoPublico(req)}/p/${slug}`;
}

/** Null se o sistema não tem endereço público: um link de localhost não abre no celular de ninguém. Vale por pelo menos uma semana: a prévia perto de vencer (ou vencida) ganha prazo novo. */
export async function linkValido(p: { id: string; slug: string; expiraEm: Date }): Promise<{ link: string; ate: Date } | null> {
  const link = await linkDaPrevia(p.slug);
  if (!/^https:\/\/[^/]*\.[a-z]/i.test(link)) return null;
  let ate = p.expiraEm;
  if (ate.getTime() < Date.now() + 7 * 86_400_000) {
    ate = new Date(Date.now() + Math.max(8, (await configGeral()).validadePreviaDias) * 86_400_000);
    await db.previa.update({ where: { id: p.id }, data: { expiraEm: ate } });
  }
  return { link, ate };
}

/** HTML final da prévia (null se não existe; "expirada" depois do prazo). */
export async function renderizarPrevia(slug: string, contarVisita = false): Promise<string | null | "expirada"> {
  const p = await db.previa.findUnique({ where: { slug }, include: { modelo: true, negocio: true } });
  if (!p || p.status === "DESCARTADA") return null;
  if (p.expiraEm < new Date()) return "expirada";
  if (contarVisita) await db.previa.update({ where: { id: p.id }, data: { visitas: { increment: 1 }, vistaEm: new Date() } }).catch(() => null);
  let extra: Record<string, string> = {};
  try {
    extra = JSON.parse(p.valores);
  } catch {
    /* valores inválidos: só os do negócio */
  }
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(p.modelo.trocas);
  } catch {
    /* sem trocas */
  }
  const base = valoresDoNegocio(p.negocio);
  const valores = { ...base, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== "")) };
  const ramo = ramoDoEstudio(p.modelo.html);
  return ramo ? montarPagina(ramo, valores) : preencher(aplicarTrocas(p.modelo.html, trocas), valores);
}
