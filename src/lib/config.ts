import "server-only";
import { OFERTA_PADRAO, type Oferta } from "@/lib/oferta";
import { PRECOS_PADRAO, type ConfigPrecos } from "@/lib/precos-regras";

import { cifrar, decifrar } from "@/lib/cripto";
import { GRUPOS, provedor, type GrupoId } from "@/lib/catalogo";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/**
 * Configurações guardadas na tabela Config.
 *   integracao.{grupo}.{provedor} → { campo: valor } (secretos cifrados)
 *   ativo.{grupo}                 → "id do provedor ativo"
 *   conversa                      → travas do envio
 *   geral                         → nome do sistema e endereço público
 */

export type Valores = Record<string, string | boolean | string[]>;

type Cliente = Prisma.TransactionClient | typeof db;

async function lerBruto(chave: string, c: Cliente = db): Promise<string | null> {
  return (await c.config.findUnique({ where: { chave } }))?.valor ?? null;
}

async function gravar(chave: string, valor: string, c: Cliente = db) {
  await c.config.upsert({ where: { chave }, update: { valor }, create: { chave, valor } });
}

async function lerJson<T>(chave: string, padrao: T, c: Cliente = db): Promise<T> {
  const v = await lerBruto(chave, c);
  if (!v) return padrao;
  try {
    return { ...padrao, ...JSON.parse(v) };
  } catch {
    return padrao;
  }
}

// ---------------------------------------------------------------- integrações

/**
 * Rastro e WhatsApp (Baileys) vêm pré-ligados pelo .env que o `npm run setup`
 * escreve: assim funcionam na primeira vez, sem colar token nenhum.
 */
function doAmbiente(g: GrupoId, p: string): Valores | null {
  if (g === "rastro" && p === "rastro" && process.env.RASTRO_TOKEN) return { url: process.env.RASTRO_URL || "http://127.0.0.1:4310", token: process.env.RASTRO_TOKEN };
  if (g === "whatsapp" && p === "baileys" && process.env.WHATSAPP_TOKEN) return { url: process.env.WHATSAPP_URL || "http://127.0.0.1:4320", token: process.env.WHATSAPP_TOKEN };
  if (g === "voz" && p === "local" && process.env.VOZ_TOKEN) return { url: process.env.VOZ_URL || "http://127.0.0.1:4330", token: process.env.VOZ_TOKEN, voz: "dii", velocidade: "1.0" };
  return null;
}

/** Valores do provedor, com os secretos já decifrados (uso no servidor). */
export async function integracao(g: GrupoId, p: string): Promise<Valores | null> {
  const bruto = await lerBruto(`integracao.${g}.${p}`);
  if (!bruto) return doAmbiente(g, p);
  const v = JSON.parse(bruto) as Valores;
  const def = provedor(g, p);
  for (const c of def?.campos ?? []) {
    if (c.secreto && typeof v[c.id] === "string" && v[c.id]) v[c.id] = (await decifrar(v[c.id] as string)) ?? "";
  }
  return v;
}

/** Provedor ativo e os valores dele; null quando nada está ligado. */
export async function ativo(g: GrupoId): Promise<{ id: string; valores: Valores } | null> {
  const padrao = GRUPOS.find((x) => x.id === g)!.multiplo ? (g === "rastro" && process.env.RASTRO_TOKEN ? "rastro" : g === "whatsapp" && process.env.WHATSAPP_TOKEN ? "baileys" : g === "voz" && process.env.VOZ_TOKEN ? "local" : null) : GRUPOS.find((x) => x.id === g)!.provedores[0].id;
  const id = (await lerBruto(`ativo.${g}`)) ?? padrao;
  if (!id) return null;
  const valores = await integracao(g, id);
  return valores ? { id, valores } : null;
}

export async function definirAtivo(g: GrupoId, p: string | null) {
  if (p === null) await db.config.deleteMany({ where: { chave: `ativo.${g}` } });
  else await gravar(`ativo.${g}`, p);
}

/**
 * Salva os campos de um provedor. Secreto vazio mantém o que já estava
 * (a tela nunca recebe o valor de volta).
 */
export async function salvarIntegracao(g: GrupoId, p: string, entrada: Valores) {
  const def = provedor(g, p);
  if (!def) throw new Error("Provedor desconhecido");
  const atual = (await integracao(g, p)) ?? {};
  const saida: Valores = {};
  for (const c of def.campos) {
    let v = entrada[c.id];
    if (c.tipo === "booleano") v = v === true || v === "true" || v === "on";
    else if (typeof v === "string") v = v.trim();
    if (c.secreto) {
      const valor = typeof v === "string" && v ? v : (atual[c.id] as string | undefined) ?? "";
      saida[c.id] = valor ? await cifrar(valor) : "";
    } else saida[c.id] = v ?? "";
  }
  await gravar(`integracao.${g}.${p}`, JSON.stringify(saida));
}

export async function apagarIntegracao(g: GrupoId, p: string) {
  await db.config.deleteMany({ where: { chave: `integracao.${g}.${p}` } });
  if ((await lerBruto(`ativo.${g}`)) === p) await definirAtivo(g, null);
}

export type ResumoCampo = { id: string; preenchido: boolean; mostra: string };

/** O que a tela pode ver: valores comuns inteiros, secretos só os 4 últimos. */
export async function resumoIntegracoes() {
  const linhas = await db.config.findMany({ where: { chave: { startsWith: "integracao." } } });
  const ativos = await db.config.findMany({ where: { chave: { startsWith: "ativo." } } });
  const r: Record<string, { ativo: string | null; provedores: Record<string, Record<string, ResumoCampo>> }> = {};
  for (const g of GRUPOS) {
    r[g.id] = { ativo: ativos.find((a) => a.chave === `ativo.${g.id}`)?.valor ?? null, provedores: {} };
    if (!g.multiplo && linhas.some((l) => l.chave === `integracao.${g.id}.${g.provedores[0].id}`)) r[g.id].ativo = g.provedores[0].id;
  }
  for (const [g, p] of [["rastro", "rastro"], ["whatsapp", "baileys"], ["voz", "local"]] as [GrupoId, string][]) {
    const amb = doAmbiente(g, p);
    if (!amb || linhas.some((l) => l.chave === `integracao.${g}.${p}`)) continue;
    r[g].provedores[p] = { url: { id: "url", preenchido: true, mostra: String(amb.url) }, token: { id: "token", preenchido: true, mostra: `••••${String(amb.token).slice(-4)} (.env)` }, ...(amb.voz ? { voz: { id: "voz", preenchido: true, mostra: String(amb.voz) } } : {}) };
    if (!r[g].ativo) r[g].ativo = p;
  }
  for (const l of linhas) {
    const [, g, p] = l.chave.split(".") as [string, GrupoId, string];
    const def = provedor(g, p);
    if (!def || !r[g]) continue;
    const v = JSON.parse(l.valor) as Valores;
    const campos: Record<string, ResumoCampo> = {};
    for (const c of def.campos) {
      const bruto = v[c.id];
      if (c.secreto) {
        const claro = typeof bruto === "string" && bruto ? ((await decifrar(bruto)) ?? "") : "";
        campos[c.id] = { id: c.id, preenchido: !!claro, mostra: claro ? `••••${claro.slice(-4)}` : "" };
      } else {
        campos[c.id] = { id: c.id, preenchido: bruto !== "" && bruto !== undefined && bruto !== false, mostra: typeof bruto === "boolean" ? String(bruto) : Array.isArray(bruto) ? bruto.join(", ") : (bruto ?? "") };
      }
    }
    r[g].provedores[p] = campos;
  }
  return r;
}

// ---------------------------------------------------------------- conversa

export type ConfigConversa = {
  pausado: boolean;
  somenteTeste: boolean;
  numerosTeste: string[];
  limiteDia: number;
  intervaloMinSeg: number;
  intervaloMaxSeg: number;
  proximoEnvioEm: string | null;
};

export const CONVERSA_PADRAO: ConfigConversa = {
  pausado: true,
  somenteTeste: true,
  numerosTeste: [],
  limiteDia: 20,
  intervaloMinSeg: 180,
  intervaloMaxSeg: 480,
  proximoEnvioEm: null,
};

export const configConversa = (c: Cliente = db) => lerJson("conversa", CONVERSA_PADRAO, c);
export async function salvarConversa(c: Partial<ConfigConversa>, tx?: Prisma.TransactionClient) {
  if (tx) return gravar("conversa", JSON.stringify({ ...(await configConversa(tx)), ...c }), tx);
  // Mesma tranca do envio: mudar uma trava não apaga o horário que um envio acabou de marcar.
  await db.$transaction(async (t) => {
    await trancarEnvio(t);
    await salvarConversa(c, t);
  });
}

/**
 * Uma reserva de envio por vez. Gravar esta linha segura as outras transações
 * até esta terminar, no SQLite e no Postgres.
 */
export async function trancarEnvio(tx: Prisma.TransactionClient) {
  await gravar("trancaEnvio", new Date().toISOString(), tx);
}

/** Régua de comunicação (página Régua). Nasce desligada. */
export type ConfigRegua = {
  ligada: boolean;
  /** Primeira vez que foi ligada: conta as semanas do ritmo. */
  ligadaEm: string | null;
  /** Quantas mensagens saem só depois de o dono aprovar uma a uma. */
  revisar: number;
  /** Limite por dia na 1ª, na 2ª e da 3ª semana em diante. */
  ritmo: number[];
  /** Quantos degraus do ritmo já foram aplicados ao limite por dia. */
  degrau: number;
  /** Parte do limite por dia que pode ser contato novo, em %. */
  novosPct: number;
  intervaloMinSeg: number;
  intervaloMaxSeg: number;
  proximoToqueEm: string | null;
  /** Religada depois de uma parada: os pedidos para parar de antes disso não contam de novo. */
  contarDesde: string | null;
  /** Por que ela se desligou sozinha. */
  parada: { motivo: string; em: string } | null;
};
export const REGUA_PADRAO: ConfigRegua = { ligada: false, ligadaEm: null, revisar: 20, ritmo: [20, 30, 40], degrau: 0, novosPct: 30, intervaloMinSeg: 180, intervaloMaxSeg: 480, proximoToqueEm: null, contarDesde: null, parada: null };
export const configRegua = (c: Cliente = db) => lerJson("regua", REGUA_PADRAO, c);
export async function salvarRegua(c: Partial<ConfigRegua>, tx?: Prisma.TransactionClient) {
  if (tx) return gravar("regua", JSON.stringify({ ...(await configRegua(tx)), ...c }), tx);
  await db.$transaction(async (t) => {
    await trancarEnvio(t);
    await salvarRegua(c, t);
  });
}

/** Preço cheio e os degraus de desconto (página Régua). */
export const configPrecos = (c: Cliente = db) => lerJson<ConfigPrecos>("precos", PRECOS_PADRAO, c);
export const salvarPrecos = async (c: Partial<ConfigPrecos>) => gravar("precos", JSON.stringify({ ...(await configPrecos()), ...c }));

/** Aviso no WhatsApp pessoal do dono quando alguém precisa dele. */
export type ConfigAvisos = { ligado: boolean; numero: string };
export const configAvisos = () => lerJson<ConfigAvisos>("avisos", { ligado: false, numero: "" });
export const salvarAvisos = async (c: Partial<ConfigAvisos>) => gravar("avisos", JSON.stringify({ ...(await configAvisos()), ...c }));

/** Resumo das vendas no WhatsApp do dono, toda segunda. */
export const configResumo = () => lerJson<{ ligado: boolean }>("resumoSemanal", { ligado: true });
export const salvarResumo = (ligado: boolean) => gravar("resumoSemanal", JSON.stringify({ ligado }));

// ---------------------------------------------------------------- geral

export type ConfigGeral = { nomeSistema: string; appUrl: string; validadePreviaDias: number };
export const GERAL_PADRAO: ConfigGeral = { nomeSistema: "Garimpo", appUrl: "", validadePreviaDias: 30 };
export const configGeral = () => lerJson("geral", GERAL_PADRAO);
export const configOferta = async () => ({ ...OFERTA_PADRAO, ...(await lerJson("oferta", OFERTA_PADRAO)) });
export const salvarOferta = (o: Oferta) => gravar("oferta", JSON.stringify(o));
export async function salvarGeral(c: Partial<ConfigGeral>) {
  await gravar("geral", JSON.stringify({ ...(await configGeral()), ...c }));
}

/** Endereço público: o que foi salvo, APP_URL, ou o da própria requisição. */
export async function enderecoPublico(req?: Request): Promise<string> {
  const salvo = (await configGeral()).appUrl || process.env.APP_URL || "";
  if (salvo) return salvo.replace(/\/+$/, "");
  const h = req?.headers ?? (await import("next/headers").then((m) => m.headers()).catch(() => null));
  if (h) {
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (host) return `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https")}://${host}`;
  }
  return "http://localhost:3000";
}

/** A instalação terminou? (Existe ao menos um usuário.) */
export async function instalado() {
  return (await db.usuario.count()) > 0;
}

export async function marcarPasso(passo: string) {
  const feitos = await lerJson<{ passos: string[] }>("instalacao", { passos: [] });
  if (!feitos.passos.includes(passo)) feitos.passos.push(passo);
  await gravar("instalacao", JSON.stringify(feitos));
}
export const passosFeitos = async () => (await lerJson<{ passos: string[] }>("instalacao", { passos: [] })).passos;
