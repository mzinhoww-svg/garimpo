import { z } from "zod";

import { corpo, erro, ok, rota } from "@/lib/api";
import { retranscrever } from "@/lib/conversa";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Transcreve de novo um áudio recebido (ex.: depois de ligar a Transcrição). */
export const POST = rota(async (req) => {
  const d = await corpo(req, z.object({ eventoId: z.string().min(1) }));
  try {
    return ok({ transcricao: await retranscrever(d.eventoId) });
  } catch (e) {
    return erro(409, "sem_transcricao", e instanceof Error ? e.message : String(e));
  }
});
