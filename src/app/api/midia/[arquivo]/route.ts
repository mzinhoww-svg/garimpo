import { erro, rota } from "@/lib/api";
import { lerMidia } from "@/lib/midia";

export const dynamic = "force-dynamic";

/** Áudio das conversas. Login do painel ou Authorization: Bearer gar_… */
export const GET = rota<{ arquivo: string }>(async (req, _q, { arquivo }) => {
  const m = await lerMidia(arquivo);
  if (!m) return erro(404, "nao_encontrado", "Arquivo não existe (ou foi apagado do disco).");
  const total = m.dados.length;
  const faixa = req.headers.get("range")?.match(/bytes=(\d*)-(\d*)/);
  const base = { "content-type": m.mime, "accept-ranges": "bytes", "cache-control": "private, max-age=86400" };
  if (faixa) {
    const ini = faixa[1] ? Number(faixa[1]) : 0;
    const fim = faixa[2] ? Math.min(Number(faixa[2]), total - 1) : total - 1;
    return new Response(new Uint8Array(m.dados.subarray(ini, fim + 1)), { status: 206, headers: { ...base, "content-range": `bytes ${ini}-${fim}/${total}`, "content-length": String(fim - ini + 1) } });
  }
  return new Response(new Uint8Array(m.dados), { headers: { ...base, "content-length": String(total) } });
});
