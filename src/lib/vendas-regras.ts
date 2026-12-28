/**
 * Regras puras do painel de vendas: o caminho de cada negócio, do primeiro contato ao
 * pagamento. Cada um conta uma vez por etapa, na semana do primeiro contato: uma venda
 * de janeiro aparece no grupo que a gerou.
 */
import { FUSO, fusoDe, inicioDoDia, normalizar } from "./regras.ts";
import { horaLocal, ramoDe, RAMOS, SEQUENCIAS, type Ramo, type Sequencia } from "./regua-regras.ts";

const DIA = 86_400_000;
const PRAZO_RESPOSTA_MS = 7 * DIA;

// ------------------------------------------------------------------ ficha

/** O que aconteceu com um negócio, como está no banco. Datas em qualquer ordem. */
export type FatosVenda = {
  id: string;
  nome: string;
  categoria: string | null;
  cidade: string | null;
  whatsapp?: string | null;
  etapa: string;
  etapaEm: Date | null;
  valorFechado: number | null;
  nossas: { em: Date; texto: string }[];
  /** Só de gente: robô fica de fora. */
  respostas: Date[];
  paradas: Date[];
  previas: { slug: string; linkPublico: string | null; enviada: boolean }[];
  visitas: Date[];
  ofertas: { degrau: number }[];
  pagamentos: { valor: number; em: Date }[];
  ligacoes: { atendeu: boolean }[];
  envios: { sequencia: string; versao: string | null }[];
  custoMicro: number;
};

export type Ficha = {
  id: string;
  nome: string;
  ramo: Ramo;
  cidade: string;
  contato: Date;
  hora: number;
  envios: { sequencia: string; versao: string | null }[];
  link: boolean;
  viu: boolean;
  respondeu: boolean;
  proposta: boolean;
  /** Centavos; null: não pagou. */
  pago: number | null;
  /** Cada pagamento, ou o valor informado ao fechar à mão. */
  pagamentos: { valor: number; em: Date }[];
  parou: boolean;
  /** Maior desconto já dito: 0 = nenhum. */
  desconto: number;
  ligacoes: number;
  atendidas: number;
  custoMicro: number;
};

/** "Cuiabá", "cuiaba - MT" e "Cuiabá, MT" são a mesma cidade. */
export const nomeCidade = (c: string) => c.split(/[,/(]| - /)[0].trim().replace(/[\s-]+[A-Z]{2}$/, "");
export const chaveCidade = (c: string) => normalizar(nomeCidade(c)).trim() || "sem-cidade";

const ms = (ds: Date[]) => ds.map((d) => d.getTime()).sort((a, b) => a - b);

/** O que a pessoa escreveu, sem o próprio pedido para parar. */
function conversa(f: FatosVenda): number[] {
  const parou = ms(f.paradas)[0];
  const respostas = ms(f.respostas);
  return parou === undefined ? respostas : respostas.filter((r) => r <= parou).slice(0, -1);
}

/** Alguém respondeu em até 7 dias da nossa mensagem anterior. */
function respondeuNoPrazo(f: FatosVenda, respostas: number[]): boolean {
  const nossas = ms(f.nossas.map((n) => n.em));
  return respostas.some((r) => {
    const antes = nossas.findLast((n) => n < r);
    return antes !== undefined && r - antes <= PRAZO_RESPOSTA_MS;
  });
}

/** null: ainda não recebeu mensagem nossa. As etapas são coerentes: quem pagou teve proposta, e quem teve proposta respondeu. */
export function fichaDe(f: FatosVenda): Ficha | null {
  if (!f.nossas.length) return null;
  const contato = f.nossas.reduce((a, n) => (n.em < a ? n.em : a), f.nossas[0].em);
  // O que passou do Pix foi recebido por fora: vale a data em que o negócio foi fechado.
  const porFora = f.etapa === "FECHADO" ? (f.valorFechado ?? 0) - f.pagamentos.reduce((s, p) => s + p.valor, 0) : 0;
  const pagamentos = porFora > 0 || (f.etapa === "FECHADO" && !f.pagamentos.length) ? [...f.pagamentos, { valor: porFora, em: f.etapaEm ?? contato }] : f.pagamentos;
  const pago = pagamentos.length ? pagamentos.reduce((s, p) => s + p.valor, 0) : null;
  const respostas = conversa(f);
  const gente = respostas.some((r) => r > contato.getTime());
  const proposta = pago !== null || (f.ofertas.length > 0 && gente);
  const viu = f.visitas.some((v) => v > contato);
  return {
    id: f.id,
    nome: f.nome,
    ramo: ramoDe(f.categoria, f.nome),
    cidade: f.cidade?.trim() ?? "",
    contato,
    hora: horaLocal(contato, fusoDe(f)),
    envios: f.envios,
    link: viu || f.previas.some((p) => p.enviada || f.nossas.some((n) => n.texto.includes(p.slug) || (!!p.linkPublico && n.texto.includes(p.linkPublico)))),
    viu,
    respondeu: proposta || respondeuNoPrazo(f, respostas),
    proposta,
    pago,
    pagamentos,
    parou: f.paradas.length > 0,
    desconto: Math.max(0, ...f.ofertas.map((o) => o.degrau)),
    ligacoes: f.ligacoes.length,
    atendidas: f.ligacoes.filter((l) => l.atendeu).length,
    custoMicro: f.custoMicro,
  };
}

// ------------------------------------------------------------------ período e filtros

/** Segunda-feira, 0h, da semana de `d`. */
export function inicioDaSemana(d = new Date()): Date {
  const dia = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d)}T12:00:00Z`);
  return inicioDoDia(new Date(dia.getTime() - ((dia.getUTCDay() + 6) % 7) * DIA));
}

export type Periodo = { /** null: desde o começo. */ de: Date | null; /** Não entra. */ ate: Date; nome: string };
export const PERIODOS = { semana: "Esta semana", "4sem": "4 semanas", "13sem": "13 semanas", tudo: "Tudo" } as const;
export const diaIso = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d);
const diaCurto = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO });

export function periodoDe(p: { p?: string; de?: string; ate?: string }, agora = new Date()): Periodo & { id: string } {
  const amanha = new Date(inicioDoDia(agora).getTime() + DIA);
  const dia = (s?: string) => {
    const d = s && /^\d{4}-\d\d-\d\d$/.test(s) ? new Date(`${s}T12:00:00Z`) : null;
    return d && !Number.isNaN(d.getTime()) && s! >= "2020" && diaIso(d) === s ? inicioDoDia(d) : null;
  };
  const [de, ate] = [dia(p.de), dia(p.ate)];
  if ((de || ate) && !(de && ate && de > ate)) return { id: "", de, ate: ate ? new Date(ate.getTime() + DIA) : amanha, nome: de && ate ? `${diaCurto(de)} a ${diaCurto(ate)}` : de ? `Desde ${diaCurto(de)}` : `Até ${diaCurto(ate!)}` };
  const id = p.p && Object.hasOwn(PERIODOS, p.p) ? (p.p as keyof typeof PERIODOS) : "4sem";
  const semanas = { semana: 0, "4sem": 3, "13sem": 12, tudo: null }[id];
  return { id, de: semanas === null ? null : new Date(inicioDaSemana(agora).getTime() - semanas * 7 * DIA), ate: amanha, nome: PERIODOS[id] };
}

/** Faixas da hora do primeiro contato, no relógio do cliente. */
export const FAIXAS: Record<string, { nome: string; de: number; ate: number }> = {
  manha: { nome: "Até 11h", de: 0, ate: 11 },
  almoco: { nome: "11h às 14h", de: 11, ate: 14 },
  tarde: { nome: "14h às 17h", de: 14, ate: 17 },
  noite: { nome: "Depois das 17h", de: 17, ate: 24 },
};
const faixaDe = (h: number) => Object.keys(FAIXAS).find((k) => h >= FAIXAS[k].de && h < FAIXAS[k].ate)!;
/** Quem só recebeu a abertura, sem passar pela régua. */
export const SO_ABERTURA = "ABERTURA";

export type Filtros = { ramo?: string; cidade?: string; sequencia?: string; versao?: string; faixa?: string };

const doFiltro = (e: { sequencia: string; versao: string | null }, x: Filtros) => (!x.sequencia || e.sequencia === x.sequencia) && (!x.versao || e.versao === x.versao);
export const passaNosFiltros = (f: Ficha, x: Filtros) =>
  (!x.ramo || f.ramo === x.ramo) &&
  (!x.cidade || chaveCidade(f.cidade) === x.cidade) &&
  (!x.faixa || faixaDe(f.hora) === x.faixa) &&
  (x.sequencia === SO_ABERTURA ? !f.envios.length : (!x.sequencia && !x.versao) || f.envios.some((e) => doFiltro(e, x)));

export const dentro = (d: Date, p: Periodo) => (!p.de || d >= p.de) && d < p.ate;

// ------------------------------------------------------------------ contas

/** Cada número do painel é o tamanho de uma destas listas. */
export const LISTAS = {
  contatados: { nome: "Contatados", tem: () => true },
  link: { nome: "Receberam o link da prévia", tem: (f: Ficha) => f.link },
  viram: { nome: "Viram a prévia", tem: (f: Ficha) => f.viu },
  responderam: { nome: "Responderam", tem: (f: Ficha) => f.respondeu },
  proposta: { nome: "Receberam proposta", tem: (f: Ficha) => f.proposta },
  pagaram: { nome: "Pagaram", tem: (f: Ficha) => f.pago !== null },
  pararam: { nome: "Pediram para parar", tem: (f: Ficha) => f.parou },
  desconto: { nome: "Receberam desconto", tem: (f: Ficha) => f.desconto > 0 },
  ligacoes: { nome: "Receberam ligação", tem: (f: Ficha) => f.ligacoes > 0 },
} as const;
export type Lista = keyof typeof LISTAS;
export const ehLista = (v: unknown): v is Lista | "recebidos" => v === "recebidos" || (typeof v === "string" && Object.hasOwn(LISTAS, v));

export type Contas = Record<Lista, number> & {
  /** De 0 a 1; null: ainda não há com o que dividir. */
  taxas: { visita: number | null; resposta: number | null; proposta: number | null; fechamento: number | null; parada: number | null };
  valorPago: number;
  /** Quanto abaixo do preço cheio, de 0 a 1. */
  descontoMedio: number | null;
  custoMicro: number;
  custoPorVendaMicro: number | null;
  totalLigacoes: number;
  atendidas: number;
};

export function contar(fs: Ficha[], precoCheio: number): Contas {
  const n = Object.fromEntries((Object.keys(LISTAS) as Lista[]).map((k) => [k, fs.filter(LISTAS[k].tem).length])) as Record<Lista, number>;
  const taxa = (a: number, b: number) => (b ? a / b : null);
  const soma = (g: (f: Ficha) => number) => fs.reduce((s, f) => s + g(f), 0);
  const comValor = fs.filter((f) => f.pago);
  const valorPago = soma((f) => f.pago ?? 0);
  const custoMicro = soma((f) => f.custoMicro);
  return {
    ...n,
    taxas: { visita: taxa(n.viram, n.link), resposta: taxa(n.responderam, n.contatados), proposta: taxa(n.proposta, n.responderam), fechamento: taxa(n.pagaram, n.proposta), parada: taxa(n.pararam, n.contatados) },
    valorPago,
    // Fechado à mão sem valor não entra na média.
    descontoMedio: comValor.length ? Math.max(0, precoCheio - valorPago / comValor.length) / precoCheio : null,
    custoMicro,
    custoPorVendaMicro: n.pagaram ? custoMicro / n.pagaram : null,
    totalLigacoes: soma((f) => f.ligacoes),
    atendidas: soma((f) => f.atendidas),
  };
}

export const CORTES = { ramo: "Ramo", cidade: "Cidade", semana: "Semana", faixa: "Hora do contato", sequencia: "Sequência" } as const;
export type Corte = keyof typeof CORTES;
export type Grupo = { chave: string; nome: string; contas: Contas };

/** A mesma conta, aberta por um corte. Fora sequência, cada negócio cai em um grupo só: a soma é o total. */
export function abrirPor(fs: Ficha[], corte: Corte, precoCheio: number, filtros: Filtros = {}): Grupo[] {
  const grupos = new Map<string, { nome: string; fs: Ficha[]; ordem: number }>();
  const por = (chave: string, nome: string, ordem: number, f: Ficha) => {
    const g = grupos.get(chave) ?? { nome, fs: [], ordem };
    g.fs.push(f);
    grupos.set(chave, g);
  };
  for (const f of fs) {
    if (corte === "ramo") por(f.ramo, RAMOS[f.ramo].nome, 0, f);
    else if (corte === "cidade") por(chaveCidade(f.cidade), nomeCidade(f.cidade) || "Sem cidade", 0, f);
    else if (corte === "faixa") por(faixaDe(f.hora), FAIXAS[faixaDe(f.hora)].nome, -FAIXAS[faixaDe(f.hora)].de, f);
    else if (corte === "semana") {
      const s = inicioDaSemana(f.contato);
      por(diaIso(s), `${diaCurto(s)} a ${diaCurto(new Date(s.getTime() + 6 * DIA))}`, s.getTime(), f);
    } else {
      // Só os envios que passam no filtro: o clique na linha abre os mesmos negócios.
      const seqs = [...new Set(f.envios.filter((e) => doFiltro(e, filtros)).map((e) => e.sequencia))];
      if (!seqs.length) por(SO_ABERTURA, "Só a abertura", 0, f);
      for (const s of seqs) por(s, SEQUENCIAS[s as Sequencia]?.nome ?? s, 0, f);
    }
  }
  return [...grupos].map(([chave, g]) => ({ chave, nome: g.nome, contas: contar(g.fs, precoCheio), ordem: g.ordem })).sort((a, b) => b.ordem - a.ordem || b.contas.contatados - a.contas.contatados || a.nome.localeCompare(b.nome)).map(({ chave, nome, contas }) => ({ chave, nome, contas }));
}

export type PainelVendas = { periodo: Periodo; fichas: Ficha[]; contas: Contas; /** Vendas pagas no período, de qualquer semana de contato. */ recebidos: Ficha[]; valorRecebido: number };

export function painelDe(todas: Ficha[], periodo: Periodo, filtros: Filtros, precoCheio: number): PainelVendas {
  const filtradas = todas.filter((f) => passaNosFiltros(f, filtros));
  const fichas = filtradas.filter((f) => dentro(f.contato, periodo));
  const recebidos = filtradas.filter((f) => f.pagamentos.some((p) => dentro(p.em, periodo)));
  const valorRecebido = recebidos.flatMap((f) => f.pagamentos).reduce((s, p) => s + (dentro(p.em, periodo) ? p.valor : 0), 0);
  return { periodo, fichas, contas: contar(fichas, precoCheio), recebidos, valorRecebido };
}

/** A lista por trás de um número. */
export const listaDe = (p: PainelVendas, l: Lista | "recebidos") => (l === "recebidos" ? p.recebidos : p.fichas.filter(LISTAS[l].tem));

// ------------------------------------------------------------------ em palavras

export const emPct = (x: number | null) => (x === null ? "sem dados" : `${(x * 100).toLocaleString("pt-BR", { maximumFractionDigits: x > 0 && x < 0.1 ? 1 : 0 })}%`);
export const emReais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ").replace(/,00$/, "");

/** Resumo da semana que passou, para o WhatsApp do dono. Os números são os do painel. */
export function textoDoResumo(semana: PainelVendas, mes: PainelVendas, dolar: number, link: string): string {
  const linhas = (p: PainelVendas) => {
    const c = p.contas;
    return [
      `Contatados: ${c.contatados}`,
      `Responderam: ${c.responderam} (${emPct(c.taxas.resposta)})`,
      `Viram a prévia: ${c.viram} de ${c.link}`,
      `Com proposta: ${c.proposta}`,
      `Pagaram: ${c.pagaram}${c.valorPago ? `, ${emReais(c.valorPago)}` : ""}`,
      `Pediram para parar: ${c.pararam}`,
    ].join("\n");
  };
  const c = mes.contas;
  return [
    `*Garimpo: semana de ${semana.periodo.nome}*`,
    `*Quem foi contatado na semana*\n${linhas(semana)}`,
    `*Dinheiro que entrou na semana*\n${semana.recebidos.length ? `${semana.recebidos.length} ${semana.recebidos.length === 1 ? "venda" : "vendas"}, ${emReais(semana.valorRecebido)}` : "Nenhuma venda."}`,
    `*Quem foi contatado nas últimas 4 semanas (${mes.periodo.nome})*\n${linhas(mes)}${c.descontoMedio !== null ? `\nDesconto médio: ${emPct(c.descontoMedio)}` : ""}${c.custoPorVendaMicro !== null ? `\nCusto por venda: ${emReais(Math.round((c.custoPorVendaMicro / 1e6) * dolar * 100))}` : ""}`,
    `Respostas que chegarem depois ainda entram na conta de cada semana.${link ? `\n\nVer no painel: ${link}` : ""}`,
  ].filter(Boolean).join("\n\n");
}

/** Vez do resumo: segunda ou terça, das 8h às 20h. Devolve a segunda-feira que o identifica. */
export function vezDoResumo(agora: Date): string | null {
  const segunda = inicioDaSemana(agora);
  const dias = Math.floor((agora.getTime() - segunda.getTime()) / DIA);
  const h = horaLocal(agora);
  return dias <= 1 && h >= 8 && h < 20 ? diaIso(segunda) : null;
}

/** A semana que passou e as quatro últimas, sempre de segunda a domingo. */
export function periodosDoResumo(agora: Date): { semana: Periodo; mes: Periodo } {
  const fim = new Date(inicioDaSemana(agora).getTime() - DIA);
  const ate = (dias: number) => periodoDe({ de: diaIso(new Date(fim.getTime() - (dias - 1) * DIA)), ate: diaIso(fim) });
  return { semana: ate(7), mes: ate(28) };
}
