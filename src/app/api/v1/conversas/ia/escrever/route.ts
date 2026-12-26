import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { responderAgora } from "@/lib/ia/agente";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** "Pedir para a IA": diga o que falar, a IA escreve no tom da conversa e já envia (texto ou áudio). */
export const POST = rota(async (req, quem) => {
  const d = await corpo(req, z.object({ negocioId: z.string().min(1), instrucao: z.string().trim().min(3).max(1000), audio: z.boolean().optional(), enviar: z.boolean().default(true) }));
  try {
    const r = await responderAgora(d.negocioId, { forcarRascunho: true, instrucao: d.instrucao, veioDeAudio: !!d.audio });
    if (!r.texto) return erro(409, "ia_sem_texto", r.mensagem);
    if (!d.enviar) return ok({ texto: r.texto });
    const env = await enviarMensagem(d.negocioId, r.texto, autorDe(quem), { manual: quem.tipo === "painel", porIa: true, emAudio: !!d.audio });
    return ok({ texto: r.texto, enviada: env });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(409, e.motivo, e.message, e.extra);
    return erro(409, "ia_indisponivel", e instanceof Error ? e.message : String(e));
  }
});
