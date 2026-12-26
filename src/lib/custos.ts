import "server-only";

import { db } from "@/lib/db";
import { inicioDoDia } from "@/lib/regras";

/**
 * Custos: cada chamada de IA, transcrição e voz vira uma linha em Gasto, com o
 * preço da tabela (editável em Custos → Preços). Agentes externos (Claude Code,
 * OpenClaw, n8n…) reportam o que gastaram pela API e entram na mesma conta.
 *
 * Preços em US$: IA por 1 milhão de tokens; transcrição por hora de áudio;
 * voz por 1.000 caracteres. Os padrões abaixo são referência (conferidos em
 * 30/11/2026) e podem mudar: confira no site de cada provedor.
 */

export type PrecoIa = { entrada: number; saida: number };
export type Precos = {
  dolar: number;
  ia: Record<string, PrecoIa>;
  transcricao: Record<string, number>;
  voz: Record<string, number>;
};

export const PRECOS_PADRAO: Precos = {
  dolar: 5.4,
  ia: {
    "claude-opus-5-5": { entrada: 4, saida: 20 },
    "claude-sonnet-5-5": { entrada: 2, saida: 10 },
    "claude-haiku-5-5": { entrada: 0.1, saida: 0.5 },
    "gpt-5": { entrada: 1.25, saida: 10 },
    "gpt-5-mini": { entrada: 0.25, saida: 2 },
    "gemini-2.5-flash": { entrada: 0.3, saida: 2.5 },
    "grok-4.3": { entrada: 1.25, saida: 2.5 },
    "deepseek-v4-flash": { entrada: 0.14, saida: 0.28 },
  },
  transcricao: { groq: 0.04, elevenlabs: 0.2, openai: 0.36, deepgram: 0.26, compativel: 0 },
  voz: { "elevenlabs:eleven_v3": 0.1, "elevenlabs:eleven_multilingual_v2": 0.1, "elevenlabs:eleven_flash_v2_5": 0.05, "elevenlabs:eleven_turbo_v2_5": 0.05, openai: 0.015, local: 0 },
};

export async function lerPrecos(): Promise<Precos> {
  const v = (await db.config.findUnique({ where: { chave: "precos" } }))?.valor;
  if (!v) return PRECOS_PADRAO;
  try {
    const p = JSON.parse(v) as Partial<Precos>;
    return { dolar: p.dolar ?? PRECOS_PADRAO.dolar, ia: { ...PRECOS_PADRAO.ia, ...p.ia }, transcricao: { ...PRECOS_PADRAO.transcricao, ...p.transcricao }, voz: { ...PRECOS_PADRAO.voz, ...p.voz } };
  } catch {
    return PRECOS_PADRAO;
  }
}

export async function salvarPrecos(p: Precos) {
  await db.config.upsert({ where: { chave: "precos" }, update: { valor: JSON.stringify(p) }, create: { chave: "precos", valor: JSON.stringify(p) } });
}

/** Preço de um modelo: id exato, ou sem o prefixo do OpenRouter ("anthropic/…"), com . ou -. */
export function precoDoModelo(p: Precos, modelo: string): PrecoIa | null {
  const base = modelo.toLowerCase().split("/").pop()!;
  for (const k of [modelo, modelo.toLowerCase(), base, base.replace(/\./g, "-")]) if (p.ia[k]) return p.ia[k];
  // Versão com data ou sufixo ("gpt-5-mini-2026-08-07"): pega o prefixo mais longo que bate.
  const achado = Object.keys(p.ia).filter((k) => base.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  return achado ? p.ia[achado] : null;
}

export type Uso = { tipo: string; negocioId?: string | null };

type Entrada = {
  tipo: string;
  grupo: "ia" | "transcricao" | "voz" | "externo";
  provedor: string;
  modelo?: string | null;
  tokensEntrada?: number;
  tokensSaida?: number;
  segundos?: number | null;
  caracteres?: number | null;
  /** Custo que o provedor já devolveu (OpenRouter) ou que o agente externo reportou. */
  custoUsd?: number | null;
  estimado?: boolean;
  negocioId?: string | null;
  chaveId?: string | null;
  agenteNome?: string | null;
  descricao?: string | null;
};

/** Grava o gasto. Nunca derruba quem chamou: erro aqui só vai para o log. */
export async function registrarGasto(e: Entrada) {
  try {
    const p = await lerPrecos();
    let usd = e.custoUsd ?? null;
    let semPreco = false;
    if (usd === null) {
      if (e.grupo === "ia" || e.grupo === "externo") {
        if (e.provedor === "compativel" || e.provedor === "local") usd = 0;
        else {
          const pr = e.modelo ? precoDoModelo(p, e.modelo) : null;
          if (pr) usd = ((e.tokensEntrada ?? 0) * pr.entrada + (e.tokensSaida ?? 0) * pr.saida) / 1_000_000;
          else semPreco = true;
        }
      } else if (e.grupo === "transcricao") {
        const h = p.transcricao[e.provedor];
        if (h === undefined) semPreco = true;
        else usd = ((e.segundos ?? 0) / 3600) * h;
      } else if (e.grupo === "voz") {
        const k = p.voz[`${e.provedor}:${e.modelo ?? ""}`] ?? p.voz[e.provedor];
        if (k === undefined) semPreco = true;
        else usd = ((e.caracteres ?? 0) / 1000) * k;
      }
    }
    await db.gasto.create({
      data: {
        tipo: e.tipo,
        grupo: e.grupo,
        provedor: e.provedor,
        modelo: e.modelo ?? null,
        tokensEntrada: Math.max(0, Math.round(e.tokensEntrada ?? 0)),
        tokensSaida: Math.max(0, Math.round(e.tokensSaida ?? 0)),
        segundos: e.segundos ?? null,
        caracteres: e.caracteres ?? null,
        custoMicro: Math.round((usd ?? 0) * 1_000_000),
        estimado: !!e.estimado,
        semPreco,
        negocioId: e.negocioId ?? null,
        chaveId: e.chaveId ?? null,
        agenteNome: e.agenteNome ?? null,
        descricao: e.descricao?.slice(0, 300) ?? null,
      },
    });
  } catch (erro) {
    console.error("[custos]", erro instanceof Error ? erro.message : erro);
  }
}

/** Quanto já foi gasto hoje (US$), sem contar o que agentes externos reportaram. */
export async function gastoDeHojeUsd() {
  const r = await db.gasto.aggregate({ where: { criadoEm: { gte: inicioDoDia() }, grupo: { not: "externo" } }, _sum: { custoMicro: true } });
  return (r._sum.custoMicro ?? 0) / 1_000_000;
}

export class TetoAtingido extends Error {}

/** Trava "Teto de gasto por dia": sem folga, IA, transcrição e voz param até amanhã. */
export async function conferirTeto() {
  const { lerTravas } = await import("@/lib/travas");
  const t = await lerTravas();
  if (!t.teto.ligado) return;
  const p = await lerPrecos();
  const gastoReais = (await gastoDeHojeUsd()) * p.dolar;
  const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (gastoReais >= t.teto.reaisDia) throw new TetoAtingido(`Teto de gasto do dia atingido (${brl(gastoReais)} de ${brl(t.teto.reaisDia)}). Mude em Travas.`);
}

/** Duração de um áudio: WAV pelo cabeçalho; o resto pelo tamanho (nota de voz ≈ 16 kbit/s). */
export function duracaoAudio(dados: Buffer, mime?: string | null): { segundos: number; estimado: boolean } {
  if (dados.subarray(0, 4).toString() === "RIFF" && dados.subarray(8, 12).toString() === "WAVE") {
    const taxa = dados.readUInt32LE(28);
    if (taxa > 0) return { segundos: Math.max(0, dados.length - 44) / taxa, estimado: false };
  }
  const kbps = /mpeg|mp3/.test(mime ?? "") ? 64 : /mp4|m4a|aac/.test(mime ?? "") ? 48 : 16;
  return { segundos: (dados.length * 8) / (kbps * 1000), estimado: true };
}

// ------------------------------------------------------------------ resumo (página Custos e API)

export type Periodo = "hoje" | "7d" | "30d" | "mes";
export function desdeDo(p: Periodo): Date {
  const hoje = inicioDoDia();
  if (p === "hoje") return hoje;
  if (p === "7d") return new Date(hoje.getTime() - 6 * 86_400_000);
  if (p === "30d") return new Date(hoje.getTime() - 29 * 86_400_000);
  const d = new Date(hoje);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 3));
}

export const NOME_TIPO: Record<string, string> = {
  resposta: "IA respondendo leads",
  sugestao: "Sugestões (✨)",
  ia_escreve: "Pedir para a IA",
  teste: "Testes de conexão",
  transcricao: "Transcrição de áudio",
  voz: "Voz (áudios enviados)",
  clone: "Clonar voz",
  externo: "Agentes externos",
};

export async function resumoCustos(periodo: Periodo) {
  const desde = desdeDo(periodo);
  const onde = { criadoEm: { gte: desde } };
  const [total, porTipo, porModelo, linhas, porNegocio, porChave, chaves, semPreco, respostas, fechados, precos] = await Promise.all([
    db.gasto.aggregate({ where: onde, _sum: { custoMicro: true, tokensEntrada: true, tokensSaida: true, segundos: true, caracteres: true }, _count: { _all: true } }),
    db.gasto.groupBy({ by: ["tipo"], where: onde, _sum: { custoMicro: true, tokensEntrada: true, tokensSaida: true }, _count: { _all: true } }),
    db.gasto.groupBy({ by: ["grupo", "provedor", "modelo"], where: onde, _sum: { custoMicro: true, tokensEntrada: true, tokensSaida: true, segundos: true, caracteres: true }, _count: { _all: true } }),
    db.gasto.findMany({ where: onde, select: { criadoEm: true, custoMicro: true, grupo: true }, take: 50_000 }),
    db.gasto.groupBy({ by: ["negocioId"], where: { ...onde, negocioId: { not: null } }, _sum: { custoMicro: true, tokensEntrada: true, tokensSaida: true }, _count: { _all: true }, orderBy: { _sum: { custoMicro: "desc" } }, take: 10 }),
    db.gasto.groupBy({ by: ["chaveId"], where: { ...onde, chaveId: { not: null } }, _sum: { custoMicro: true, tokensEntrada: true, tokensSaida: true }, _count: { _all: true } }),
    db.chaveApi.findMany({ orderBy: { criadoEm: "asc" }, select: { id: true, nome: true, prefixo: true, chamadas: true, ultimoUsoEm: true, ativa: true } }),
    db.gasto.count({ where: { ...onde, semPreco: true } }),
    db.evento.count({ where: { tipo: "RESPOSTA_RECEBIDA", automatica: false, criadoEm: { gte: desde } } }),
    db.negocio.count({ where: { etapa: "FECHADO", etapaEm: { gte: desde } } }),
    lerPrecos(),
  ]);
  const nomes = new Map((await db.negocio.findMany({ where: { id: { in: porNegocio.map((n) => n.negocioId!) } }, select: { id: true, nome: true } })).map((n) => [n.id, n.nome]));
  const usd = (m: number | null | undefined) => (m ?? 0) / 1_000_000;

  // Por dia (fuso do negócio)
  const fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo";
  const chaveDia = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(d);
  const dias = new Map<string, { ia: number; audio: number; externo: number }>();
  for (let t = desde.getTime(); t <= Date.now(); t += 86_400_000) dias.set(chaveDia(new Date(t)), { ia: 0, audio: 0, externo: 0 });
  dias.set(chaveDia(new Date()), dias.get(chaveDia(new Date())) ?? { ia: 0, audio: 0, externo: 0 });
  for (const l of linhas) {
    const d = dias.get(chaveDia(l.criadoEm)) ?? { ia: 0, audio: 0, externo: 0 };
    if (l.grupo === "externo") d.externo += usd(l.custoMicro);
    else if (l.grupo === "ia") d.ia += usd(l.custoMicro);
    else d.audio += usd(l.custoMicro);
    dias.set(chaveDia(l.criadoEm), d);
  }

  const totalUsd = usd(total._sum.custoMicro);
  return {
    periodo,
    desde,
    dolar: precos.dolar,
    total: {
      usd: totalUsd,
      reais: totalUsd * precos.dolar,
      chamadas: total._count._all,
      tokensEntrada: total._sum.tokensEntrada ?? 0,
      tokensSaida: total._sum.tokensSaida ?? 0,
      minutosAudio: (total._sum.segundos ?? 0) / 60,
      caracteresVoz: total._sum.caracteres ?? 0,
    },
    porResposta: respostas ? (totalUsd * precos.dolar) / respostas : null,
    porFechado: fechados ? (totalUsd * precos.dolar) / fechados : null,
    respostas,
    fechados,
    semPreco,
    porTipo: porTipo
      .map((x) => ({ tipo: x.tipo, nome: NOME_TIPO[x.tipo] ?? x.tipo, usd: usd(x._sum.custoMicro), chamadas: x._count._all, tokens: (x._sum.tokensEntrada ?? 0) + (x._sum.tokensSaida ?? 0) }))
      .sort((a, b) => b.usd - a.usd),
    porModelo: porModelo
      .map((x) => ({ grupo: x.grupo, provedor: x.provedor, modelo: x.modelo, usd: usd(x._sum.custoMicro), chamadas: x._count._all, tokensEntrada: x._sum.tokensEntrada ?? 0, tokensSaida: x._sum.tokensSaida ?? 0, segundos: x._sum.segundos ?? 0, caracteres: x._sum.caracteres ?? 0 }))
      .sort((a, b) => b.usd - a.usd || b.chamadas - a.chamadas),
    porNegocio: porNegocio.map((x) => ({ id: x.negocioId!, nome: nomes.get(x.negocioId!) ?? "(apagado)", usd: usd(x._sum.custoMicro), chamadas: x._count._all, tokens: (x._sum.tokensEntrada ?? 0) + (x._sum.tokensSaida ?? 0) })),
    agentes: chaves.map((c) => {
      const g = porChave.find((x) => x.chaveId === c.id);
      return { id: c.id, nome: c.nome, prefixo: c.prefixo, ativa: c.ativa, chamadasApi: c.chamadas, ultimoUsoEm: c.ultimoUsoEm, reportes: g?._count._all ?? 0, usd: usd(g?._sum.custoMicro), tokens: (g?._sum.tokensEntrada ?? 0) + (g?._sum.tokensSaida ?? 0) };
    }),
    dias: [...dias.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, v]) => ({ dia, ...v, total: v.ia + v.audio + v.externo })),
  };
}
