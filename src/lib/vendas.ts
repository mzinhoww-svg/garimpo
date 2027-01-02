import "server-only";

import { avisarSistema } from "@/lib/avisos";
import { NOTA_PARAR } from "@/lib/bloqueios";
import { configAvisos, configConversa, configGeral, configPrecos, configResumo } from "@/lib/config";
import { lerPrecos } from "@/lib/custos";
import { db } from "@/lib/db";
import { registrarEvento, type Autor } from "@/lib/negocios";
import { PRECOS_PADRAO } from "@/lib/precos-regras";
import { pausarNegocio } from "@/lib/regua";
import { VIU } from "@/lib/regua-textos";
import { mesmoNumero } from "@/lib/telefone";
import { diaIso, fichaDe, inicioDaSemana, painelDe, periodoDe, periodosDoResumo, textoDoResumo, vezDoResumo, type Ficha, type Filtros } from "@/lib/vendas-regras";

/** Painel de vendas: junta o que está no banco. As contas ficam em vendas-regras.ts. */

const ATENDIDA = "Ligação atendida";
const SEM_RESPOSTA = "Ligação sem resposta";

/** Quem atendeu está falando com gente: a régua espera o dono devolver. */
export async function registrarLigacao(negocioId: string, atendeu: boolean, nota: string, autor: Autor) {
  const e = await registrarEvento({ negocioId, ...autor, tipo: "LIGACAO", texto: `${atendeu ? ATENDIDA : SEM_RESPOSTA}.${nota ? ` ${nota}` : ""}` });
  if (atendeu) await pausarNegocio(negocioId, "Atendeu a sua ligação.");
  return e;
}

/** Todos os negócios já contatados. Números de teste ficam de fora. */
async function lerFichas(): Promise<Ficha[]> {
  const [{ numerosTeste }, negocios, eventos, visitas, gastos] = await Promise.all([
    configConversa(),
    db.negocio.findMany({
      where: { OR: [{ contatadoEm: { not: null } }, { eventos: { some: { tipo: { in: ["MENSAGEM_ENVIADA", "LIGACAO"] } } } }, { cobrancas: { some: { status: "PAGA" } } }] },
      select: {
        id: true, nome: true, categoria: true, cidade: true, whatsapp: true, etapa: true, etapaEm: true, valorFechado: true, contatadoEm: true,
        previas: { select: { slug: true, linkPublico: true, status: true } },
        ofertas: { select: { degrau: true } },
        cobrancas: { where: { status: "PAGA" }, select: { valor: true, pagaEm: true, criadoEm: true } },
        toques: { where: { status: "ENVIADO" }, select: { sequencia: true, versao: true } },
      },
    }),
    db.evento.findMany({
      where: { OR: [{ tipo: { in: ["MENSAGEM_ENVIADA", "LIGACAO"] } }, { tipo: "RESPOSTA_RECEBIDA", automatica: false }, { tipo: "NOTA", texto: { startsWith: NOTA_PARAR } }] },
      select: { negocioId: true, tipo: true, texto: true, criadoEm: true },
    }),
    db.eventoPrevia.findMany({ where: VIU, select: { criadoEm: true, previa: { select: { negocioId: true } } } }),
    db.gasto.groupBy({ by: ["negocioId"], where: { negocioId: { not: null } }, _sum: { custoMicro: true } }),
  ]);
  const ev = new Map<string, typeof eventos>();
  for (const e of eventos) (ev.get(e.negocioId) ?? ev.set(e.negocioId, []).get(e.negocioId)!).push(e);
  const vi = new Map<string, Date[]>();
  for (const v of visitas) (vi.get(v.previa.negocioId) ?? vi.set(v.previa.negocioId, []).get(v.previa.negocioId)!).push(v.criadoEm);
  const custo = new Map(gastos.map((g) => [g.negocioId, g._sum.custoMicro ?? 0]));

  return negocios.flatMap((n) => {
    if (mesmoNumero(n.whatsapp, numerosTeste)) return [];
    const es = ev.get(n.id) ?? [];
    const datas = (tipo: string) => es.filter((e) => e.tipo === tipo).map((e) => e.criadoEm);
    const pagamentos = n.cobrancas.map((c) => ({ valor: c.valor, em: c.pagaEm ?? c.criadoEm }));
    const nossas = es.filter((e) => e.tipo === "MENSAGEM_ENVIADA").map((e) => ({ em: e.criadoEm, texto: e.texto }));
    // Contato feito fora do WhatsApp do Garimpo: vale a data anotada, a da ligação ou a do pagamento.
    const semMensagem = n.contatadoEm ?? datas("LIGACAO").sort((a, b) => a.getTime() - b.getTime())[0] ?? pagamentos[0]?.em;
    const f = fichaDe({
      ...n,
      nossas: nossas.length || !semMensagem ? nossas : [{ em: semMensagem, texto: "" }],
      respostas: datas("RESPOSTA_RECEBIDA"),
      paradas: datas("NOTA"),
      previas: n.previas.map((p) => ({ ...p, enviada: p.status === "ENVIADA" || p.status === "APROVADA" })),
      visitas: vi.get(n.id) ?? [],
      pagamentos,
      ligacoes: es.filter((e) => e.tipo === "LIGACAO").map((e) => ({ atendeu: e.texto.startsWith(ATENDIDA) })),
      envios: n.toques,
      custoMicro: custo.get(n.id) ?? 0,
    });
    return f ? [f] : [];
  });
}

const base = async () => {
  const [fichas, precos, { dolar }] = await Promise.all([lerFichas(), configPrecos(), lerPrecos()]);
  return { fichas, precoCheio: precos.degraus[0]?.valor || PRECOS_PADRAO.degraus[0].valor, dolar };
};

/** O painel de um período, com os filtros da página ou da API. */
export async function lerVendas(q: Record<string, string | undefined>) {
  const { fichas, precoCheio, dolar } = await base();
  const periodo = periodoDe(q);
  const filtros: Filtros = Object.fromEntries((["ramo", "cidade", "sequencia", "versao", "faixa"] as const).flatMap((k) => (q[k] ? [[k, q[k]]] : [])));
  return { fichas, periodo, filtros, precoCheio, dolar, painel: painelDe(fichas, periodo, filtros, precoCheio) };
}

/** null: não houve contato nem venda para contar. */
export async function resumoDaSemana(agora = new Date()): Promise<string | null> {
  const { fichas, precoCheio, dolar } = await base();
  const { semana, mes } = periodosDoResumo(agora);
  const [s, m] = [semana, mes].map((p) => painelDe(fichas, p, {}, precoCheio));
  if (!m.fichas.length && !s.recebidos.length) return null;
  const app = ((await configGeral()).appUrl || process.env.APP_URL || "").replace(/\/+$/, "");
  return textoDoResumo(s, m, dolar, app && `${app}/vendas?de=${diaIso(semana.de!)}&ate=${diaIso(new Date(semana.ate.getTime() - 1))}`);
}

/** Uma vez por semana. Se o envio falhou, tenta de novo 6 horas depois, enquanto for segunda ou terça. */
export async function mandarResumoDaSemana(agora = new Date()): Promise<void> {
  if (!vezDoResumo(agora)) return;
  const [r, a] = await Promise.all([configResumo(), configAvisos()]);
  if (!r.ligado || !a.ligado || !a.numero) return;
  // Um aviso na fila tenta por até 6 horas; só depois disso cabe outro.
  const seisHoras = new Date(agora.getTime() - 6 * 3_600_000);
  if (await db.aviso.findFirst({ where: { codigo: "resumo_semana", OR: [{ status: "ENVIADO", criadoEm: { gte: inicioDaSemana(agora) } }, { criadoEm: { gte: seisHoras } }] }, select: { id: true } })) return;
  const texto = await resumoDaSemana(agora);
  if (texto) await avisarSistema("resumo_semana", texto, 6 * 3_600_000);
}
