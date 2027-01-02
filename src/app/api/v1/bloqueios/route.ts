import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { bloquearContato, importarPedidosAntigos } from "@/lib/bloqueios";
import { db } from "@/lib/db";
import { normalizarNumero } from "@/lib/telefone";

export const dynamic = "force-dynamic";

export const GET = rota(async () => {
  await importarPedidosAntigos();
  return ok({ total: await db.pediuParar.count(), bloqueios: await db.pediuParar.findMany({ orderBy: { criadoEm: "desc" }, take: 500 }) });
});

/** Um agente pode incluir, nunca tirar: liberar é decisão de uma pessoa, no painel. */
export const POST = rota(async (req, quem) => {
  const d = await corpo(req, z.object({ numero: z.string(), motivo: z.string().max(300).optional() }));
  const numero = normalizarNumero(d.numero);
  if (!numero) throw new ErroApi(400, "whatsapp_invalido", "Número inválido.");
  return ok({ bloqueados: await bloquearContato({ whatsapp: numero }, quem.tipo === "painel" ? "painel" : "api", d.motivo ?? null) });
});
