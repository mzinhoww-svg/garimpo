import { integracao } from "@/lib/config";
import { receberMensagem } from "@/lib/conversa";
import { marcaValida } from "@/lib/webhooks";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Msg = { key?: { remoteJid?: string; remoteJidAlt?: string; fromMe?: boolean; id?: string }; message?: { conversation?: string; extendedTextMessage?: { text?: string }; imageMessage?: { caption?: string }; audioMessage?: { mimetype?: string }; base64?: string }; messageTimestamp?: number | string; pushName?: string };

/** Base64 do áudio: vem no webhook (se "Webhook base64" estiver ligado) ou é pedido à Evolution. */
function buscarAudio(m: Msg) {
  return async () => {
    if (m.message?.base64) return Buffer.from(m.message.base64, "base64");
    const v = await integracao("whatsapp", "evolution");
    if (!v) throw new Error("Evolution sem configuração");
    const r = await fetch(`${String(v.url).replace(/\/+$/, "")}/chat/getBase64FromMediaMessage/${encodeURIComponent(String(v.instancia))}`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: String(v.apiKey) },
      body: JSON.stringify({ message: { key: { id: m.key?.id } }, convertToMp4: false }),
      signal: AbortSignal.timeout(30_000),
    });
    const d = (await r.json().catch(() => ({}))) as { base64?: string };
    if (!r.ok || !d.base64) throw new Error(`Evolution não devolveu o áudio (${r.status})`);
    return Buffer.from(d.base64, "base64");
  };
}

export async function POST(req: Request) {
  if (!(await marcaValida("evolution", new URL(req.url).searchParams.get("t")))) return Response.json({ ok: false }, { status: 401 });
  const e = (await req.json().catch(() => ({}))) as { event?: string; data?: Msg | Msg[] };
  if (!/messages[._]upsert/i.test(e.event ?? "")) return Response.json({ ok: true });
  for (const m of Array.isArray(e.data) ? e.data : e.data ? [e.data] : []) {
    const jid = m.key?.remoteJid ?? "";
    if (!m.key?.id || !jid || jid.endsWith("@g.us") || jid.includes("broadcast")) continue;
    const texto = m.message?.conversation ?? m.message?.extendedTextMessage?.text ?? m.message?.imageMessage?.caption ?? (m.message?.audioMessage ? "[áudio]" : null);
    if (!texto) continue;
    const alt = m.key.remoteJidAlt?.endsWith("@s.whatsapp.net") ? m.key.remoteJidAlt : jid.endsWith("@s.whatsapp.net") ? jid : null;
    await receberMensagem({ id: m.key.id, destino: jid, telefone: alt ? alt.split("@")[0] : null, deMim: !!m.key.fromMe, texto, em: new Date(Number(m.messageTimestamp ?? 0) * 1000 || Date.now()), nome: m.pushName ?? null, audio: m.message?.audioMessage ? { buscar: buscarAudio(m), mime: m.message.audioMessage.mimetype ?? "audio/ogg" } : null });
  }
  return Response.json({ ok: true });
}
