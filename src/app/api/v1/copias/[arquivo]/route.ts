import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { erro, rota } from "@/lib/api";
import { caminhoDaCopia } from "@/lib/copias";

export const dynamic = "force-dynamic";

/** Baixa uma cópia do banco. Login do painel ou Authorization: Bearer gar_… */
export const GET = rota<{ arquivo: string }>(async (_req, _quem, { arquivo }) => {
  const c = await caminhoDaCopia(arquivo);
  if (!c) return erro(404, "nao_encontrado", "Essa cópia não existe (ou já foi substituída por mais novas).");
  return new Response(Readable.toWeb(createReadStream(c.caminho)) as ReadableStream, {
    headers: { "content-type": "application/vnd.sqlite3", "content-length": String(c.bytes), "content-disposition": `attachment; filename="${arquivo}"`, "cache-control": "private, no-store" },
  });
});
