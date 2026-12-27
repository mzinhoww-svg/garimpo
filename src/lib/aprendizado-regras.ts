/**
 * Regras puras do aprendizado da régua: o que cada envio trouxe em até 7 dias, qual
 * versão sai mais e qual sai do ar. A conta é por edição do texto: editar recomeça.
 */
import { passouDoLimiteDeParadas } from "./regua-regras.ts";

const JANELA_MS = 7 * 86_400_000;
/** Antes disto as versões se revezam; é pouco para comparar. */
export const MINIMO_PARA_COMPARAR = 30;
/** Antes disto nenhuma versão sai do ar por perder. */
export const MINIMO_PARA_RETIRAR = 60;
/** A pior versão continua saindo pelo menos nesta parte: sem isso não se aprende mais. */
const PISO = 0.2;
const CHANCE_DE_RETIRAR = 0.05;

// ------------------------------------------------------------------ resultado de cada envio

export type EnvioMedido = { id: string; em: Date; eventoId?: string | null };
/** Tudo de um negócio só. nossas: as mensagens nossas, com o id do evento. */
export type Acontecido = { respostas: Date[]; paradas: Date[]; visitas: Date[]; propostas: Date[]; vendas: Date[]; nossas: { id: string; em: Date }[] };
export type Resultado = { id: string; /** Passou a semana. Vale igual para todos: fechar antes quem ficou em silêncio (e recebeu outra mensagem) faria toda versão nova parecer pior. */ fechado: boolean; resposta: boolean; visita: boolean; proposta: boolean; venda: boolean; parada: boolean };

/** Cada coisa conta para o último envio antes dela, e só se veio em até 7 dias. */
export function resultadosDe(envios: EnvioMedido[], a: Acontecido, agora = new Date()): Resultado[] {
  const ordem = [...envios].sort((x, y) => x.em.getTime() - y.em.getTime());
  const daRegua = new Set(ordem.map((e) => e.eventoId));
  return ordem.map((e, i) => {
    const fim = Math.min(e.em.getTime() + JANELA_MS, ordem[i + 1]?.em.getTime() ?? Infinity);
    const dentro = (ds: Date[], ate = fim) => ds.some((d) => d > e.em && d.getTime() <= ate);
    // Escrevemos de outro jeito antes de a pessoa responder: a resposta é àquela mensagem.
    const outra = Math.min(...a.nossas.filter((n) => !daRegua.has(n.id) && n.em > e.em).map((n) => n.em.getTime()));
    const parada = dentro(a.paradas);
    return { id: e.id, fechado: e.em.getTime() + JANELA_MS <= agora.getTime(), parada, resposta: !parada && dentro(a.respostas, Math.min(fim, outra)), visita: dentro(a.visitas), proposta: dentro(a.propostas), venda: dentro(a.vendas) };
  });
}

/** maduros: envios com o resultado fechado; só eles entram na taxa. Os outros números contam todos os envios. */
export type Placar = { enviados: number; maduros: number; respostas: number; visitas: number; propostas: number; vendas: number; paradas: number };

export function placarDe(rs: Resultado[]): Placar {
  const fechados = rs.filter((r) => r.fechado);
  const n = (k: "visita" | "proposta" | "venda" | "parada") => rs.filter((r) => r[k]).length;
  return { enviados: rs.length, maduros: fechados.length, respostas: fechados.filter((r) => r.resposta).length, visitas: n("visita"), propostas: n("proposta"), vendas: n("venda"), paradas: n("parada") };
}

// ------------------------------------------------------------------ escolha

type Taxa = Pick<Placar, "maduros" | "respostas">;

/** Chance de a taxa de resposta de `x` ser maior que a de `y` (Beta com partida uniforme, conta exata). */
export function chanceDeSerMelhor(x: Taxa, y: Taxa): number {
  const lf = [0];
  const logFat = (n: number) => {
    for (let i = lf.length; i <= n; i++) lf.push(lf[i - 1] + Math.log(i));
    return lf[n];
  };
  const logBeta = (a: number, b: number) => logFat(a - 1) + logFat(b - 1) - logFat(a + b - 1);
  const [ax, bx, ay, by] = [x.respostas + 1, x.maduros - x.respostas + 1, y.respostas + 1, y.maduros - y.respostas + 1];
  let p = 0;
  for (let i = 0; i < ax; i++) p += Math.exp(logBeta(ay + i, bx + by) - Math.log(bx + i) - logBeta(1 + i, bx) - logBeta(ay, by));
  return Math.min(1, Math.max(0, p));
}

/**
 * Parte dos envios de cada versão. null: ainda não dá para comparar, elas se revezam.
 */
export function partes(a: Taxa, b: Taxa): [number, number] | null {
  if (Math.min(a.maduros, b.maduros) < MINIMO_PARA_COMPARAR) return null;
  const pa = Math.min(1 - PISO, Math.max(PISO, chanceDeSerMelhor(a, b)));
  return [pa, 1 - pa];
}

/** Um texto que só serve a quem tem prévia nova vai para outro público: comparar as taxas seria injusto. */
export const mesmoPublico = (a: string, b: string) => a.includes("[link atualizado]") === b.includes("[link atualizado]");

/** Quais versões saem do ar agora, e por quê. Perder só vale com outra no lugar; incomodar vale sempre. */
export function saemDoAr<T extends { placar: Placar; texto: string }>(versoes: T[]): { versao: T; situacao: "SUSPENSA" | "RETIRADA" }[] {
  const suspensas = versoes.filter((v) => passouDoLimiteDeParadas(v.placar.enviados, v.placar.paradas));
  const ficam = versoes.filter((v) => !suspensas.includes(v));
  const saem: { versao: T; situacao: "SUSPENSA" | "RETIRADA" }[] = suspensas.map((versao) => ({ versao, situacao: "SUSPENSA" }));
  if (ficam.length === 2 && mesmoPublico(ficam[0].texto, ficam[1].texto) && ficam.every((v) => v.placar.maduros >= MINIMO_PARA_RETIRAR)) {
    const p = chanceDeSerMelhor(ficam[0].placar, ficam[1].placar);
    if (p < CHANCE_DE_RETIRAR) saem.push({ versao: ficam[0], situacao: "RETIRADA" });
    else if (1 - p < CHANCE_DE_RETIRAR) saem.push({ versao: ficam[1], situacao: "RETIRADA" });
  }
  return saem;
}

/** Em palavras, para o painel. Nunca "vencedora": é uma tendência. */
export function tendencia(a: Placar, b: Placar): string {
  const faltam = MINIMO_PARA_COMPARAR - Math.min(a.maduros, b.maduros);
  if (faltam > 0) return `Ainda é cedo para comparar: a conta começa com ${MINIMO_PARA_COMPARAR} envios de cada versão com o prazo de 7 dias encerrado.`;
  const p = chanceDeSerMelhor(a, b);
  const maior = Math.max(p, 1 - p);
  if (maior < 0.8) return "Sem diferença clara entre as duas até aqui.";
  return `Tendência: a versão ${p > 0.5 ? "A" : "B"} recebe mais respostas (${Math.min(99, Math.round(maior * 100))}% de chance) e por isso sai mais.`;
}
