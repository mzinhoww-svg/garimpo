import "server-only";

import Database from "better-sqlite3";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";

import { avisarSistema } from "@/lib/avisos";
import { ehDiaria, faltaCopia, nomeDeCopia, nomeNovo, sobrando } from "@/lib/copias-regras";
import { ehSqlite } from "@/lib/db";

/**
 * Cópia do banco SQLite, uma por dia, ao lado do banco (dados/copias).
 * Usa a cópia do próprio SQLite, que sai inteira mesmo com gente gravando, e só
 * vale depois de aberta e conferida. Com Postgres, a cópia é a do provedor.
 */

export type Copia = { arquivo: string; diaria: boolean; em: Date; bytes: number; negocios: number | null };

const banco = () => path.resolve((process.env.DATABASE_URL?.trim() || "file:./dados/garimpo.db").replace(/^file:(\/\/)?/, "").split("?")[0]);
const pasta = () => path.join(path.dirname(banco()), "copias");

// O relógio e as telas podem carregar este arquivo em separado: o estado é um só.
type Estado = { fila: Promise<unknown>; falha: { em: Date; erro: string } | null };
const estado = ((globalThis as unknown as { __copias?: Estado }).__copias ??= { fila: Promise.resolve(), falha: null });

const nomes = async () => (await readdir(pasta()).catch(() => [] as string[])).filter(nomeDeCopia);

function contarNegocios(arquivo: string): number | null {
  let b: Database.Database | null = null;
  try {
    b = new Database(arquivo, { readonly: true, fileMustExist: true });
    return (b.prepare('select count(*) as n from "Negocio"').get() as { n: number }).n;
  } catch {
    return null;
  } finally {
    b?.close();
  }
}

async function ficha(arquivo: string): Promise<Copia> {
  const caminho = path.join(pasta(), arquivo);
  const s = await stat(caminho);
  return { arquivo, diaria: ehDiaria(arquivo), em: s.mtime, bytes: s.size, negocios: contarNegocios(caminho) };
}

/** Da mais nova para a mais antiga. */
export async function listarCopias(): Promise<{ disponivel: boolean; copias: Copia[]; falha: Estado["falha"] }> {
  if (!ehSqlite()) return { disponivel: false, copias: [], falha: null };
  const copias = await Promise.all((await nomes()).map((n) => ficha(n).catch(() => null)));
  return { disponivel: true, copias: copias.filter((c) => c !== null).sort((a, b) => b.em.getTime() - a.em.getTime()), falha: estado.falha };
}

async function copiar(diaria: boolean): Promise<Copia> {
  const nome = nomeNovo(new Date(), diaria);
  const temporario = path.join(pasta(), `.${nome}.parte`);
  await mkdir(pasta(), { recursive: true });
  await rm(temporario, { force: true });
  try {
    const origem = new Database(banco(), { readonly: true, fileMustExist: true });
    try {
      await origem.backup(temporario);
    } finally {
      origem.close();
    }
    const copia = new Database(temporario);
    try {
      copia.pragma("journal_mode = DELETE"); // um arquivo só, sem -wal ao lado
      const conferido = copia.pragma("integrity_check", { simple: true });
      if (conferido !== "ok") throw new Error(`a cópia não passou na conferência: ${String(conferido).slice(0, 200)}`);
    } finally {
      copia.close();
    }
    await rename(temporario, path.join(pasta(), nome));
  } catch (e) {
    await rm(temporario, { force: true }).catch(() => null);
    throw e;
  }
  for (const velha of sobrando(await nomes())) await rm(path.join(pasta(), velha), { force: true });
  return ficha(nome);
}

/** Uma de cada vez. */
export function fazerCopia(diaria = false): Promise<Copia> {
  if (!ehSqlite()) return Promise.reject(new Error("O banco é Postgres: use a cópia do provedor."));
  const vez = estado.fila.then(() => copiar(diaria));
  estado.fila = vez.catch(() => null);
  return vez;
}

const NOVA_TENTATIVA_MS = 3_600_000;

/** Chamada pelo relógio do sistema: faz a cópia do dia se ela falta. Na falha, avisa e tenta de novo em 1 hora. */
export async function cuidarDasCopias() {
  if (!ehSqlite()) return;
  if (estado.falha && Date.now() - estado.falha.em.getTime() < NOVA_TENTATIVA_MS) return;
  if (!faltaCopia(new Date(), await nomes())) return;
  try {
    const c = await fazerCopia(true);
    estado.falha = null;
    console.log(`[copias] ${c.arquivo}: ${c.negocios ?? "?"} negócios, ${Math.round(c.bytes / 1024)} KB`);
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    estado.falha = { em: new Date(), erro };
    console.error("[copias]", erro);
    await avisarSistema("copia_falhou", `*Garimpo: a cópia diária da base falhou*\n\nMotivo: ${erro.slice(0, 300)}\n\nO sistema tenta de novo a cada hora. As cópias anteriores continuam guardadas.`, 20 * 3_600_000);
  }
}

/** Caminho no disco, só para nomes gerados aqui. */
export async function caminhoDaCopia(arquivo: string): Promise<{ caminho: string; bytes: number } | null> {
  if (!ehSqlite() || !nomeDeCopia(arquivo)) return null;
  const caminho = path.join(pasta(), arquivo);
  const s = await stat(caminho).catch(() => null);
  return s?.isFile() ? { caminho, bytes: s.size } : null;
}
