/**
 * Regras puras de preço: a escada de descontos, o valor em vigor de cada negócio e
 * a leitura de preços num texto. A IA nunca escolhe o valor: o que ela escreve é
 * conferido aqui, e um preço fora da vez não sai.
 */
import { FUSO, normalizar } from "./regras.ts";

/** Valor em centavos. horas: por quanto tempo a oferta vale (null = sem prazo). */
export type Degrau = { valor: number; horas: number | null };
export type ConfigPrecos = { ligado: boolean; prazoDias: number; degraus: Degrau[] };
export const PRECOS_PADRAO: ConfigPrecos = {
  ligado: true,
  prazoDias: 7,
  degraus: [
    { valor: 120_000, horas: null },
    { valor: 100_000, horas: 48 },
    { valor: 80_000, horas: 48 },
    { valor: 60_000, horas: 24 },
  ],
};

export type OfertaFeita = { degrau: number; valor: number; validaAte: Date | null; em: Date };
export type SituacaoPreco = {
  cheio: number;
  /** O que a pessoa paga se fechar agora. */
  vigente: { degrau: number; valor: number; validaAte: Date | null };
  /** Último degrau já dito (−1: nenhum preço ainda). */
  feito: number;
  /** O próximo degrau, se já pode ser oferecido na conversa. */
  proximo: { degrau: number; valor: number; horas: number | null } | null;
  /** Valores que a própria pessoa propôs, entre o próximo degrau e o preço em vigor: aceitar custa menos que descer. */
  propostos: number[];
};

/** `genteEm`: última fala de uma pessoa. Só se baixa o preço de quem respondeu depois da última oferta. */
export function situacaoDoPreco(c: ConfigPrecos, ofertas: OfertaFeita[], genteEm: Date | null, agora = new Date(), doCliente: number[] = []): SituacaoPreco {
  const cheio = c.degraus[0].valor;
  const ultima = ofertas.reduce<OfertaFeita | null>((a, o) => (!a || o.degrau > a.degrau ? o : a), null);
  const vale = ofertas.filter((o) => o.degrau > 0 && (!o.validaAte || o.validaAte > agora)).sort((a, b) => a.valor - b.valor)[0];
  const feito = ultima?.degrau ?? -1;
  const d = c.degraus[feito + 1];
  const respondeu = !!ultima && !!genteEm && genteEm > ultima.em;
  const vigente = vale ? { degrau: vale.degrau, valor: vale.valor, validaAte: vale.validaAte } : { degrau: 0, valor: cheio, validaAte: null };
  const proximo = d && (feito < 0 || respondeu) ? { degrau: feito + 1, ...d } : null;
  return { cheio, vigente, feito, proximo, propostos: proximo && feito >= 0 ? doCliente.filter((v) => v > proximo.valor && v < vigente.valor) : [] };
}

/** Fim da oferta, em hora cheia. */
export const validadeDe = (horas: number | null, agora = new Date()) => (horas ? new Date(Math.ceil((agora.getTime() + horas * 3_600_000) / 3_600_000) * 3_600_000) : null);

/** "30/12 às 15h" */
export function diaEHora(d: Date): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} às ${Number(p.hour)}h${p.minute === "00" ? "" : p.minute}`;
}
/** "R$ 1.000" (sem centavos quando não há). */
export const reais = (centavos: number) => `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: centavos % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

// ------------------------------------------------------------------ preços num texto

const EXTENSO: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19,
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900,
};
const NUM = `(?:${Object.keys(EXTENSO).sort((a, b) => b.length - a.length).join("|")}|mil)`;
const porExtenso = (t: string) => {
  let total = 0;
  let parte = 0;
  for (const p of t.split(/\s+/)) {
    if (p === "mil") [total, parte] = [total + (parte || 1) * 1000, 0];
    else parte += EXTENSO[p] ?? 0;
  }
  return total + parte;
};
const emNumero = (t: string) => Number(t.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."));

export type PrecoNoTexto = { trecho: string; /** Centavos; null para porcentagem ou parcela. */ valor: number | null };

/** Todo dinheiro, porcentagem de desconto e parcela que o texto cita, em número ou por extenso. */
export function precosNoTexto(texto: string): PrecoNoTexto[] {
  const t = normalizar(texto).replace(/https?:\/\/\S+/g, " ").replace(/\s+/g, " ");
  const achados: PrecoNoTexto[] = [];
  const N = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
  const MOEDA = String.raw`(?:reais|real|contos?|pilas?|pratas?)\b`;
  const PISTA = String.raw`\b(?:por|sai(?: a| por)?|fica(?: em| por)?|faco(?: a| por)?|fecho (?:em|por|a)|fechamos (?:em|por|a)|custa|valor (?:de|e)|preco (?:de|e)|chego (?:a|em)|chegar (?:a|em))`;
  const FIM = String.raw`(?=\s*(?:$|[.,;!?)]|no pix|a vista|a prazo|pra |para |se |ate |e |com |hoje|agora|fechado))`;
  const some = (r: RegExp, valor: (m: RegExpMatchArray) => number | null) => {
    for (const m of t.matchAll(r)) achados.push({ trecho: m[0].trim(), valor: valor(m) });
  };
  const c = (n: number) => Math.round(n * 100);
  some(new RegExp(String.raw`(?:r\$|brl)\s*(${N})(\s*(?:mil|k)\b)?`, "g"), (m) => c(emNumero(m[1]) * (m[2] ? 1000 : 1)));
  some(new RegExp(String.raw`(?<![\d.,])(${N})(\s*(?:mil|k))?\s*${MOEDA}`, "g"), (m) => c(emNumero(m[1]) * (m[2] ? 1000 : 1)));
  some(new RegExp(String.raw`(?<![\d.,])(\d{1,3})\s*(?:mil|k)\b${FIM}`, "g"), (m) => c(Number(m[1]) * 1000));
  some(new RegExp(String.raw`${PISTA}\s+(?:so |apenas |ate )?(\d{1,3}\.\d{3}|\d{3,5})(?:,\d{2})?${FIM}`, "g"), (m) => (/^(?:19|20)\d\d$/.test(m[1]) ? 0 : c(emNumero(m[1]))));
  some(new RegExp(String.raw`\b${NUM}(?:\s+(?:e\s+)?${NUM})*\b(?=(\s+${MOEDA})?)`, "g"), (m) => {
    const v = porExtenso(m[0]);
    const antes = t.slice(Math.max(0, m.index! - 24), m.index);
    const depois = t.slice(m.index! + m[0].length);
    if (/^\s+por cento/.test(depois) || m[0] === "cento") return 0;
    if (m[1]) return c(v);
    return v >= 100 && (new RegExp(`${PISTA}\\s+(?:so |apenas |ate )?$`).test(antes) || (m[0] !== "mil" && new RegExp(`^${FIM}`).test(depois))) ? c(v) : 0;
  });
  const PCT = String.raw`(?:\d{1,3}(?:,\d+)?\s*%|(?:\d{1,3}|${NUM}(?:\s+e\s+${NUM})?)\s+por cento)`;
  some(new RegExp(String.raw`${PCT}\s*(?:de\s+)?(?:off\b|desconto|a menos|mais barato|abatimento)|(?:desconto|abatimento|off)\s+(?:de\s+)?(?:ate\s+)?${PCT}|\b(?:pela metade|metade do (?:preco|valor))`, "g"), () => null);
  some(/\b\d{1,2}\s*x\s*(?:de|sem|no|r\$)|\b(?:em|ate) \d{1,2}\s*(?:x|vezes)\b|\bparcel(?:o|a|ar|amos|ado|as)\b/g, () => null);
  return achados.filter((a) => a.valor !== 0);
}

/** Números que a pessoa pode ter proposto ("faz por 900?"). Folgado: só serve para aceitar um valor dentro da faixa. */
export const valoresCitados = (texto: string) => [...new Set([...precosNoTexto(texto).flatMap((p) => (p.valor ? [p.valor] : [])), ...[...normalizar(texto).matchAll(/(?<![\d.,/:])(\d\.\d{3}|\d{3,4})(?![\d/:]|[.,]\d)/g)].map((m) => Number(m[1].replace(".", "")) * 100)])];

/** O preço que o dono disse por conta própria: o menor citado entre o mínimo e o preço cheio. Só anota se baixou. */
export function precoDitoPorVoce(texto: string, c: ConfigPrecos, feito: number): { degrau: number; valor: number } | null {
  const [cheio, minimo] = [c.degraus[0].valor, c.degraus.at(-1)!.valor];
  const valor = Math.min(...precosNoTexto(texto).flatMap((p) => (p.valor !== null && p.valor >= minimo && p.valor <= cheio ? [p.valor] : [])));
  if (!Number.isFinite(valor)) return null;
  // R$ 900 fica no degrau de R$ 800: o próximo desconto é o de baixo.
  const degrau = c.degraus.findIndex((d) => d.valor <= valor);
  return degrau > feito ? { degrau, valor } : null;
}

export type LeituraPreco = { problema: string | null; /** Degrau que o texto oferece pela primeira vez. */ oferta: { degrau: number; valor: number; horas: number | null } | null };

/**
 * O texto só pode citar o preço cheio, o que está em vigor ou o próximo degrau.
 * `degrau`: a régua diz qual degrau é o da vez, mesmo sem resposta da pessoa.
 */
export function lerPreco(texto: string, c: ConfigPrecos, s: SituacaoPreco, degrau?: number): LeituraPreco {
  const vez = degrau !== undefined && degrau === s.feito + 1 && c.degraus[degrau] ? { degrau, ...c.degraus[degrau] } : degrau === undefined ? s.proximo : null;
  const propostos = degrau === undefined ? s.propostos : [];
  const podem = new Set([s.cheio, s.vigente.valor, ...(vez ? [vez.valor] : []), ...propostos]);
  const citados = precosNoTexto(texto);
  const errado = citados.find((p) => p.valor === null || !podem.has(p.valor));
  if (errado) return { problema: errado.trecho, oferta: null };
  const cita = (v: number) => citados.some((p) => p.valor === v);
  if (s.feito < 0) return { problema: null, oferta: cita(s.cheio) ? { degrau: 0, ...c.degraus[0] } : null };
  const aceito = propostos.find(cita);
  if (vez && aceito && !cita(vez.valor)) return { problema: null, oferta: { ...vez, valor: aceito } };
  return { problema: null, oferta: vez && vez.valor !== s.cheio && vez.valor !== s.vigente.valor && cita(vez.valor) ? vez : null };
}

/** Preenche "[data e hora]" com o prazo; a oferta que não diz o prazo ganha uma frase com ele. */
export function comPrazo(texto: string, validaAte: Date | null, oferta: boolean): string {
  if (!validaAte) return texto;
  const quando = diaEHora(validaAte);
  if (texto.includes("[data e hora]")) return texto.replaceAll("[data e hora]", quando);
  return oferta && !texto.includes(quando) ? `${texto.trimEnd()} Esse valor vale até ${quando}.` : texto;
}

/** O que a IA sabe do preço deste negócio. Vem do sistema: vale acima do que as instruções disserem. */
export function precoParaIa(c: ConfigPrecos, s: SituacaoPreco, cobra: boolean, agora = new Date()): string {
  const l = [`- Preço cheio: ${reais(s.cheio)}, à vista no Pix, no ar em até ${c.prazoDias} dias.`];
  if (s.feito < 0) l.push(`- Ainda não dissemos o preço. Só diga quando perguntarem ou quando a pessoa já contou o que precisa e mostrou interesse. A proposta tem cinco partes, em até 4 frases: o que ela disse que precisa, o que está incluído, o prazo de até ${c.prazoDias} dias, ${reais(s.cheio)} e uma pergunta para avançar. Não fale em desconto.`);
  else if (s.vigente.degrau) l.push(`- Em vigor agora: ${reais(s.vigente.valor)}${s.vigente.validaAte ? `, até ${diaEHora(s.vigente.validaAte)}` : ""}. Pode repetir este valor.`);
  else l.push(`- Já dissemos ${reais(s.cheio)}. ${s.feito > 0 ? "O desconto que demos venceu e não volta." : "É o valor em vigor."}`);
  if (s.feito >= 0 && s.proximo) {
    const v = validadeDe(s.proximo.horas, agora);
    l.push(`- Só se a pessoa disser que o preço é o que impede, ou pedir menos, você pode oferecer ${reais(s.proximo.valor)}${v ? ` à vista até [data e hora] (escreva assim, com os colchetes: o sistema põe a data)` : ""}, com "objecao":"preco". Antes do primeiro desconto, pergunte: "É o valor em si ou o momento que está apertado?" Se for o momento, combine uma data.`);
    if (s.propostos.length) l.push(`- A pessoa propôs ${s.propostos.map(reais).join(" ou ")}: pode aceitar, com "objecao":"preco".`);
  } else if (s.feito >= c.degraus.length - 1) l.push("- Não há mais desconto. Se ainda não servir, use acao \"humano\".");
  else if (s.feito >= 0) l.push("- Não ofereça outro valor agora: a pessoa ainda não respondeu ao último.");
  l.push("- Nunca escreva outro valor, porcentagem, parcela, frete, mensalidade ou brinde. Se pedirem parcelamento ou algo fora disso, use acao \"humano\".");
  l.push(
    cobra && s.feito >= 0
      ? '- A pessoa disse que quer fechar ou pagar no valor em vigor, ou pediu o link de novo: use acao "cobrar", com uma mensagem curta. O sistema cria o Pix e põe o link no fim: não escreva link nem chave Pix.'
      : cobra
        ? "- Quer fechar sem saber o preço: diga o preço primeiro."
        : '- A pessoa disse que quer fechar ou pagar: use acao "humano".',
  );
  l.push('- A pessoa disse que já pagou ou mandou comprovante: agradeça, diga que vai conferir e preencha "aviso". Nunca confirme um pagamento.');
  return l.join("\n");
}

// ------------------------------------------------------------------ objeções

/** Quantas vezes a IA responde à mesma objeção antes de combinar uma data ou encerrar. Oferta de preço não conta. */
export const OBJECOES: Record<string, { nome: string; limite: number }> = {
  preco: { nome: "achou caro", limite: 2 },
  momento: { nome: "não é o momento", limite: 2 },
  pensar: { nome: "vai pensar", limite: 2 },
  socio: { nome: "precisa falar com o sócio", limite: 2 },
  ja_tem_site: { nome: "já tem site", limite: 1 },
  instagram: { nome: "só usa Instagram", limite: 1 },
  ja_tem_quem: { nome: "já tem quem faça", limite: 1 },
  golpe: { nome: "desconfiou", limite: 2 },
};
