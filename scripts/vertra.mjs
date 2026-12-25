#!/usr/bin/env node
/**
 * Partida do contêiner (Vertra Cloud): aplica o banco e sobe o sistema e o WhatsApp juntos.
 *
 * O que precisa sobreviver a um reinício fica em /app, o disco persistente:
 *   /app/dados      banco SQLite e mídia (a pasta dados/ do projeto é um link para cá)
 *   /app/whatsapp   sessão do WhatsApp (.sessao/)
 *
 * A Vertra roda o contêiner com um usuário comum: o código em /srv é só leitura, e gravar é só em
 * /app e /tmp. Por isso o cliente do Prisma já vem pronto da imagem e aqui só se aplicam as tabelas.
 *
 * O WhatsApp só sobe aqui com WHATSAPP_TOKEN definido e sem WHATSAPP_URL (que aponta para outro).
 */
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const RAIZ = process.cwd();
const DISCO = process.env.GARIMPO_DISCO || "/app";
const PORTA = process.env.PORT || "3000";
const PASTA_WHATSAPP = path.join(DISCO, "whatsapp");

mkdirSync(path.join(DISCO, "dados"), { recursive: true });
mkdirSync(PASTA_WHATSAPP, { recursive: true });
mkdirSync("/tmp/garimpo-cache", { recursive: true }); // .next/cache aponta para cá

// Aplica as tabelas só quando o schema ou o endereço do banco mudou.
process.env.DATABASE_URL ||= "file:./dados/garimpo.db";
const marca = path.join(DISCO, "dados", ".banco-vertra");
const assinatura = createHash("sha256").update(process.env.DATABASE_URL).update(readFileSync("prisma/schema.prisma")).digest("hex");
if (!existsSync(marca) || readFileSync(marca, "utf8") !== assinatura) {
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push"], { stdio: "inherit", env: { ...process.env, HOME: "/tmp" } });
  writeFileSync(marca, assinatura);
}

let parando = false;
const filhos = new Map();

function subir(nome, args, opcoes, aoSair) {
  const p = spawn(process.execPath, args, { stdio: "inherit", ...opcoes });
  filhos.set(nome, p);
  p.on("exit", (codigo) => {
    filhos.delete(nome);
    if (parando) return void (filhos.size === 0 && process.exit(0));
    console.log(`[${nome}] saiu (${codigo ?? "sinal"})`);
    aoSair(codigo);
  });
}

function whatsapp() {
  // Roda a partir do disco persistente: o serviço grava .sessao/ na pasta atual.
  subir(
    "whatsapp",
    ["--max-old-space-size=128", "--import", `file://${RAIZ}/servicos/whatsapp/node_modules/tsx/dist/loader.mjs`, `${RAIZ}/servicos/whatsapp/src/index.ts`],
    { cwd: PASTA_WHATSAPP, env: { ...process.env, WHATSAPP_HOST: "127.0.0.1", APP_URL: `http://127.0.0.1:${PORTA}` } },
    () => setTimeout(() => { if (!parando) whatsapp(); }, 5_000),
  );
}

// Se o sistema cair, o contêiner cai junto e a plataforma reinicia tudo.
subir("sistema", ["--max-old-space-size=256", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", PORTA], {}, (c) => {
  parando = true;
  for (const f of filhos.values()) f.kill("SIGTERM");
  setTimeout(() => process.exit(c || 1), 2_000);
});
if (process.env.WHATSAPP_TOKEN && !process.env.WHATSAPP_URL) whatsapp();

for (const sinal of ["SIGTERM", "SIGINT"]) {
  process.on(sinal, () => {
    parando = true;
    for (const f of filhos.values()) f.kill("SIGTERM");
    setTimeout(() => process.exit(0), 8_000).unref();
  });
}
