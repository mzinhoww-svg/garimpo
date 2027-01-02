import { z } from "zod";

import { corpo, ErroApi, ok, rota } from "@/lib/api";
import { CloudflareErro, publicarPrevia, tirarPreviaDoAr } from "@/lib/cloudflare-pages";
import { db } from "@/lib/db";
import { modeloDoRamo } from "@/lib/previas";

export const dynamic = "force-dynamic";

export const PATCH = rota<{ id: string }>(async (req, _, { id }) => {
  const { status, publicar, modeloId, valores } = await corpo(req, z.object({ status: z.enum(["RASCUNHO", "ENVIADA", "APROVADA", "DESCARTADA"]).optional(), publicar: z.boolean().optional(), modeloId: z.string().min(1).optional(), valores: z.record(z.string(), z.string().max(12_000)).optional() }));
  if (!status && publicar === undefined && !modeloId && !valores) throw new ErroApi(400, "parametros_invalidos", "Mande status, publicar, modeloId e/ou valores.");
  let p = await db.previa.findUnique({ where: { id } });
  if (!p) throw new ErroApi(404, "nao_encontrado", "Prévia não encontrada.");
  // Trocar o modelo ou os valores muda a página e mantém o link que o cliente já tem.
  const modelo = modeloId === "estudio" ? await modeloDoRamo(p.negocioId).catch((e: Error) => { throw new ErroApi(400, "sem_modelo", e.message); }) : modeloId;
  if (modelo && !(await db.modelo.findUnique({ where: { id: modelo }, select: { id: true } }))) throw new ErroApi(404, "nao_encontrado", "Modelo não encontrado.");
  await db.previa.update({ where: { id }, data: { ...(status && { status }), ...(modelo && { modeloId: modelo }), ...(valores && { valores: JSON.stringify(valores) }) } });
  try {
    if (publicar === true) await publicarPrevia(id);
    if (publicar === false || status === "DESCARTADA") await tirarPreviaDoAr(id);
  } catch (e) {
    throw new ErroApi(e instanceof CloudflareErro ? 502 : 500, "cloudflare_erro", e instanceof Error ? e.message : String(e));
  }
  p = (await db.previa.findUnique({ where: { id } }))!;
  return ok({ previa: p, link: p.linkPublico });
});
