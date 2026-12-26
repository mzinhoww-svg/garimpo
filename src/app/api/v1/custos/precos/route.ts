import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { lerPrecos, salvarPrecos } from "@/lib/custos";

export const dynamic = "force-dynamic";

export const GET = rota(async () => ok({ precos: await lerPrecos() }));

/** Troca a tabela (manda só o que mudar). IA em US$/1M tokens, transcrição US$/hora, voz US$/1.000 caracteres. */
export const PUT = rota(async (req) => {
  const d = await corpo(
    req,
    z.object({
      dolar: z.number().positive().max(100).optional(),
      ia: z.record(z.string(), z.object({ entrada: z.number().min(0), saida: z.number().min(0) })).optional(),
      transcricao: z.record(z.string(), z.number().min(0)).optional(),
      voz: z.record(z.string(), z.number().min(0)).optional(),
    }),
  );
  const a = await lerPrecos();
  const novo = { dolar: d.dolar ?? a.dolar, ia: { ...a.ia, ...d.ia }, transcricao: { ...a.transcricao, ...d.transcricao }, voz: { ...a.voz, ...d.voz } };
  await salvarPrecos(novo);
  return ok({ precos: novo });
});
