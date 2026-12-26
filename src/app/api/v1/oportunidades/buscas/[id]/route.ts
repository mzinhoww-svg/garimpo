import { ok, rota } from "@/lib/api";
import { apagarBuscaDaMemoria } from "@/lib/achados";

export const dynamic = "force-dynamic";

/** Apaga uma busca da memória. Lugares achados só por ela vão junto; os que estão na esteira ficam. */
export const DELETE = rota<{ id: string }>(async (_req, _quem, { id }) => {
  await apagarBuscaDaMemoria(id);
  return ok({ apagada: id });
});
