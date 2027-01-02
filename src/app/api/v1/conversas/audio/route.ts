import { z } from "zod";

import { autorDe, corpo, erro, ok, rota } from "@/lib/api";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { ehOgg, ehWebm, webmParaOgg } from "@/lib/ogg";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Nota de voz. JSON { negocioId, texto }: a Voz ligada fala o texto.
 * multipart { negocioId, gravacao }: manda o seu áudio gravado (ogg, webm ou mp3).
 */
export const POST = rota(async (req, quem) => {
  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const f = await req.formData();
    const negocioId = String(f.get("negocioId") ?? "");
    const arq = f.get("gravacao");
    if (!negocioId || !(arq instanceof File) || arq.size < 500) return erro(400, "parametros_invalidos", "Mande negocioId e gravacao (arquivo de áudio).");
    const bruto = new Uint8Array(await arq.arrayBuffer());
    const audio = ehWebm(bruto) ? Buffer.from(webmParaOgg(bruto)) : Buffer.from(bruto);
    const mime = ehWebm(bruto) || ehOgg(bruto) ? "audio/ogg; codecs=opus" : arq.type || "audio/mpeg";
    try {
      return ok({ enviada: await enviarMensagem(negocioId, "", autorDe(quem), { manual: quem.tipo === "painel", ignorarListaNegra: true, audioPronto: { audio, mime } }) });
    } catch (e) {
      if (e instanceof EnvioBloqueado) return erro(e.motivo === "nao_encontrado" ? 404 : 409, e.motivo, e.message, e.extra);
      throw e;
    }
  }
  const d = await corpo(req, z.object({ negocioId: z.string().min(1), texto: z.string().trim().min(1).max(1500) }));
  try {
    const r = await enviarMensagem(d.negocioId, d.texto, autorDe(quem), { manual: quem.tipo === "painel", emAudio: true });
    return ok({ enviada: r });
  } catch (e) {
    if (e instanceof EnvioBloqueado) return erro(e.motivo === "nao_encontrado" ? 404 : 409, e.motivo, e.message, e.extra);
    throw e;
  }
});
