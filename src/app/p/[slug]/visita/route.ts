import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/** Visita de uma prévia publicada fora do painel (Cloudflare Pages): pixel de 1×1. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await db.previa.updateMany({ where: { slug, status: { not: "DESCARTADA" }, expiraEm: { gt: new Date() } }, data: { visitas: { increment: 1 }, vistaEm: new Date() } }).catch(() => null);
  return new Response(GIF, { headers: { "content-type": "image/gif", "cache-control": "no-store, max-age=0" } });
}
