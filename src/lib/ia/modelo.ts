import "server-only";

import { ativo, integracao, type Valores } from "@/lib/config";
import { conferirTeto, registrarGasto, TetoAtingido, type Uso } from "@/lib/custos";

/**
 * Uma porta só para qualquer IA conectada em Conexões → IA (veio da Central):
 *   chamarIa({ sistema, mensagens }) → { texto, tokensEntrada, tokensSaida }
 *
 * Anthropic e Gemini têm formato próprio; OpenAI, xAI, DeepSeek, OpenRouter e
 * qualquer endpoint compatível usam /chat/completions. A chave nunca aparece
 * em mensagem de erro.
 */

export type MensagemIa = { papel: "usuario" | "assistente"; texto: string };
export type RespostaIa = { texto: string; tokensEntrada: number; tokensSaida: number; cortada: boolean; provedor: string; modelo: string; custoUsd?: number | null };

const NOME: Record<string, string> = { anthropic: "Claude", openai: "OpenAI", google: "Gemini", xai: "Grok", deepseek: "DeepSeek", openrouter: "OpenRouter", compativel: "IA compatível" };

const BASE: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  xai: "https://api.x.ai/v1",
  deepseek: "https://api.deepseek.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

export class ErroIa extends Error {}

const PADRAO_CHAVE = /(sk-ant-[\w-]+|sk-[\w-]{4,}|xai-[\w-]{4,}|gsk_[\w-]{4,}|AIza[\w-]{10,}|Bearer\s+\S+)/g;
const mascarar = (t: string, chave: string) => (chave ? t.split(chave).join("[chave]") : t).replace(PADRAO_CHAVE, "[chave]");

function erroHttp(p: string, status: number, corpo: string, chave: string): ErroIa {
  const c = corpo.toLowerCase();
  const n = NOME[p] ?? p;
  if (status === 402 || /credit balance|insufficient_quota|insufficient balance|exceeded your current quota|billing/.test(c)) return new ErroIa(`${n}: a conta está sem crédito.`);
  if (status === 401 || status === 403 || /invalid api key|incorrect api key|invalid x-api-key|api key not valid|authentication_error/.test(c)) return new ErroIa(`${n}: a chave não foi aceita.`);
  if (status === 404 || /model_not_found|not_found_error|model .*(not found|does not exist)|invalid model|unknown model/.test(c)) return new ErroIa(`${n}: esse modelo não existe ou a conta não tem acesso.`);
  if (status === 429) return new ErroIa(`${n}: limite de uso atingido. Tente daqui a pouco.`);
  if (status >= 500) return new ErroIa(`${n}: fora do ar agora.`);
  return new ErroIa(`${n} respondeu ${status}: ${mascarar(corpo, chave).slice(0, 240)}`);
}

async function buscar(p: string, url: string, init: RequestInit, timeoutMs: number) {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (e) {
    const nome = e instanceof Error ? e.name : "";
    throw new ErroIa(nome === "TimeoutError" || nome === "AbortError" ? `${NOME[p] ?? p}: demorou demais para responder.` : `${NOME[p] ?? p}: sem conexão.`);
  }
}

type Pedido = { provedor: string; valores: Valores; sistema: string; mensagens: MensagemIa[]; maxTokens?: number; timeoutMs?: number };

export async function chamarCom(p: Pedido): Promise<RespostaIa> {
  const chave = String(p.valores.chave ?? "");
  const modelo = String(p.valores.modelo ?? "").trim();
  if (!modelo) throw new ErroIa("Escolha um modelo em Conexões → IA.");
  if (!chave && p.provedor !== "compativel") throw new ErroIa("Falta a chave de API em Conexões → IA.");
  const max = p.maxTokens ?? 1200;
  const t = p.timeoutMs ?? 60_000;
  const base = { provedor: p.provedor, modelo };

  if (p.provedor === "anthropic") {
    const r = await buscar(p.provedor, "https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({ model: modelo, max_tokens: max, system: p.sistema, messages: p.mensagens.map((m) => ({ role: m.papel === "usuario" ? "user" : "assistant", content: m.texto })) }),
    }, t);
    if (!r.ok) throw erroHttp(p.provedor, r.status, await r.text(), chave);
    const d = (await r.json()) as { content?: { type: string; text?: string }[]; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } };
    if (d.stop_reason === "refusal") throw new ErroIa("Claude se recusou a responder.");
    return { ...base, texto: (d.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), tokensEntrada: d.usage?.input_tokens ?? 0, tokensSaida: d.usage?.output_tokens ?? 0, cortada: d.stop_reason === "max_tokens" };
  }

  if (p.provedor === "google") {
    const r = await buscar(p.provedor, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": chave },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: p.sistema }] }, contents: p.mensagens.map((m) => ({ role: m.papel === "usuario" ? "user" : "model", parts: [{ text: m.texto }] })), generationConfig: { maxOutputTokens: max } }),
    }, t);
    if (!r.ok) throw erroHttp(p.provedor, r.status, await r.text(), chave);
    const d = (await r.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } };
    const c = d.candidates?.[0];
    if (c?.finishReason === "SAFETY") throw new ErroIa("Gemini se recusou a responder.");
    const u = d.usageMetadata ?? {};
    return { ...base, texto: (c?.content?.parts ?? []).filter((x) => !x.thought && x.text).map((x) => x.text).join("").trim(), tokensEntrada: u.promptTokenCount ?? 0, tokensSaida: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0), cortada: c?.finishReason === "MAX_TOKENS" };
  }

  const url = p.provedor === "compativel" ? String(p.valores.url ?? "").replace(/\/+$/, "") : BASE[p.provedor];
  if (!url) throw new ErroIa(`IA desconhecida: ${p.provedor}`);
  const r = await buscar(p.provedor, `${url}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(chave ? { authorization: `Bearer ${chave}` } : {}),
      ...(p.provedor === "openrouter" ? { "HTTP-Referer": "https://github.com/matheusmongarde/garimpo", "X-Title": "Garimpo" } : {}),
    },
    body: JSON.stringify({
      model: modelo,
      messages: [{ role: "system", content: p.sistema }, ...p.mensagens.map((m) => ({ role: m.papel === "usuario" ? "user" : "assistant", content: m.texto }))],
      ...(p.provedor === "openai" ? { max_completion_tokens: max } : { max_tokens: p.provedor === "deepseek" ? Math.min(max, 8192) : max }),
      // OpenRouter devolve o custo exato da chamada.
      ...(p.provedor === "openrouter" ? { usage: { include: true } } : {}),
    }),
  }, t);
  if (!r.ok) throw erroHttp(p.provedor, r.status, await r.text(), chave);
  const d = (await r.json()) as { choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number } };
  const e = d.choices?.[0];
  if (e?.message?.refusal) throw new ErroIa("A IA se recusou a responder.");
  return { ...base, texto: (e?.message?.content ?? "").trim(), tokensEntrada: d.usage?.prompt_tokens ?? 0, tokensSaida: d.usage?.completion_tokens ?? 0, cortada: e?.finish_reason === "length", custoUsd: typeof d.usage?.cost === "number" ? d.usage.cost : null };
}

/** Chama a IA ligada em Conexões, confere o teto do dia e grava o gasto. Sem IA ligada: ErroIa. */
export async function chamarIa(p: Omit<Pedido, "provedor" | "valores"> & { uso?: Uso }): Promise<RespostaIa> {
  const a = await ativo("ia");
  if (!a) throw new ErroIa("Nenhuma IA ligada. Conecte uma em Conexões → IA.");
  try {
    await conferirTeto();
  } catch (e) {
    if (e instanceof TetoAtingido) throw new ErroIa(e.message);
    throw e;
  }
  const r = await chamarCom({ ...p, provedor: a.id, valores: a.valores });
  await registrarGasto({ tipo: p.uso?.tipo ?? "resposta", grupo: "ia", provedor: a.id, modelo: r.modelo, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUsd: r.custoUsd ?? null, negocioId: p.uso?.negocioId });
  return r;
}

export async function iaLigada() {
  return (await ativo("ia"))?.id ?? null;
}

/** Teste de Conexões: uma chamada mínima + quantos modelos a chave enxerga. */
export async function testarIa(p: string): Promise<{ ok: boolean; mensagem: string }> {
  const v = await integracao("ia", p);
  if (!v) return { ok: false, mensagem: "Salve a chave antes de testar." };
  try {
    const r = await chamarCom({ provedor: p, valores: v, sistema: "Responda só com a palavra OK.", mensagens: [{ papel: "usuario", texto: "Teste de conexão. Responda OK." }], maxTokens: 64, timeoutMs: 30_000 });
    await registrarGasto({ tipo: "teste", grupo: "ia", provedor: p, modelo: r.modelo, tokensEntrada: r.tokensEntrada, tokensSaida: r.tokensSaida, custoUsd: r.custoUsd ?? null });
    const extra = await contarModelos(p, v).catch(() => null);
    return { ok: true, mensagem: `${NOME[p] ?? p} respondeu com ${r.modelo}${extra ? ` · a chave enxerga ${extra}` : ""}.` };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

async function contarModelos(p: string, v: Valores): Promise<string | null> {
  const chave = String(v.chave ?? "");
  const [url, headers] =
    p === "anthropic" ? ["https://api.anthropic.com/v1/models?limit=100", { "x-api-key": chave, "anthropic-version": "2023-06-01" }]
    : p === "google" ? ["https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { "x-goog-api-key": chave }]
    : p === "compativel" ? [`${String(v.url ?? "").replace(/\/+$/, "")}/models`, chave ? { authorization: `Bearer ${chave}` } : {}]
    : [`${BASE[p]}/models`, { authorization: `Bearer ${chave}` }];
  const r = await fetch(url as string, { headers: headers as Record<string, string>, signal: AbortSignal.timeout(10_000), cache: "no-store" });
  if (!r.ok) return null;
  const d = (await r.json()) as { data?: { id: string }[]; models?: { name: string }[] };
  const ids = (d.data?.map((x) => x.id) ?? d.models?.map((x) => x.name.replace(/^models\//, "")) ?? []).filter(Boolean);
  if (!ids.length) return null;
  return `${ids.length} modelos (ex.: ${ids.slice(0, 3).join(", ")})`;
}
