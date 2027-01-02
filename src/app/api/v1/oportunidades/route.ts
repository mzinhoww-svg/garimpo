import { ok, rota } from "@/lib/api";
import { carregarOportunidades } from "@/lib/oportunidades";

export const dynamic = "force-dynamic";

/** Tudo o que o Rastro já achou (a memória de Oportunidades), cruzado com a esteira. Filtros: cidade, busca. */
export const GET = rota(async (req) => {
  const u = new URL(req.url).searchParams;
  const r = await carregarOportunidades({ cidade: u.get("cidade") || undefined, buscaId: u.get("busca") || undefined });
  return ok(r);
});
