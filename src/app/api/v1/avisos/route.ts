import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { mandarParaDono } from "@/lib/avisos";
import { configAvisos, salvarAvisos } from "@/lib/config";
import { db } from "@/lib/db";
import { normalizarNumero } from "@/lib/telefone";

export const dynamic = "force-dynamic";

export const GET = rota(async () => ok({ config: await configAvisos(), avisos: await db.aviso.findMany({ orderBy: { criadoEm: "desc" }, take: 30 }) }));

export const PUT = rota(async (req) => {
  const d = await corpo(req, z.object({ ligado: z.boolean().optional(), numero: z.string().optional(), testar: z.boolean().optional() }));
  const numero = d.numero === undefined ? undefined : normalizarNumero(d.numero);
  if (numero === null) throw new ErroApi(400, "whatsapp_invalido", "Número inválido.");
  await salvarAvisos({ ...(d.ligado === undefined ? {} : { ligado: d.ligado }), ...(numero ? { numero } : {}) });
  let teste: string | undefined;
  if (d.testar) {
    try {
      await mandarParaDono("Teste do Garimpo: os avisos vão chegar por aqui.");
      teste = "enviado";
    } catch (e) {
      teste = `não saiu: ${e instanceof Error ? e.message : e}`;
    }
  }
  return ok({ config: await configAvisos(), teste });
});
