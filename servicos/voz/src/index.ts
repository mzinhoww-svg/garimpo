/**
 * Voz grátis do Garimpo — serviço local (127.0.0.1:4330 por padrão).
 *
 * Fala em português no próprio computador, sem chave de API e sem gastar
 * token: vozes Piper (pt-BR, licença aberta) rodando com o sherpa-onnx.
 * A saída já sai em Ogg/Opus, o formato da nota de voz do WhatsApp.
 *
 * Cada voz é baixada na primeira vez que é usada (~37 MB) e fica em .vozes/.
 * O Garimpo fala com ele por HTTP com o cabeçalho x-voz-token (= VOZ_TOKEN).
 */
import http from "node:http";
import path from "node:path";
import fs from "node:fs/promises";
import { createWriteStream, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import OpusScript from "opusscript";
import sherpa from "sherpa-onnx-node";

import { montarOgg } from "./ogg.ts";

try { process.loadEnvFile(); } catch { /* sem .env */ }

const HOST = process.env.VOZ_HOST || "127.0.0.1";
const PORT = Number(process.env.VOZ_PORT) || 4330;
const TOKEN = process.env.VOZ_TOKEN || "";
const PASTA = path.resolve(process.cwd(), ".vozes");
const BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models";

/** Vozes pt-BR (Piper). Tom medido no teste: Dii é feminina; as outras, masculinas do mais agudo ao mais grave. */
const VOZES: Record<string, { nome: string; descricao: string; pasta: string }> = {
  dii: { nome: "Dii", descricao: "Feminina, clara", pasta: "vits-piper-pt_BR-dii-high-int8" },
  faber: { nome: "Faber", descricao: "Masculina, mais aguda", pasta: "vits-piper-pt_BR-faber-medium-int8" },
  jeff: { nome: "Jeff", descricao: "Masculina, média", pasta: "vits-piper-pt_BR-jeff-medium-int8" },
  cadu: { nome: "Cadu", descricao: "Masculina, grave", pasta: "vits-piper-pt_BR-cadu-medium-int8" },
  miro: { nome: "Miro", descricao: "Masculina, bem grave", pasta: "vits-piper-pt_BR-miro-high-int8" },
};

type Tts = InstanceType<typeof sherpa.OfflineTts>;
const carregadas = new Map<string, Tts>();
const baixando = new Map<string, Promise<void>>();

const baixada = (id: string) => existsSync(path.join(PASTA, VOZES[id].pasta, "tokens.txt"));

async function baixar(id: string) {
  if (baixada(id)) return;
  const em = baixando.get(id);
  if (em) return em;
  const p = (async () => {
    await fs.mkdir(PASTA, { recursive: true });
    const arq = path.join(PASTA, `${VOZES[id].pasta}.tar.bz2`);
    console.log(`[voz] baixando a voz ${VOZES[id].nome} (~37 MB, só na primeira vez)…`);
    const r = await fetch(`${BASE}/${VOZES[id].pasta}.tar.bz2`);
    if (!r.ok || !r.body) throw new Error(`não deu para baixar a voz (${r.status})`);
    await pipeline(Readable.fromWeb(r.body as never), createWriteStream(arq));
    // tar existe no Mac, no Linux e no Windows 10+.
    await new Promise<void>((ok, erro) => {
      const t = spawn("tar", ["-xjf", arq, "-C", PASTA], { stdio: "inherit" });
      t.on("exit", (c) => (c === 0 ? ok() : erro(new Error(`tar saiu com ${c}`))));
      t.on("error", erro);
    });
    await fs.rm(arq, { force: true });
    console.log(`[voz] ${VOZES[id].nome} pronta`);
  })().finally(() => baixando.delete(id));
  baixando.set(id, p);
  return p;
}

async function motor(id: string): Promise<Tts> {
  const ja = carregadas.get(id);
  if (ja) return ja;
  await baixar(id);
  const d = path.join(PASTA, VOZES[id].pasta);
  const onnx = (await fs.readdir(d)).find((f) => f.endsWith(".onnx"))!;
  const t = new sherpa.OfflineTts({
    model: { vits: { model: path.join(d, onnx), tokens: path.join(d, "tokens.txt"), dataDir: path.join(d, "espeak-ng-data") }, numThreads: 2, provider: "cpu" },
    maxNumSentences: 2,
  });
  carregadas.set(id, t);
  return t;
}

/** Texto → Ogg/Opus mono 48 kHz. */
async function falar(texto: string, id: string, velocidade: number) {
  const t = await motor(id);
  const a = t.generate({ text: texto, sid: 0, speed: velocidade });
  const fator = 48000 / a.sampleRate;
  const n = Math.floor(a.samples.length * fator);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / fator;
    const j = Math.floor(x);
    const f = x - j;
    const s = (a.samples[j] ?? 0) * (1 - f) + (a.samples[j + 1] ?? 0) * f;
    pcm[i] = Math.max(-1, Math.min(1, s)) * 32767;
  }
  const enc = new OpusScript(48000, 1, OpusScript.Application.VOIP);
  enc.setBitrate(32000);
  const pacotes: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += 960) {
    const q = new Int16Array(960);
    q.set(pcm.subarray(i, i + 960));
    pacotes.push(new Uint8Array(enc.encode(Buffer.from(q.buffer), 960)));
  }
  enc.delete();
  return { ogg: Buffer.from(montarOgg(pacotes, { canais: 1, preSkip: 312 })), segundos: a.samples.length / a.sampleRate };
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

function responder(res: http.ServerResponse, status: number, corpo: unknown) {
  const s = JSON.stringify(corpo);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(s), "cache-control": "no-store" });
  res.end(s);
}

function autorizado(req: http.IncomingMessage) {
  const dado = req.headers["x-voz-token"];
  if (!TOKEN || typeof dado !== "string") return false;
  const a = Buffer.from(dado);
  const b = Buffer.from(TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function lerJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  let s = "";
  for await (const p of req) {
    s += p;
    if (s.length > 20_000) throw new Error("corpo grande demais");
  }
  return s ? JSON.parse(s) : {};
}

const lista = () => Object.entries(VOZES).map(([id, v]) => ({ id, nome: v.nome, descricao: v.descricao, baixada: baixada(id), baixando: baixando.has(id) }));

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${HOST}`);
    if (req.method === "GET" && url.pathname === "/saude") return responder(res, 200, { ok: true });
    if (!autorizado(req)) return responder(res, 401, { motivo: "nao_autorizado" });
    if (req.method === "GET" && url.pathname === "/vozes") return responder(res, 200, { vozes: lista() });
    if (req.method === "POST" && url.pathname === "/baixar") {
      const { voz } = await lerJson(req);
      if (typeof voz !== "string" || !VOZES[voz]) return responder(res, 400, { motivo: "voz_desconhecida" });
      void baixar(voz).catch((e) => console.error("[voz]", e));
      return responder(res, 202, { vozes: lista() });
    }
    if (req.method === "POST" && url.pathname === "/falar") {
      const c = await lerJson(req);
      const texto = String(c.texto ?? "").trim().slice(0, 1500);
      const voz = typeof c.voz === "string" && VOZES[c.voz] ? c.voz : "dii";
      const vel = Math.min(1.6, Math.max(0.6, Number(c.velocidade) || 1));
      if (!texto) return responder(res, 400, { motivo: "sem_texto" });
      const t0 = Date.now();
      const r = await falar(texto, voz, 1 / vel);
      console.log(`[voz] ${VOZES[voz].nome}: ${r.segundos.toFixed(1)} s de fala em ${Date.now() - t0} ms`);
      return responder(res, 200, { base64: r.ogg.toString("base64"), mime: "audio/ogg; codecs=opus", segundos: r.segundos, voz });
    }
    return responder(res, 404, { motivo: "rota_inexistente" });
  } catch (e) {
    console.error("[voz] erro:", e);
    if (!res.headersSent) responder(res, 500, { motivo: e instanceof Error ? e.message : "erro_interno" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[voz] ouvindo em http://${HOST}:${PORT} · vozes: ${Object.values(VOZES).map((v) => v.nome).join(", ")}`);
  if (!TOKEN) console.warn("[voz] VOZ_TOKEN não definido: todas as rotas com token responderão 401.");
  // Já deixa a voz padrão baixada, para a primeira fala não esperar.
  void baixar("dii").catch((e) => console.error("[voz] não baixei a voz padrão:", e instanceof Error ? e.message : e));
});

const parar = () => {
  server.close();
  process.exit(0);
};
process.on("SIGINT", parar);
process.on("SIGTERM", parar);
