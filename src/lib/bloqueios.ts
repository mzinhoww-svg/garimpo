import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { chaveNumero } from "@/lib/telefone";

/**
 * Quem pediu para não receber mais mensagens. A lista é por número, não por
 * negócio: apagar e recadastrar o negócio não libera ninguém.
 */

type Cliente = Prisma.TransactionClient | typeof db;
export type Contato = { whatsapp?: string | null; jid?: string | null };

export const NOTA_PARAR = "Pediu para não receber mais mensagens.";
export const TEXTO_PARAR = `${NOTA_PARAR} Conversa parada.`;

/** @lid é um código interno do WhatsApp, não um telefone. */
const telefoneDoJid = (jid: string) => (jid.includes("@") && !jid.endsWith("@s.whatsapp.net") ? null : chaveNumero(jid.split("@")[0].split(":")[0]));

function chaves(c: Contato): string[] {
  const doJid = c.jid ? (telefoneDoJid(c.jid) ?? c.jid) : null;
  return [...new Set([chaveNumero(c.whatsapp), doJid, c.jid?.endsWith("@lid") ? c.jid : null].filter((x): x is string => !!x))];
}

export async function pediuParar(contato: Contato, c: Cliente = db) {
  const ks = chaves(contato);
  return ks.length ? c.pediuParar.findFirst({ where: { chave: { in: ks } } }) : null;
}

export async function bloquearContato(contato: Contato, origem: "conversa" | "ia" | "api" | "painel" | "engano", motivo: string | null, c: Cliente = db) {
  const todas = chaves(contato);
  // Com telefone conhecido, guarda só ele: liberar no painel é apagar uma linha.
  const telefones = todas.filter((k) => !k.includes("@"));
  const ks = telefones.length ? telefones : todas;
  for (const chave of ks) await c.pediuParar.upsert({ where: { chave }, update: {}, create: { chave, origem, motivo: motivo?.slice(0, 300) ?? null } });
  return ks;
}

let conferido = false;
/** Uma vez: quem já tinha pedido para parar antes desta lista existir entra nela. */
export async function importarPedidosAntigos() {
  if (conferido) return;
  const chave = "bloqueiosImportados";
  if (!(await db.config.findUnique({ where: { chave } }))) {
    const antigos = await db.evento.findMany({ where: { tipo: "NOTA", texto: { startsWith: NOTA_PARAR } }, select: { negocio: { select: { whatsapp: true, whatsappJid: true } } } });
    for (const { negocio: n } of antigos) await bloquearContato({ whatsapp: n.whatsapp, jid: n.whatsappJid }, "conversa", null);
    await db.config.upsert({ where: { chave }, update: {}, create: { chave, valor: "1" } });
  }
  conferido = true;
}
