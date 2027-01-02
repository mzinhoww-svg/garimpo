import { guardarEvento } from "@/lib/rastreamento";

export const dynamic = "force-dynamic";

// A prévia roda isolada (origem "null") ou no Cloudflare Pages: qualquer origem pode mandar.
const CORS = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type", "cache-control": "no-store" };

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

/** Evento de rastreamento vindo da prévia (abriu, clique, rolagem, saída). */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const texto = await req.text().catch(() => "");
  if (texto.length > 4000) return new Response(null, { status: 413, headers: CORS });
  let corpo: unknown = null;
  try {
    corpo = JSON.parse(texto);
  } catch {
    return new Response(null, { status: 400, headers: CORS });
  }
  const ok = await guardarEvento(slug, corpo).catch(() => false);
  return new Response(null, { status: ok ? 204 : 202, headers: CORS });
}
