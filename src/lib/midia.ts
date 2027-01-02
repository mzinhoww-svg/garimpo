import "server-only";

import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Áudios das conversas (recebidos e gerados pela voz), em dados/midia/.
 * O painel e a API abrem em /api/midia/{arquivo} (com login ou chave gar_).
 * Na Vercel o disco some a cada deploy: a transcrição fica no banco, o som não.
 */

const PASTA = path.join(process.cwd(), "dados", "midia");
const EXT: Record<string, string> = { "audio/ogg": "ogg", "audio/opus": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/webm": "webm", "audio/amr": "amr" };
export const MIME: Record<string, string> = { ogg: "audio/ogg", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", wav: "audio/wav", webm: "audio/webm", amr: "audio/amr" };

export const mimeBase = (mime?: string | null) => (mime ?? "audio/ogg").split(";")[0].trim().toLowerCase();

export async function salvarMidia(dados: Buffer, mime?: string | null): Promise<string> {
  await mkdir(PASTA, { recursive: true });
  const nome = `${Date.now().toString(36)}-${randomBytes(6).toString("hex")}.${EXT[mimeBase(mime)] ?? "ogg"}`;
  await writeFile(path.join(PASTA, nome), dados);
  return nome;
}

/** Só nomes gerados aqui (sem barra, sem ..). */
export const nomeValido = (n: string) => /^[a-z0-9]+-[a-f0-9]{12}\.[a-z0-9]{2,4}$/.test(n);

export async function lerMidia(nome: string): Promise<{ dados: Buffer; mime: string } | null> {
  if (!nomeValido(nome)) return null;
  try {
    const dados = await readFile(path.join(PASTA, nome));
    return { dados, mime: MIME[nome.split(".").pop()!] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}

export const urlMidia = (nome: string | null | undefined) => (nome ? `/api/midia/${nome}` : null);
