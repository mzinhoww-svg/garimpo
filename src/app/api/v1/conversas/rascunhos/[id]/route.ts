import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Aprova (envia, com texto editado ou não) ou descarta um rascunho da IA. */
export const POST = rota<{ id: string }>(async (req, quem, { id }) => {
  const d = await corpo(req, z.object({ acao: z.enum(["enviar", "descartar"]), texto: z.string().trim().min(1).max(4000).optional(), audio: z.boolean().optional() }));
  const r = await db.evento.findUnique({ where: { id } });
  if (!r || r.tipo !== "RASCUNHO_IA") return erro(404, "nao_encontrado", "Rascunho não existe.");
  if (d.acao === "descartar") {
    await db.evento.delete({ where: { id } });
    return ok({ descartado: true });
  }
  const texto = d.texto ?? r.texto;
  try {
    const env = await enviarMensagem(r.negocioId, texto, autorDe(quem), { manual: quem.tipo === "painel", porIa: texto === r.texto, tokens: r.tokens, objecao: r.objecao, emAudio: d.audio });
    await db.evento.delete({ where: { id } });
    return ok({ enviada: env });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(409, e.motivo, e.message, e.extra);
    throw e;
  }
});
