import "server-only";

import { ativo, integracao, salvarIntegracao, type Valores } from "@/lib/config";
import { conferirTeto, duracaoAudio, registrarGasto, TetoAtingido, type Uso } from "@/lib/custos";
import { mimeBase } from "@/lib/midia";

/**
 * Áudio ⇄ texto.
 *   transcrever(áudio) → texto   (Conexões → Transcrição: Groq, ElevenLabs Scribe, OpenAI, Deepgram, Whisper próprio)
 *   falar(texto) → áudio ogg/opus (Conexões → Voz: grátis no computador, ElevenLabs, OpenAI), pronto para nota de voz
 *   clonarVoz(amostras) → id da voz nova na ElevenLabs (a sua voz)
 * Cada chamada vira um Gasto (Custos) e respeita o teto do dia (Travas).
 */

export class ErroVoz extends Error {}

const t = (s: unknown) => String(s ?? "").trim();

async function pedir(nome: string, url: string, init: RequestInit, timeoutMs = 60_000) {
  let r: Response;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
  } catch (e) {
    throw new ErroVoz(`${nome}: ${e instanceof Error && e.name === "TimeoutError" ? "demorou demais" : "sem conexão"}.`);
  }
  if (!r.ok) {
    const corpo = (await r.text().catch(() => "")).replace(/(sk[-_][\w-]{6,}|gsk_[\w-]+)/g, "[chave]").slice(0, 220);
    if (r.status === 401 || r.status === 403) throw new ErroVoz(`${nome}: a chave não foi aceita.`);
    if (r.status === 402 || /quota|credit/i.test(corpo)) throw new ErroVoz(`${nome}: a conta está sem crédito.`);
    throw new ErroVoz(`${nome} respondeu ${r.status}: ${corpo}`);
  }
  return r;
}

// ------------------------------------------------------------------ transcrição

const OPENAI_LIKE: Record<string, { nome: string; base: string; modelo: string }> = {
  groq: { nome: "Groq", base: "https://api.groq.com/openai/v1", modelo: "whisper-large-v3-turbo" },
  openai: { nome: "OpenAI", base: "https://api.openai.com/v1", modelo: "gpt-transcribe" },
};

type Transcrito = { texto: string; segundos?: number };

export async function transcreverCom(p: string, v: Valores, audio: Buffer, mime?: string | null): Promise<Transcrito> {
  const tipo = mimeBase(mime);
  const arquivo = new Blob([new Uint8Array(audio)], { type: tipo });
  const nomeArq = `audio.${tipo.includes("mpeg") ? "mp3" : tipo.includes("mp4") ? "m4a" : tipo.includes("wav") ? "wav" : "ogg"}`;

  if (p === "elevenlabs") {
    const f = new FormData();
    f.append("file", arquivo, nomeArq);
    f.append("model_id", t(v.modelo) || "scribe_v2");
    f.append("language_code", "por");
    f.append("tag_audio_events", "false");
    const r = await pedir("ElevenLabs", "https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": t(v.chave) }, body: f });
    const d = (await r.json()) as { text?: string; words?: { end?: number }[] };
    return { texto: t(d.text), segundos: d.words?.at(-1)?.end };
  }

  if (p === "deepgram") {
    const q = new URLSearchParams({ model: t(v.modelo) || "nova-3", language: "pt-BR", smart_format: "true", punctuate: "true" });
    const r = await pedir("Deepgram", `https://api.deepgram.com/v1/listen?${q}`, { method: "POST", headers: { authorization: `Token ${t(v.chave)}`, "content-type": tipo }, body: new Uint8Array(audio) });
    const d = (await r.json()) as { metadata?: { duration?: number }; results?: { channels?: { alternatives?: { transcript?: string }[] }[] } };
    return { texto: t(d.results?.channels?.[0]?.alternatives?.[0]?.transcript), segundos: d.metadata?.duration };
  }

  const cfg = p === "compativel" ? { nome: "Whisper", base: t(v.url).replace(/\/+$/, ""), modelo: "whisper-1" } : OPENAI_LIKE[p];
  if (!cfg?.base) throw new ErroVoz(`Transcrição desconhecida: ${p}`);
  const f = new FormData();
  f.append("file", arquivo, nomeArq);
  f.append("model", t(v.modelo) || cfg.modelo);
  f.append("language", "pt");
  f.append("response_format", "json");
  const chave = t(v.chave);
  const r = await pedir(cfg.nome, `${cfg.base}/audio/transcriptions`, { method: "POST", headers: chave ? { authorization: `Bearer ${chave}` } : {}, body: f });
  const d = (await r.json()) as { text?: string; duration?: number; usage?: { seconds?: number } };
  return { texto: t(d.text), segundos: d.usage?.seconds ?? d.duration };
}

/** Transcreve com o provedor ligado. null = nada ligado (o áudio fica como "[áudio]"). */
export async function transcrever(audio: Buffer, mime?: string | null, uso: Uso = { tipo: "transcricao" }): Promise<string | null> {
  const a = await ativo("transcricao");
  if (!a) return null;
  try {
    await conferirTeto();
  } catch (e) {
    if (e instanceof TetoAtingido) throw new ErroVoz(e.message);
    throw e;
  }
  const r = await transcreverCom(a.id, a.valores, audio, mime);
  const medido = r.segundos && r.segundos > 0 ? { segundos: r.segundos, estimado: false } : duracaoAudio(audio, mime);
  await registrarGasto({ tipo: uso.tipo, grupo: "transcricao", provedor: a.id, modelo: t(a.valores.modelo) || null, segundos: medido.segundos, estimado: medido.estimado, negocioId: uso.negocioId });
  return r.texto;
}

// ------------------------------------------------------------------ voz

export type Fala = { audio: Buffer; mime: string };

export async function falarCom(p: string, v: Valores, texto: string): Promise<Fala> {
  const limpo = texto.replace(/[*_~]/g, "").trim();
  if (!limpo) throw new ErroVoz("Nada para falar.");
  if (p === "local") {
    const base = t(v.url || "http://127.0.0.1:4330").replace(/\/+$/, "");
    let r: Response;
    try {
      r = await fetch(`${base}/falar`, { method: "POST", headers: { "content-type": "application/json", "x-voz-token": t(v.token) }, body: JSON.stringify({ texto: limpo, voz: t(v.voz) || "dii", velocidade: Number(v.velocidade) || 1 }), signal: AbortSignal.timeout(120_000) });
    } catch {
      throw new ErroVoz(`A voz grátis não respondeu em ${base}. Rode "npm run tudo" (ou "npm start" dentro de servicos/voz).`);
    }
    if (r.status === 401) throw new ErroVoz("A voz grátis recusou o token. Confira o VOZ_TOKEN.");
    if (!r.ok) throw new ErroVoz(`A voz grátis respondeu ${r.status}.`);
    const d = (await r.json()) as { base64: string; mime: string };
    return { audio: Buffer.from(d.base64, "base64"), mime: d.mime };
  }
  if (p === "elevenlabs") {
    const voz = t(v.voz);
    if (!voz) throw new ErroVoz("Escolha o ID da voz em Conexões → Voz.");
    const r = await pedir("ElevenLabs", `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voz)}?output_format=opus_48000_64`, {
      method: "POST",
      headers: { "xi-api-key": t(v.chave), "content-type": "application/json", accept: "audio/ogg" },
      body: JSON.stringify({ text: limpo, model_id: t(v.modelo) || "eleven_v3", language_code: "pt" }),
    }, 90_000);
    return { audio: Buffer.from(await r.arrayBuffer()), mime: "audio/ogg; codecs=opus" };
  }
  if (p === "openai") {
    const r = await pedir("OpenAI", "https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { authorization: `Bearer ${t(v.chave)}`, "content-type": "application/json" },
      body: JSON.stringify({ model: t(v.modelo) || "gpt-4o-mini-tts", voice: t(v.voz) || "coral", input: limpo, response_format: "opus", ...(t(v.jeito) ? { instructions: t(v.jeito) } : {}) }),
    }, 90_000);
    return { audio: Buffer.from(await r.arrayBuffer()), mime: "audio/ogg; codecs=opus" };
  }
  throw new ErroVoz(`Voz desconhecida: ${p}`);
}

export async function falar(texto: string, uso: Uso = { tipo: "voz" }): Promise<Fala> {
  const a = await ativo("voz");
  if (!a) throw new ErroVoz("Nenhuma voz ligada. Conecte uma em Conexões → Voz (a grátis não pede chave).");
  if (a.id !== "local") {
    try {
      await conferirTeto();
    } catch (e) {
      if (e instanceof TetoAtingido) throw new ErroVoz(e.message);
      throw e;
    }
  }
  const f = await falarCom(a.id, a.valores, texto);
  const modelo = a.id === "elevenlabs" ? t(a.valores.modelo) || "eleven_v3" : a.id === "openai" ? t(a.valores.modelo) || "gpt-4o-mini-tts" : t(a.valores.voz) || "dii";
  await registrarGasto({ tipo: uso.tipo, grupo: "voz", provedor: a.id, modelo, caracteres: texto.length, negocioId: uso.negocioId, ...(a.id === "local" ? { custoUsd: 0 } : {}) });
  return f;
}

// ------------------------------------------------------------------ clonar a voz

/**
 * Clona a voz na ElevenLabs (Instant Voice Cloning: precisa de plano pago lá).
 * Amostras: 1 a 3 gravações, de preferência 1 a 2 minutos no total, sem barulho.
 * Depois de clonar, a voz nova vira a voz da conexão ElevenLabs e é ligada.
 */
export async function clonarVoz(nome: string, amostras: { dados: Buffer; mime: string }[]): Promise<{ id: string }> {
  const v = (await integracao("voz", "elevenlabs")) ?? (await integracao("transcricao", "elevenlabs"));
  if (!v?.chave) throw new ErroVoz("Conecte a ElevenLabs em Conexões → Voz antes de clonar (é lá que a sua voz fica guardada).");
  const f = new FormData();
  f.append("name", nome.slice(0, 60) || "Minha voz");
  f.append("remove_background_noise", "true");
  f.append("description", "Clonada pelo Garimpo");
  amostras.forEach((a, i) => {
    const tipo = mimeBase(a.mime);
    f.append("files", new Blob([new Uint8Array(a.dados)], { type: tipo }), `amostra-${i + 1}.${tipo.includes("ogg") ? "ogg" : tipo.includes("webm") ? "webm" : tipo.includes("mp4") ? "m4a" : tipo.includes("wav") ? "wav" : "mp3"}`);
  });
  const r = await pedir("ElevenLabs", "https://api.elevenlabs.io/v1/voices/add", { method: "POST", headers: { "xi-api-key": t(v.chave) }, body: f }, 120_000).catch((e) => {
    if (e instanceof ErroVoz && /40[23]|plan|subscription|can_not_use_instant_voice_cloning/i.test(e.message)) throw new ErroVoz("A ElevenLabs só clona voz em plano pago (Starter ou acima). Assine lá e tente de novo.");
    throw e;
  });
  const d = (await r.json()) as { voice_id?: string };
  if (!d.voice_id) throw new ErroVoz("A ElevenLabs não devolveu o id da voz.");
  const atual = (await integracao("voz", "elevenlabs")) ?? {};
  await salvarIntegracao("voz", "elevenlabs", { ...atual, chave: t(v.chave), modelo: t(atual.modelo) || "eleven_v3", voz: d.voice_id });
  const { definirAtivo } = await import("@/lib/config");
  await definirAtivo("voz", "elevenlabs");
  await registrarGasto({ tipo: "clone", grupo: "voz", provedor: "elevenlabs", modelo: "clone", custoUsd: 0, descricao: `Voz "${nome}" clonada` });
  return { id: d.voice_id };
}

export const vozLigada = async () => (await ativo("voz"))?.id ?? null;
export const transcricaoLigada = async () => (await ativo("transcricao"))?.id ?? null;

// ------------------------------------------------------------------ testes de Conexões

/** Gera uma fala curta e transcreve de volta quando dá: prova as duas pontas. */
export async function testarVoz(g: "transcricao" | "voz", p: string): Promise<{ ok: boolean; mensagem: string }> {
  const v = await integracao(g, p);
  if (!v) return { ok: false, mensagem: "Salve a chave antes de testar." };
  try {
    if (g === "voz") {
      const f = await falarCom(p, v, "Oi! Aqui é o teste de voz do Garimpo.");
      let vozes = "";
      if (p === "elevenlabs") {
        const r = await fetch("https://api.elevenlabs.io/v2/voices?page_size=8", { headers: { "xi-api-key": t(v.chave) }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
        const d = r?.ok ? ((await r.json()) as { voices?: { voice_id: string; name: string }[] }) : null;
        if (d?.voices?.length) vozes = ` Vozes da conta: ${d.voices.map((x) => `${x.name} (${x.voice_id})`).join(", ")}.`;
      }
      return { ok: f.audio.length > 1000, mensagem: `Voz gerada (${Math.round(f.audio.length / 1024)} KB).${vozes}` };
    }
    // Transcrição: usa a voz ligada para criar um áudio de verdade, se houver.
    const voz = await ativo("voz");
    if (voz) {
      const f = await falarCom(voz.id, voz.valores, "Oi, tudo bem? Quero saber o preço do site.");
      const { texto } = await transcreverCom(p, v, f.audio, f.mime);
      return { ok: !!texto, mensagem: texto ? `Transcreveu: "${texto}"` : "A chave foi aceita, mas voltou vazio." };
    }
    // Sem voz: manda 1 s de silêncio (WAV) só para conferir a chave.
    const { texto } = await transcreverCom(p, v, silencioWav(), "audio/wav");
    return { ok: true, mensagem: `Chave aceita${texto ? ` ("${texto}")` : ""}. Ligue uma Voz para testar com fala de verdade.` };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

function silencioWav(seg = 1, taxa = 16_000) {
  const dados = taxa * seg * 2;
  const b = Buffer.alloc(44 + dados);
  b.write("RIFF", 0); b.writeUInt32LE(36 + dados, 4); b.write("WAVE", 8); b.write("fmt ", 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(taxa, 24);
  b.writeUInt32LE(taxa * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(dados, 40);
  return b;
}
