import { z } from "zod";

import { corpo, ok, rota } from "@/lib/api";
import { registrarGasto, resumoCustos, type Periodo } from "@/lib/custos";

export const dynamic = "force-dynamic";

/** Resumo dos custos: por modelo, função, conversa, agente externo e dia. */
export const GET = rota(async (req) => {
  const p = new URL(req.url).searchParams.get("periodo");
  return ok({ custos: await resumoCustos((["hoje", "7d", "30d", "mes"].includes(p ?? "") ? p : "30d") as Periodo) });
});

/** O agente externo reporta o que gastou (fica na conta da chave dele). */
export const POST = rota(async (req, quem) => {
  const d = await corpo(
    req,
    z.object({
      modelo: z.string().trim().min(1).max(120),
      provedor: z.string().trim().max(40).optional(),
      tokensEntrada: z.number().int().min(0).max(100_000_000).default(0),
      tokensSaida: z.number().int().min(0).max(100_000_000).default(0),
      custoUsd: z.number().min(0).max(10_000).nullable().optional(),
      negocioId: z.string().max(40).optional(),
      descricao: z.string().max(300).optional(),
    }),
  );
  await registrarGasto({
    tipo: "externo",
    grupo: "externo",
    provedor: d.provedor ?? d.modelo.split("/")[0].split("-")[0],
    modelo: d.modelo,
    tokensEntrada: d.tokensEntrada,
    tokensSaida: d.tokensSaida,
    custoUsd: d.custoUsd ?? null,
    negocioId: d.negocioId ?? null,
    chaveId: quem.tipo === "chave" ? quem.chaveId : null,
    agenteNome: quem.nome,
    descricao: d.descricao ?? null,
  });
  return ok({ registrado: true }, 201);
});
