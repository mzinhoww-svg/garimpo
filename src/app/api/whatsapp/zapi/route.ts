import { receberMensagem } from "@/lib/conversa";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Webhook "ao receber" da Z-API. */
export async function POST(req: Request) {
  if (!(await marcaValida("zapi", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const m = (await req.json().catch(() => ({}))) as { messageId?: string; phone?: string; fromMe?: boolean; isGroup?: boolean; text?: { message?: string }; image?: { caption?: string }; audio?: { audioUrl?: string; mimeType?: string }; momment?: number; senderName?: string; chatName?: string };
  if (!m.messageId || !m.phone || m.isGroup) return Response.json({ ok: true });
  const texto = m.text?.message ?? m.image?.caption ?? (m.audio ? "[áudio]" : null);
  if (!texto) return Response.json({ ok: true });
  await receberMensagem({ id: m.messageId, destino: m.phone, telefone: m.phone, deMim: !!m.fromMe, texto,
    em: new Date(m.momment ?? Date.now()),
    nome: m.senderName ?? m.chatName ?? null,
    audio: m.audio?.audioUrl
      ? {
          mime: m.audio.mimeType ?? "audio/ogg",
          buscar: async () => {
            const r = await fetch(m.audio!.audioUrl!, { signal: AbortSignal.timeout(30_000) });
            if (!r.ok) throw new Error(`Z-API: áudio indisponível (${r.status})`);
            return Buffer.from(await r.arrayBuffer());
          },
        }
      : null,
  });
  return Response.json({ ok: true });
}
