import { z } from "zod";

import { corpo, erro, ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { devolverNegocio, pausarNegocio, pularPasso } from "@/lib/regua";

export const dynamic = "force-dynamic";

export const POST = rota<{ negocioId: string }>(async (req, quem, { negocioId }) => {
  const { acao } = await corpo(req, z.object({ acao: z.enum(["pausar", "devolver", "pular"]) }));
  if (!(await db.negocio.findUnique({ where: { id: negocioId }, select: { id: true } }))) return erro(404, "nao_encontrado", "Negócio não encontrado.");
  if (acao === "pausar") await pausarNegocio(negocioId, `Pausada por ${quem.nome}.`);
  else if (acao === "devolver") await devolverNegocio(negocioId);
  else if (!(await pularPasso(negocioId))) return erro(409, "sem_passo", "Não há passo agendado para este negócio.");
  return ok();
});
