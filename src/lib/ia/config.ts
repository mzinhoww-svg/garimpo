import "server-only";

import { db } from "@/lib/db";

/**
 * Como a IA conversa (Conversas → IA). Guardado em Config "agenteIa".
 *   modo: desligado | rascunho (dono aprova) | automatico (envia dentro das travas)
 *   voz:  nunca | espelhar (responde em áudio quem mandou áudio) | sempre
 */
export type ConfigAgente = {
  modo: "desligado" | "rascunho" | "automatico";
  voz: "nunca" | "espelhar" | "sempre";
  instrucoes: string;
  limitePorConversa: number;
  limiteDia: number;
  atrasoMinSeg: number;
  atrasoMaxSeg: number;
};

export const AGENTE_PADRAO: ConfigAgente = {
  modo: "desligado",
  voz: "nunca",
  instrucoes: "",
  limitePorConversa: 6,
  limiteDia: 60,
  atrasoMinSeg: 25,
  atrasoMaxSeg: 90,
};

export async function lerAgente(): Promise<ConfigAgente> {
  const v = (await db.config.findUnique({ where: { chave: "agenteIa" } }))?.valor;
  if (!v) return AGENTE_PADRAO;
  try {
    return { ...AGENTE_PADRAO, ...JSON.parse(v) };
  } catch {
    return AGENTE_PADRAO;
  }
}

export async function salvarAgente(c: Partial<ConfigAgente>) {
  const novo = { ...(await lerAgente()), ...c };
  novo.atrasoMinSeg = Math.max(5, Math.min(600, Math.round(novo.atrasoMinSeg)));
  novo.atrasoMaxSeg = Math.max(novo.atrasoMinSeg, Math.min(900, Math.round(novo.atrasoMaxSeg)));
  novo.limitePorConversa = Math.max(1, Math.min(50, Math.round(novo.limitePorConversa)));
  novo.limiteDia = Math.max(1, Math.min(1000, Math.round(novo.limiteDia)));
  novo.instrucoes = String(novo.instrucoes ?? "").slice(0, 6000);
  await db.config.upsert({ where: { chave: "agenteIa" }, update: { valor: JSON.stringify(novo) }, create: { chave: "agenteIa", valor: JSON.stringify(novo) } });
  return novo;
}
