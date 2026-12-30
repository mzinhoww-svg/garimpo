import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { configPrecos } from "@/lib/config";
import { db } from "@/lib/db";
import { registrarEvento } from "@/lib/negocios";
import { fusoDe } from "@/lib/regras";
import { diaEHora, precoDitoPorVoce, reais, situacaoDoPreco, valoresCitados, type SituacaoPreco } from "@/lib/precos-regras";

/**
 * O preço de cada negócio: o que já foi dito, o que está em vigor e o próximo degrau.
 * As regras são puras (precos-regras.ts); aqui ficam a leitura e a gravação.
 */

type Cliente = Prisma.TransactionClient | typeof db;
export type Origem = "IA" | "REGUA" | "AGENTE" | "VOCE";

export async function precoDoNegocio(negocioId: string, c: Cliente = db): Promise<SituacaoPreco> {
  const cfg = await configPrecos(c);
  const [ofertas, falas, n] = await Promise.all([
    c.oferta.findMany({ where: { negocioId } }),
    c.evento.findMany({ where: { negocioId, tipo: "RESPOSTA_RECEBIDA", automatica: false }, orderBy: { criadoEm: "desc" }, take: 10, select: { texto: true, criadoEm: true } }),
    c.negocio.findUnique({ where: { id: negocioId }, select: { nome: true, whatsapp: true, cidade: true } }),
  ]);
  const ultima = ofertas.reduce<Date | null>((a, o) => (!a || o.criadoEm > a ? o.criadoEm : a), null);
  const doCliente = falas.filter((e) => !ultima || e.criadoEm > ultima).flatMap((e) => valoresCitados(e.texto));
  const s = situacaoDoPreco(cfg, ofertas.map((o) => ({ degrau: o.degrau, valor: o.valor, validaAte: o.validaAte, em: o.criadoEm })), falas[0]?.criadoEm ?? null, new Date(), doCliente);
  return { ...s, fuso: fusoDe(n), nome: n?.nome };
}

export async function registrarOferta(o: { negocioId: string; degrau: number; valor: number; validaAte: Date | null; origem: Origem }, c: Cliente = db) {
  return c.oferta.create({ data: o, select: { id: true } });
}

export const textoDaOferta = (o: { degrau: number; valor: number; validaAte: Date | null }) => `${o.degrau ? "Oferta" : "Proposta"} de ${reais(o.valor)}${o.validaAte ? `, até ${diaEHora(o.validaAte)}` : ""}`;

/** Preço que o dono disse à mão (painel ou celular): vale sem prazo, e a IA e a régua seguem a partir dele. */
export async function anotarPrecoSeu(negocioId: string, texto: string, c: Cliente = db) {
  const cfg = await configPrecos(c);
  if (!cfg.ligado) return;
  const o = precoDitoPorVoce(texto, cfg);
  if (!o) return;
  const s = await precoDoNegocio(negocioId, c);
  if (o === "duvida") {
    await registrarEvento({ negocioId, agente: "VOCE", tipo: "NOTA", texto: `Você citou um valor, e não deu para saber se é o preço deste negócio. Para o sistema, vale ${reais(s.vigente.valor)}. Se for outro, escreva só o valor combinado numa mensagem à pessoa.` }, c);
    return;
  }
  if (o.valor === s.vigente.valor && s.feito >= 0 && !s.vigente.validaAte) return;
  // Você pode manter um preço que já tinha vencido: a mesma linha volta a valer, sem prazo.
  const dados = { ...o, validaAte: null, origem: "VOCE" as const };
  await c.oferta.upsert({ where: { negocioId_degrau: { negocioId, degrau: o.degrau } }, create: { negocioId, ...dados }, update: { ...dados, criadoEm: new Date() } });
  await registrarEvento({ negocioId, agente: "VOCE", tipo: "PROPOSTA", texto: textoDaOferta({ ...o, validaAte: null }) }, c);
}

/** Desfaz o último preço anotado (anotado errado, por exemplo). */
export async function desfazerOferta(negocioId: string) {
  const o = await db.oferta.findFirst({ where: { negocioId }, orderBy: { degrau: "desc" } });
  if (!o) return;
  await db.oferta.delete({ where: { id: o.id } });
  await registrarEvento({ negocioId, agente: "VOCE", tipo: "NOTA", texto: `Você desfez: ${textoDaOferta(o)}.` });
}
