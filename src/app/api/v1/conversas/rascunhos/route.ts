import { ok, rota } from "@/lib/api";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Rascunhos que a IA deixou para aprovar. */
export const GET = rota(async () => {
  const r = await db.evento.findMany({ where: { tipo: "RASCUNHO_IA" }, orderBy: { criadoEm: "desc" }, take: 100, include: { negocio: { select: { id: true, nome: true } } } });
  return ok({ rascunhos: r.map((e) => ({ id: e.id, negocio: e.negocio, texto: e.texto, motivo: e.transcricao, tokens: e.tokens, em: e.criadoEm })) });
});
