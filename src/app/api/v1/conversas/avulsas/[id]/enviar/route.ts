import { z } from "zod";

import { corpo, erro, ok, rota } from "@/lib/api";
import { EnvioBloqueado, enviarAvulsa } from "@/lib/conversa";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Responde numa conversa fora da esteira (lista negra e modo teste valem). */
export const POST = rota<{ id: string }>(async (req, _q, { id }) => {
  const d = await corpo(req, z.object({ texto: z.string().trim().min(1).max(4000), audio: z.boolean().optional() }));
  try {
    return ok({ enviada: await enviarAvulsa(id, d.texto, { emAudio: d.audio }) });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(e.motivo === "nao_encontrado" ? 404 : 409, e.motivo, e.message, e.extra);
    throw e;
  }
});
