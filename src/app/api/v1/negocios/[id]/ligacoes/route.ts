import { z } from "zod";

import { autorDe, corpo, ErroApi, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { registrarLigacao } from "@/lib/vendas";

export const dynamic = "force-dynamic";

export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ atendeu: z.boolean(), texto: z.string().trim().max(1000).optional() }));
  if (!(await db.negocio.findUnique({ where: { id }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Negócio não encontrado.");
  return ok({ evento: await registrarLigacao(id, d.atendeu, d.texto ?? "", autorDe(quem)) }, 201);
});
