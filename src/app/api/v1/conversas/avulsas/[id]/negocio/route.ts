import { z } from "zod";

import { autorDe, corpo, ok, rota } from "@/lib/api";
import { avulsaParaNegocio } from "@/lib/conversa";

export const dynamic = "force-dynamic";

/** Põe a conversa avulsa na esteira: vira negócio, com as mensagens. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ nome: z.string().trim().max(120).optional() }));
  return ok({ negocioId: await avulsaParaNegocio(id, d.nome ?? null, autorDe(quem)) }, 201);
});
