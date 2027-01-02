import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { configConversa, configRegua, salvarRegua } from "@/lib/config";
import { enviosDeHoje } from "@/lib/conversa";
import { filaDaRegua } from "@/lib/regua";

export const dynamic = "force-dynamic";

export const GET = rota(async () => {
  const [c, conversa, hoje, fila] = await Promise.all([configRegua(), configConversa(), enviosDeHoje(), filaDaRegua()]);
  return ok({
    regua: { ligada: c.ligada, parada: c.parada, revisar: c.revisar, novosPct: c.novosPct, proximoToqueEm: c.proximoToqueEm, limiteDia: conversa.limiteDia, enviosHoje: hoje },
    fila: fila.map(({ negocio: n, plano: p }) => ({ negocioId: n.id, nome: n.nome, estado: p.estado, motivo: p.motivo, revisao: n.regua?.estado ?? null, ...(p.estado === "AGENDADA" ? { sequencia: p.sequencia, passo: p.passo, quando: p.quando } : {}) })),
  });
});

/** Só a parte dos envios do dia que pode ir para contatos novos. O resto da régua é com o dono, no painel. */
export const PATCH = rota(async (req) => {
  const { novosPct } = await corpo(req, z.object({ novosPct: z.number().int().min(0).max(100) }).strict());
  await salvarRegua({ novosPct });
  return ok({ regua: { novosPct } });
});
