/**
 * Prova o envio seguro com o sistema de verdade (build de produção), um banco
 * novo e WhatsApp e IA de mentira. Nada sai para a internet.
 *
 *   npm run build && npm run test:envio
 *   PARTE=envio ou PARTE=robo roda só metade (as duas podem rodar juntas).
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const PASTA = mkdtempSync(path.join(os.tmpdir(), "garimpo-teste-"));
const BANCO = path.join(PASTA, "t.db");
const PARTE = process.env.PARTE ?? "";
const [APP, WA, IA] = [3911, 3912, 3913].map((p) => p + (PARTE === "robo" ? 10 : 0));
const CHAVE = "gar_chavedeteste123";
const DONO = "5511900000001";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ WhatsApp e IA de mentira
const saiu = [];
let modo = "normal";
let pedidosIa = [];
let resposta = { acao: "responder", mensagem: "Oi! Claro, te explico." };
const ler = async (q) => { let b = ""; for await (const p of q) b += p; return b ? JSON.parse(b) : {}; };
const json = (r, o, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
const wa = http.createServer(async (q, r) => {
  const d = await ler(q);
  if (q.url === "/estado") return json(r, { estado: "conectado", qr: null, numero: "5511911111111" });
  if (q.url === "/verificar") return json(r, { achado: { jid: `${d.telefone}@s.whatsapp.net` } });
  if (q.url === "/enviar") {
    if (modo === "desconectado") return json(r, { motivo: "desconectado" }, 409);
    await dorme(300);
    saiu.push({ para: d.jid.split("@")[0], texto: d.texto });
    if (modo === "sem_confirmacao") return json(r, { motivo: "envio_sem_id" }, 502);
    return json(r, { id: `m${saiu.length}`, em: new Date().toISOString() });
  }
  json(r, {}, 404);
}).listen(WA);
const ia = http.createServer(async (q, r) => {
  pedidosIa.push(JSON.stringify(await ler(q)));
  const d = typeof resposta === "function" ? resposta() : resposta;
  json(r, { choices: [{ message: { content: JSON.stringify(d) }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
}).listen(IA);

const env = { ...process.env, DATABASE_URL: `file:${BANCO}`, APP_SECRET: "segredo-de-teste-com-tamanho-suficiente", APP_URL: "https://painel.exemplo", WHATSAPP_TOKEN: "tok", WHATSAPP_URL: `http://127.0.0.1:${WA}`, NODE_ENV: "production", RETOMADA_MS: "1000" };
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push"], { env, stdio: "ignore" });
const db = new (createRequire(import.meta.url)("better-sqlite3"))(BANCO);
db.prepare("insert into ChaveApi(id,nome,prefixo,hash,ativa,chamadas,criadoEm) values('k','teste','gar_chave',?,1,0,?)").run(createHash("sha256").update(CHAVE).digest("hex"), new Date().toISOString());
const config = (chave, valor) => db.prepare("insert into Config(chave,valor,atualizadoEm) values(?,?,?) on conflict(chave) do update set valor=excluded.valor").run(chave, typeof valor === "string" ? valor : JSON.stringify(valor), new Date().toISOString());

let app;
const subir = async () => {
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(APP)], { env, stdio: ["ignore", "ignore", "inherit"] });
  for (let i = 0; i < 60; i++) { await dorme(500); if (await fetch(`http://127.0.0.1:${APP}/entrar`, { redirect: "manual" }).catch(() => null)) return; }
  throw new Error("o app não subiu");
};
const api = async (metodo, caminho, corpo) => {
  const r = await fetch(`http://127.0.0.1:${APP}/api/v1${caminho}`, { method: metodo, headers: { authorization: `Bearer ${CHAVE}`, "content-type": "application/json" }, body: corpo && JSON.stringify(corpo) });
  return { status: r.status, ...(await r.json()) };
};
let seq = 0;
const numero = () => `55119800${String(10000 + ++seq)}`;
const novo = async (whatsapp = numero()) => ({ id: (await api("POST", "/negocios", { nome: `Loja ${++seq}`, whatsapp })).negocio.id, whatsapp });
const enviar = (n) => api("POST", "/conversas/enviar", { negocioId: n.id, texto: "oi tudo bem" });
const chega = async (tel, texto) => {
  const r = await fetch(`http://127.0.0.1:${APP}/api/whatsapp/baileys`, { method: "POST", headers: { "x-whatsapp-token": "tok" }, body: JSON.stringify({ id: `r${++seq}`, jid: `${tel}@s.whatsapp.net`, telefone: tel, deMim: false, texto, em: new Date().toISOString() }) });
  assert.equal(r.status, 200);
};
const parada = async (n) => (await api("GET", `/negocios/${n.id}`)).negocio.conversaPausada;
const livre = () => config("conversa", { ...JSON.parse(db.prepare("select valor from Config where chave='conversa'").get().valor), proximoEnvioEm: null });
const contar = (rs) => rs.reduce((c, r) => ({ ...c, [r.erro ?? r.status]: (c[r.erro ?? r.status] ?? 0) + 1 }), {});
const avisos = () => saiu.filter((s) => s.para === DONO);
const ate = async (f, ms = 12_000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await f()) return true; await dorme(150); } return false; };

let falhas = 0;
let parte = "envio";
const prova = async (nome, f) => {
  if (PARTE && PARTE !== parte) return;
  try { await f(); console.log(`✓ ${nome}`); } catch (e) { falhas++; console.log(`✗ ${nome}\n  ${e.message}`); }
};

try {
  await subir();
  await api("PUT", "/conversas/travas", { pausado: false, somenteTeste: false, limiteDia: 2 });

  await prova("intervalo: de 8 primeiras mensagens simultâneas sai 1", async () => {
    const ns = await Promise.all(Array.from({ length: 8 }, () => novo()));
    assert.deepEqual(contar(await Promise.all(ns.map(enviar))), { 200: 1, espacamento: 7 });
    assert.equal(saiu.length, 1);
  });
  await prova("limite por dia: sem intervalo, de 8 simultâneas saem só as que cabem", async () => {
    await api("PUT", "/travas", { id: "espacamento", ligado: false });
    await api("PUT", "/travas", { id: "limiteDia", valor: 4 });
    const ns = await Promise.all(Array.from({ length: 8 }, () => novo()));
    assert.deepEqual(contar(await Promise.all(ns.map(enviar))), { 200: 3, limite_diario: 5 });
    await api("PUT", "/travas", { id: "limiteDia", valor: 500 });
  });
  await prova("o mesmo negócio pedido 5 vezes ao mesmo tempo recebe 1 mensagem", async () => {
    const n = await novo();
    const r = contar(await Promise.all(Array.from({ length: 5 }, () => enviar(n))));
    assert.deepEqual(r, { 200: 1, envio_em_andamento: 4 });
    assert.equal(saiu.filter((s) => s.para === n.whatsapp).length, 1);
  });
  await prova("mensagem que chega durante envios recusados não se perde", async () => {
    await api("PUT", "/travas", { id: "limiteDia", valor: 1 });
    const ns = await Promise.all(Array.from({ length: 20 }, () => novo()));
    await Promise.all(ns.flatMap((n) => [enviar(n), chega(n.whatsapp, "oi, quem é?")]));
    const n = db.prepare(`select count(*) c from Evento where tipo='RESPOSTA_RECEBIDA' and negocioId in (${ns.map(() => "?").join()})`).get(...ns.map((x) => x.id)).c;
    assert.equal(n, 20);
    await api("PUT", "/travas", { id: "limiteDia", valor: 500 });
  });
  await prova("envio sem confirmação não se repete e libera só pelo painel", async () => {
    const n = await novo();
    modo = "sem_confirmacao";
    assert.equal((await enviar(n)).erro, "envio_incerto");
    modo = "normal";
    assert.equal((await enviar(n)).erro, "envio_incerto");
    assert.equal(saiu.filter((s) => s.para === n.whatsapp).length, 1);
  });
  await prova("envio que com certeza não saiu pode ser repetido", async () => {
    const n = await novo();
    modo = "desconectado";
    assert.notEqual((await enviar(n)).status, 200);
    modo = "normal";
    assert.equal((await enviar(n)).status, 200);
  });

  await prova("pedido para parar vale depois de apagar e recadastrar, em qualquer formato do número", async () => {
    const n = await novo("5565996220099");
    assert.equal((await enviar(n)).status, 200);
    await chega("556596220099", "me tira dessa lista");
    assert.equal(await parada(n), true);
    await api("DELETE", `/negocios/${n.id}`);
    const de_novo = await novo("65 9622-0099");
    assert.equal(await parada(de_novo), true);
    await api("PATCH", `/negocios/${de_novo.id}`, { conversaPausada: false });
    assert.equal((await enviar(de_novo)).erro, "pediu_parar");
  });
  await prova("quem para fora da esteira também entra na lista", async () => {
    const tel = numero();
    await chega(tel, "não quero mais receber mensagens");
    assert.equal((await enviar(await novo(tel))).erro, "pediu_parar");
  });
  await prova("agente inclui na lista, mas não libera", async () => {
    const tel = numero();
    assert.equal((await api("POST", "/bloqueios", { numero: tel })).status, 200);
    assert.equal((await enviar(await novo(tel))).erro, "pediu_parar");
    const r = await fetch(`http://127.0.0.1:${APP}/api/v1/bloqueios`, { method: "DELETE", headers: { authorization: `Bearer ${CHAVE}` } });
    assert.equal(r.status, 405);
  });

  // ---------------------------------------------------------------- avisos e IA
  await api("PUT", "/avisos", { ligado: true, numero: DONO });
  await prova("pediu uma pessoa: o dono recebe um aviso, com o link", async () => {
    const n = await novo();
    await chega(n.whatsapp, "quero falar com uma pessoa");
    assert.ok(await ate(() => avisos().length === 1), "não avisou");
    assert.match(avisos()[0].texto, /precisa de você[\s\S]*quero falar com uma pessoa[\s\S]*painel\.exemplo\/negocios\//);
    await chega(n.whatsapp, "tem alguém aí?");
    await dorme(1500);
    assert.equal(avisos().length, 1, "repetiu o aviso em seguida");
  });
  await prova("pedido duvidoso: para e avisa; número não entra na lista", async () => {
    const n = await novo();
    const antes = avisos().length;
    await chega(n.whatsapp, "não tenho interesse em site, mas quero saber do agendamento");
    assert.equal(await parada(n), true);
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou");
    assert.ok(!(await api("GET", "/bloqueios")).bloqueios.some((b) => b.chave === n.whatsapp));
  });
  await prova("avisa mesmo com os envios pausados e em modo teste", async () => {
    await api("PUT", "/conversas/travas", { pausado: true, somenteTeste: true });
    const antes = avisos().length;
    await chega((await novo()).whatsapp, "quero falar com um atendente");
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou");
    await api("PUT", "/conversas/travas", { pausado: false, somenteTeste: false });
  });
  config("integracao.ia.compativel", { url: `http://127.0.0.1:${IA}`, chave: "", modelo: "teste" });
  config("ativo.ia", "compativel");
  await api("PUT", "/conversas/ia", { modo: "automatico" });
  await api("PUT", "/travas", { id: "iaAtraso", ligado: false });
  await prova("IA responde sozinha e não incomoda o dono", async () => {
    const n = await novo();
    const antes = avisos().length;
    await chega(n.whatsapp, "como funciona?");
    assert.ok(await ate(() => saiu.some((s) => s.para === n.whatsapp)), "a IA não respondeu");
    assert.equal(avisos().length, antes);
  });
  await prova("quer fechar: a IA passa para o dono e ele é avisado", async () => {
    resposta = { acao: "humano", nota: "Quer fechar e perguntou como paga." };
    const n = await novo();
    const antes = avisos().length;
    await chega(n.whatsapp, "gostei, vamos fechar");
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou");
    assert.match(avisos().at(-1).texto, /Quer fechar/);
    assert.equal(await parada(n), true);
  });
  await prova("IA entende um pedido de parar que a regra não pegou", async () => {
    resposta = { acao: "parar" };
    const n = await novo();
    await chega(n.whatsapp, "poxa, de novo vocês, esquece meu telefone");
    assert.ok(await ate(() => parada(n)), "não parou");
    assert.equal((await enviar(n)).erro, "pediu_parar");
  });

  // ---------------------------------------------------------------- respostas automáticas
  parte = "robo";
  await api("PUT", "/travas", { id: "espacamento", ligado: false });
  await api("PUT", "/travas", { id: "limiteDia", valor: 500 });
  const MENU = "Olá! Bem-vindo ao nosso atendimento. Digite 1 para agendar ou 2 para falar com o financeiro.";
  const RECESSO = "Olá! Agradecemos o contato. Informamos que estaremos em recesso de 21/12/2026 a 10/01/2027. Durante esse período não haverá atendimento. Retornaremos em breve. Desejamos boas festas!";
  const para = (n) => saiu.filter((s) => s.para === n.whatsapp).map((s) => s.texto);
  const ficha = async (n) => (await api("GET", `/negocios/${n.id}`)).negocio;
  // Mesmo formato de data que o Prisma grava no SQLite.
  const noBanco = (atrasMs) => new Date(Date.now() - atrasMs).toISOString().replace("Z", "+00:00");
  const venceu = (n) => db.prepare("update Negocio set retomarEm=? where id=?").run(noBanco(60_000), n.id);
  const daqui = (dias) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
  const contatado = async () => { const n = await novo(); assert.equal((await enviar(n)).status, 200); return n; };
  await prova("menu automático: a IA responde a opção uma vez e para quando o robô repete", async () => {
    resposta = { acao: "responder", mensagem: "2" };
    const n = await contatado();
    const antes = avisos().length;
    pedidosIa = [];
    await chega(n.whatsapp, MENU);
    assert.ok(await ate(() => para(n).includes("2")), "não respondeu o menu");
    assert.match(pedidosIa.at(-1), /ATENDIMENTO AUTOMÁTICO/);
    assert.equal((await ficha(n)).etapa, "CONTATADO", "robô não é resposta de gente");
    await chega(n.whatsapp, MENU);
    await dorme(5000);
    assert.equal(para(n).length, 2, "respondeu de novo ao mesmo menu");
    assert.equal(avisos().length, antes, "robô não é motivo para chamar o dono");
  });
  await prova("robô que muda o texto toda vez: no máximo 3 tentativas", async () => {
    const n = await contatado();
    for (const parte of ["vendas", "compras", "entregas", "trocas", "cursos"]) {
      await chega(n.whatsapp, `Olá! Setor de ${parte}. Digite 1 para continuar ou 2 para voltar ao menu.`);
      await dorme(4500);
    }
    assert.equal(para(n).length, 4);
  });
  await prova("avisos seguidos do robô recebem uma resposta só", async () => {
    const n = await contatado();
    await chega(n.whatsapp, MENU);
    await chega(n.whatsapp, "Nosso horário de atendimento é de segunda a sexta. Retornaremos em breve.");
    await chega(n.whatsapp, "[vídeo]");
    await dorme(5000);
    assert.equal(para(n).length, 2);
    assert.equal((await ficha(n)).etapa, "CONTATADO");
  });
  await prova("recesso: deixa recado, marca a volta e retoma no dia, mesmo se o aviso se repetiu", async () => {
    resposta = { acao: "retomar", em: daqui(12), mensagem: "Combinado, volto a falar depois do recesso." };
    const n = await contatado();
    await chega(n.whatsapp, RECESSO);
    assert.ok(await ate(() => para(n).length === 2), "não deixou recado");
    const em = (await ficha(n)).retomarEm;
    assert.ok(new Date(em) > new Date(Date.now() + 10 * 86_400_000), String(em));
    await chega(n.whatsapp, RECESSO);
    await dorme(4500);
    assert.equal(para(n).length, 2, "respondeu ao aviso repetido");
    assert.equal((await ficha(n)).retomarEm, em, "perdeu a data");
    resposta = { acao: "responder", mensagem: "Oi! Voltaram do recesso?" };
    venceu(n);
    assert.ok(await ate(() => para(n).length === 3), "não retomou");
    await dorme(2500);
    assert.equal(para(n).length, 3, "retomou mais de uma vez");
    assert.equal((await ficha(n)).retomarEm, null);
  });
  await prova("conversa que outro assumiu: aviso repetido é automático, sem resposta da IA nem volta marcada", async () => {
    resposta = { acao: "retomar", em: daqui(12), mensagem: "Volto depois." };
    const FERIAS = "Oi! Estou de férias e volto a ler as mensagens em janeiro, obrigada pela paciência de todos.";
    const n = await contatado();
    await chega(n.whatsapp, FERIAS); // automática pelo tempo: chegou em menos de 10 s
    const recado = await api("POST", "/conversas/enviar", { negocioId: n.id, texto: "Volto a falar em janeiro" });
    assert.equal(recado.status, 200);
    await dorme(4500);
    // Passa um minuto: as três mensagens ficam mais antigas, na mesma ordem.
    for (const e of db.prepare("select id, criadoEm from Evento where negocioId=?").all(n.id))
      db.prepare("update Evento set criadoEm=? where id=?").run(noBanco(Date.now() - new Date(e.criadoEm).getTime() + 60_000), e.id);
    await chega(n.whatsapp, FERIAS);
    await dorme(4500);
    const r = await api("GET", `/negocios/${n.id}`);
    assert.deepEqual(r.conversa.filter((c) => c.de === "eles").map((c) => c.automatica), [true, true]);
    assert.equal(r.negocio.etapa, "CONTATADO");
    assert.equal(r.negocio.retomarEm, null);
    assert.equal(para(n).length, 2);
  });
  await prova("quem respondeu, parou ou foi descartado não é retomado", async () => {
    const [gente, parou, fora] = [await contatado(), await contatado(), await contatado()];
    for (const n of [gente, parou, fora]) assert.equal((await api("PATCH", `/negocios/${n.id}`, { retomarEm: daqui(12) })).status, 200);
    resposta = { acao: "aguardar" };
    // Resposta em menos de 10 s conta como robô: a nossa mensagem precisa ser mais antiga.
    db.prepare("update Evento set criadoEm=? where negocioId=? and tipo='MENSAGEM_ENVIADA'").run(noBanco(60_000), gente.id);
    await chega(gente.whatsapp, "oi, já voltei, pode mandar");
    assert.equal((await ficha(gente)).retomarEm, null);
    await chega(parou.whatsapp, "me tira dessa lista");
    await api("POST", `/negocios/${fora.id}/etapa`, { etapa: "DESCARTADO", motivo: "outro" });
    await dorme(4500); // a IA lê a mensagem da pessoa e decide aguardar
    resposta = { acao: "responder", mensagem: "Oi de novo" };
    venceu(parou); venceu(fora);
    await dorme(3500);
    assert.deepEqual([gente, parou, fora].map((n) => para(n).length), [1, 1, 1]);
  });
  await prova("retomada com os envios pausados espera, sem gastar a IA", async () => {
    const n = await contatado();
    await api("PUT", "/conversas/travas", { pausado: true });
    pedidosIa = [];
    venceu(n);
    assert.ok(await ate(async () => new Date((await ficha(n)).retomarEm) > new Date(Date.now() + 20 * 60_000)), "não adiou");
    assert.equal(para(n).length, 1);
    assert.equal(pedidosIa.length, 0);
    await api("PUT", "/conversas/travas", { pausado: false });
    venceu(n);
    assert.ok(await ate(() => para(n).length === 2), "não retomou depois de liberar");
  });
  await prova("com a IA desligada, resposta automática não gera envio nem aviso", async () => {
    await api("PUT", "/conversas/ia", { modo: "desligado" });
    const n = await contatado();
    const antes = avisos().length;
    await chega(n.whatsapp, MENU);
    await dorme(4500);
    assert.equal(para(n).length, 1);
    assert.equal(avisos().length, antes);
    await api("PUT", "/conversas/ia", { modo: "automatico" });
  });
  parte = "envio";
  await prova("aviso que não saiu antes de um reinício sai depois", async () => {
    modo = "desconectado";
    const antes = avisos().length;
    await chega((await novo()).whatsapp, "quero falar com uma pessoa");
    await dorme(800);
    app.kill("SIGKILL");
    await dorme(500);
    modo = "normal";
    await subir();
    assert.equal(avisos().length, antes);
    await chega(numero(), "bom dia");
    assert.ok(await ate(() => avisos().length === antes + 1), "não saiu");
  });
} finally {
  app?.kill("SIGKILL");
  wa.close(); ia.close(); db.close();
  rmSync(PASTA, { recursive: true, force: true });
}
console.log(falhas ? `\n${falhas} falharam` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
