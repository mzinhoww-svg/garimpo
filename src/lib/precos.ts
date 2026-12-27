import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { configPrecos } from "@/lib/config";
import { db } from "@/lib/db";
import { registrarEvento } from "@/lib/negocios";
import { diaEHora, precoDitoPorVoce, reais, situacaoDoPreco, valoresCitados, type SituacaoPreco } from "@/lib/precos-regras";

/**
 * O preço de cada negócio: o que já foi dito, o que está em vigor e o próximo degrau.
 * As regras são puras (precos-regras.ts); aqui ficam a leitura e a gravação.
 */

type Cliente = Prisma.TransactionClient | typeof db;
export type Origem = "IA" | "REGUA" | "AGENTE" | "VOCE";

export async function precoDoNegocio(negocioId: string, c: Cliente = db): Promise<SituacaoPreco> {
  const cfg = await configPrecos(c);
  const [ofertas, falas] = await Promise.all([
    c.oferta.findMany({ where: { negocioId } }),
    c.evento.findMany({ where: { negocioId, tipo: "RESPOSTA_RECEBIDA", automatica: false }, orderBy: { criadoEm: "desc" }, take: 10, select: { texto: true, criadoEm: true } }),
  ]);
  const ultima = ofertas.reduce<Date | null>((a, o) => (!a || o.criadoEm > a ? o.criadoEm : a), null);
  const doCliente = falas.filter((e) => !ultima || e.criadoEm > ultima).flatMap((e) => valoresCitados(e.texto));
  return situacaoDoPreco(cfg, ofertas.map((o) => ({ degrau: o.degrau, valor: o.valor, validaAte: o.validaAte, em: o.criadoEm })), falas[0]?.criadoEm ?? null, new Date(), doCliente);
}

export async function registrarOferta(o: { negocioId: string; degrau: number; valor: number; validaAte: Date | null; origem: Origem }, c: Cliente = db) {
  return c.oferta.create({ data: o, select: { id: true } });
}

export const textoDaOferta = (o: { degrau: number; valor: number; validaAte: Date | null }) => `${o.degrau ? "Oferta" : "Proposta"} de ${reais(o.valor)}${o.validaAte ? `, até ${diaEHora(o.validaAte)}` : ""}`;

/** Preço que o dono disse à mão (painel ou celular): vale sem prazo, e a IA e a régua seguem a partir dele. */
export async function anotarPrecoSeu(negocioId: string, texto: string, c: Cliente = db) {
  const cfg = await configPrecos(c);
  if (!cfg.ligado) return;
  const s = await precoDoNegocio(negocioId, c);
  const o = precoDitoPorVoce(texto, cfg, s.feito);
  if (!o) return;
  await registrarOferta({ negocioId, ...o, validaAte: null, origem: "VOCE" }, c);
  await registrarEvento({ negocioId, agente: "VOCE", tipo: "PROPOSTA", texto: textoDaOferta({ ...o, validaAte: null }) }, c);
}

/** Desfaz o último preço anotado (anotado errado, por exemplo). */
export async function desfazerOferta(negocioId: string) {
  const o = await db.oferta.findFirst({ where: { negocioId }, orderBy: { degrau: "desc" } });
  if (!o) return;
  await db.oferta.delete({ where: { id: o.id } });
  await registrarEvento({ negocioId, agente: "VOCE", tipo: "NOTA", texto: `Você desfez: ${textoDaOferta(o)}.` });
}
