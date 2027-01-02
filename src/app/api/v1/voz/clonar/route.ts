import { erro, ok, rota } from "@/lib/api";
import { clonarVoz } from "@/lib/voz";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Clona a sua voz na ElevenLabs. multipart/form-data: nome + amostras (1 a 5 arquivos de áudio). */
export const POST = rota(async (req) => {
  const f = await req.formData().catch(() => null);
  if (!f) return erro(400, "multipart", "Mande multipart/form-data com nome e amostras.");
  const amostras: { dados: Buffer; mime: string }[] = [];
  for (const a of f.getAll("amostras")) if (a instanceof File && a.size > 1000) amostras.push({ dados: Buffer.from(await a.arrayBuffer()), mime: a.type || "audio/mpeg" });
  if (!amostras.length) return erro(400, "sem_amostra", "Mande pelo menos uma amostra de áudio.");
  try {
    return ok({ voz: await clonarVoz(String(f.get("nome") ?? "Minha voz"), amostras.slice(0, 5)) }, 201);
  } catch (e) {
    return erro(409, "clone_falhou", e instanceof Error ? e.message : String(e));
  }
});
