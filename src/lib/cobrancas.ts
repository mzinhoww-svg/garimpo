import "server-only";

import { avisarDono } from "@/lib/avisos";
import { conferirPagamento, criarCobranca } from "@/lib/checkout";
import { ativo, configGeral, configPrecos, enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { brl } from "@/lib/etapas";
import { precoDoNegocio } from "@/lib/precos";
import { diaEHora } from "@/lib/precos-regras";
import { registrarEvento } from "@/lib/negocios";
import { horaLocal } from "@/lib/regua-regras";

/**
 * O que acontece com um Pix depois de criado: a cobrança pelo valor em vigor, a
 * pergunta "o Pix caiu?" (no Pix direto só o dono sabe) e o vencimento.
 */

const HORA = 3_600_000;
const ABERTA = { in: ["ABERTA", "PENDENTE"] };
/** Sem oferta com prazo, o Pix do preço cheio vale isto. */
const VALE_MS = 120 * HORA;
/** Quem fecha no fim do prazo ainda tem tempo de pagar. */
const MINIMO_MS = 6 * HORA;

/** Cobra pelo valor em vigor, ou pelo que está sendo aceito nesta mesma mensagem (`nova`). Reaproveita o link aberto do mesmo valor; os outros abertos deixam de valer. */
export async function cobrarNegocio(negocioId: string, agenteNome: string | null, nova: { valor: number; validaAte: Date | null } | null = null): Promise<{ link: string; valor: number; expiraEm: Date } | null> {
  if (!(await ativo("checkout")) || !(await configPrecos()).ligado) return null;
  const s = await precoDoNegocio(negocioId);
  if (s.feito < 0 && !nova) return null;
  const { valor, validaAte } = nova ?? s.vigente;
  const agora = Date.now();
  const abertas = await db.cobranca.findMany({ where: { negocioId, status: ABERTA }, orderBy: { criadoEm: "desc" } });
  const mesma = abertas.find((c) => c.valor === valor && c.expiraEm.getTime() > agora + HORA);
  let r = mesma ? { link: `${await enderecoPublico()}/pagar/${mesma.token}`, expiraEm: mesma.expiraEm } : null;
  if (!r) {
    const n = await db.negocio.findUniqueOrThrow({ where: { id: negocioId }, select: { nome: true } });
    r = await criarCobranca({ titulo: `Site de ${n.nome}`, valor, negocioId, nomeCliente: n.nome, agenteNome, expiraEm: new Date(Math.max(validaAte?.getTime() ?? agora + VALE_MS, agora + MINIMO_MS)) });
  }
  await db.cobranca.updateMany({ where: { id: { in: abertas.filter((c) => c !== mesma).map((c) => c.id) }, status: ABERTA }, data: { status: "CANCELADA" } });
  return { link: r.link, valor, expiraEm: r.expiraEm };
}

/** Quando perguntar ao dono se o Pix caiu: no dia seguinte e antes do lembrete do vencimento. */
function proximaPergunta(c: { criadoEm: Date; expiraEm: Date; perguntas: number }): Date | null {
  const dura = c.expiraEm.getTime() - c.criadoEm.getTime();
  const depois = [Math.min(20 * HORA, dura / 2), Math.min(66 * HORA, dura - 12 * HORA)][c.perguntas];
  return depois === undefined || (c.perguntas > 0 && depois <= 20 * HORA) ? null : new Date(c.criadoEm.getTime() + depois);
}

/** Um passo do relógio: pergunta do Pix e vencimentos. Não escreve para o cliente. */
export async function andarCobrancas() {
  const agora = new Date();
  const abertas = await db.cobranca.findMany({ where: { status: ABERTA }, include: { negocio: { select: { nome: true, etapa: true } } } });
  const base = ((await configGeral()).appUrl || process.env.APP_URL || "").replace(/\/+$/, "");
  for (const c of abertas) {
    if (c.expiraEm <= agora) {
      if (await conferirPagamento(c.id)) continue;
      const venceu = await db.cobranca.updateMany({ where: { id: c.id, status: ABERTA, expiraEm: { lte: agora } }, data: { status: "EXPIRADA" } });
      if (!venceu.count || !c.negocioId) continue;
      const outra = await db.cobranca.count({ where: { negocioId: c.negocioId, status: { in: ["ABERTA", "PENDENTE", "PAGA"] }, criadoEm: { gt: c.criadoEm } } });
      if (outra || c.negocio?.etapa === "FECHADO" || c.negocio?.etapa === "DESCARTADO") continue;
      await registrarEvento({ negocioId: c.negocioId, agente: "CHECKOUT", tipo: "NOTA", texto: `O Pix de ${brl(c.valor)} venceu sem pagamento.` });
      await avisarDono(c.negocioId, "pix_venceu", `O Pix de ${brl(c.valor)}, enviado em ${diaEHora(c.criadoEm)}, venceu sem pagamento confirmado. A régua parou aqui. Se ele caiu, marque como pago em Cobranças. Se não, chame a pessoa ou devolva o negócio para a régua.`);
      continue;
    }
    if (c.provedor !== "pix_manual" || !c.negocioId) continue;
    const quando = proximaPergunta(c);
    const h = horaLocal(agora);
    if (!quando || quando > agora || h < 8 || h >= 20) continue;
    if (!(await db.cobranca.updateMany({ where: { id: c.id, status: ABERTA, perguntas: c.perguntas }, data: { perguntas: { increment: 1 } } })).count) continue;
    await avisarDono(c.negocioId, "pix_caiu", `O Pix de ${brl(c.valor)} caiu? Vale até ${diaEHora(c.expiraEm)}. Responda Caiu ou Não caiu${base ? ` em ${base}/cobrancas` : " em Cobranças"}. Sem a sua resposta, a régua não fala do pagamento com a pessoa.`);
  }
}

export async function naoCaiu(id: string) {
  await db.cobranca.updateMany({ where: { id, status: ABERTA }, data: { naoCaiuEm: new Date() } });
}
