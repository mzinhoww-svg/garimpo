/**
 * Prova o envio seguro com o sistema de verdade (build de produção), um banco
 * novo e WhatsApp e IA de mentira. Nada sai para a internet.
 *
 *   npm run build && npm run test:envio
 *   PARTE=envio, robo, regua, venda, textos, vendas ou copias roda só uma parte (elas podem rodar juntas).
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const PASTA = mkdtempSync(path.join(os.tmpdir(), "garimpo-teste-"));
const BANCO = path.join(PASTA, "t.db");
const PARTE = process.env.PARTE ?? "";
const [APP, WA, IA] = [3911, 3912, 3913].map((p) => p + (PARTE === "robo" ? 10 : PARTE === "regua" ? 20 : PARTE === "venda" ? 40 : PARTE === "copias" ? 30 : PARTE === "textos" ? 50 : PARTE === "vendas" ? 60 : 0));
const CHAVE = "gar_chavedeteste123";
const DONO = "5511900000001";
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------ WhatsApp e IA de mentira
const saiu = [];
let modo = "normal";
let naConsulta = null;
let pedidosIa = [];
let resposta = { acao: "responder", mensagem: "Oi! Claro, te explico." };
const ler = async (q) => { let b = ""; for await (const p of q) b += p; return b ? JSON.parse(b) : {}; };
const json = (r, o, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
const wa = http.createServer(async (q, r) => {
  const d = await ler(q);
  if (q.url === "/estado") return json(r, { estado: "conectado", qr: null, numero: "5511911111111" });
  if (q.url === "/verificar") await naConsulta?.();
  if (q.url === "/verificar" && modo === "consulta_falha") return json(r, { motivo: "consulta_falhou" }, 502);
  if (q.url === "/verificar" && modo === "sem_whatsapp") return json(r, { achado: null });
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

// Cloudflare de mentira: guarda o que está no ar em cada endereço.
const noAr = {};
const arquivos = {};
const manifestos = {};
const cf = http.createServer(async (q, r) => {
  const partes = []; for await (const p of q) partes.push(p);
  const bruto = Buffer.concat(partes);
  const certo = (result) => json(r, { success: true, result });
  if (q.url.endsWith("/upload-token")) return certo({ jwt: "j" });
  if (q.url.endsWith("/check-missing")) return certo(JSON.parse(bruto).hashes);
  if (q.url.endsWith("/assets/upload")) { for (const a of JSON.parse(bruto)) arquivos[a.key] = Buffer.from(a.value, "base64").toString(); return certo({}); }
  if (q.url.endsWith("/deployments")) {
    const f = await new Response(bruto, { headers: { "content-type": q.headers["content-type"] } }).formData();
    manifestos[f.get("branch")] = JSON.parse(f.get("manifest"));
    noAr[f.get("branch")] = arquivos[JSON.parse(f.get("manifest"))["/index.html"]];
    return certo({ url: "https://x.previas.pages.dev", aliases: [`https://${f.get("branch")}.previas.pages.dev`] });
  }
  certo({ name: "previas", subdomain: "previas.pages.dev" });
}).listen(IA + 1);
const desvio = `const f = globalThis.fetch; globalThis.fetch = (u, o) => f(typeof u === "string" ? u.replace("https://api.cloudflare.com", "http://127.0.0.1:${IA + 1}") : u, o);`;

const env = { ...process.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import data:text/javascript,${encodeURIComponent(desvio)}`, DATABASE_URL: `file:${BANCO}`, APP_SECRET: "segredo-de-teste-com-tamanho-suficiente", APP_URL: "https://painel.exemplo", WHATSAPP_TOKEN: "tok", WHATSAPP_URL: `http://127.0.0.1:${WA}`, NODE_ENV: "production", RETOMADA_MS: "1000" };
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
  await api("PUT", "/travas", { id: "horario", ligado: false });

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

  await prova("limite cheio: contato novo espera, resposta a quem escreveu sai", async () => {
    const n = await novo();
    await chega(n.whatsapp, "vi o site de vocês, quanto custa?");
    await api("PUT", "/travas", { id: "limiteDia", valor: 1 });
    assert.equal((await enviar(await novo())).erro, "limite_diario");
    assert.equal((await enviar(n)).status, 200);
    assert.equal((await enviar(n)).erro, "limite_diario", "depois de respondida, a próxima já é retomada");
    await api("PUT", "/travas", { id: "limiteDia", valor: 500 });
  });
  await prova("fora do horário: contato novo espera, resposta a quem escreveu sai", async () => {
    const n = await novo();
    await chega(n.whatsapp, "vocês atendem agora?");
    // Um dia da semana que não é hoje nem amanhã.
    await api("PUT", "/travas", { id: "horario", ligado: true, inicio: "09:00", fim: "18:00", dias: [(new Date().getUTCDay() + 3) % 7] });
    assert.equal((await enviar(await novo())).erro, "fora_do_horario");
    assert.equal((await enviar(n)).status, 200);
    await api("PUT", "/travas", { id: "horario", ligado: false });
  });
  await prova("o horário é o do cliente: aberto em São Paulo e fechado em Cuiabá na mesma hora", async () => {
    const hm = (min) => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(Date.now() + min * 60_000));
    await api("PUT", "/travas", { id: "horario", ligado: true, inicio: hm(-20), fim: hm(20), dias: [0, 1, 2, 3, 4, 5, 6] });
    assert.equal((await enviar(await novo(`5565999${String(10000 + ++seq)}0`))).erro, "fora_do_horario");
    assert.equal((await enviar(await novo())).status, 200);
    await api("PUT", "/travas", { id: "horario", ligado: false });
  });
  await prova("quem já tem site próprio não recebe a abertura; Instagram não é site", async () => {
    const cria = async (site) => ({ id: (await api("POST", "/negocios", { nome: `Loja ${++seq}`, whatsapp: numero(), site })).negocio.id });
    assert.equal((await enviar(await cria("https://www.lojadois.com.br"))).erro, "tem_site");
    assert.equal((await enviar(await cria("https://instagram.com/lojadois"))).status, 200);
  });
  await prova("consulta que falha não marca sem WhatsApp; consulta que nega, marca", async () => {
    const sem = async (n) => (await api("GET", `/negocios/${n.id}`)).negocio.semWhatsapp;
    const [a, b] = [await novo(), await novo()];
    modo = "consulta_falha";
    assert.equal((await enviar(a)).erro, "consulta_falhou");
    assert.equal(await sem(a), false);
    modo = "normal";
    assert.equal((await enviar(a)).status, 200);
    modo = "sem_whatsapp";
    assert.equal((await enviar(b)).erro, "sem_whatsapp");
    assert.equal(await sem(b), true);
    modo = "normal";
  });

  await prova("prévias de nomes parecidos não dividem o endereço, nem derrubam uma à outra", async () => {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", createHash("sha256").update(env.APP_SECRET).digest(), iv);
    const corpo = Buffer.concat([c.update("t"), c.final()]);
    config("integracao.publicacao.cloudflare_pages", { accountId: "a", apiToken: ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), corpo.toString("base64url")].join("."), projeto: "previas", automatico: true });
    db.prepare("insert or ignore into Modelo(id,nome,slug,html,atualizadoEm) values('cf','CF','cf','<html><body>{{nome}}<img src=''/modelos/a.webp''></body></html>',?)").run(new Date().toISOString());
    const branch = (link) => new URL(link).hostname.split(".")[0];
    const cria = async (nome) => {
      const n = (await api("POST", "/negocios", { nome, whatsapp: numero() })).negocio;
      const p = await api("POST", "/previas", { negocioId: n.id, modeloId: "cf" });
      return { id: p.previa.id, link: p.link, nome };
    };
    const [a, b] = [await cria("Consultorio Odontologico Exemplo Um"), await cria("Consultorio Odontologico Exemplo Dois")];
    assert.notEqual(a.link, b.link);
    for (const p of [a, b]) assert.ok(noAr[branch(p.link)].includes(p.nome));
    assert.ok(noAr[branch(a.link)].includes("https://painel.exemplo/modelos/a.webp"), "foto quebrada fora do painel");
    // Como ficou em produção: a descartada guarda o endereço da outra.
    db.prepare("update Previa set linkPublico=? where id=?").run(a.link, b.id);
    await api("PATCH", `/previas/${b.id}`, { status: "DESCARTADA" });
    assert.ok(noAr[branch(a.link)].includes(a.nome), "derrubou a prévia da outra");
    assert.equal((await api("PATCH", `/previas/${a.id}`, { publicar: true })).link, a.link, "mudou um endereço já enviado");
    await api("PATCH", `/previas/${b.id}`, { status: "RASCUNHO" });
    const nova = (await api("PATCH", `/previas/${b.id}`, { publicar: true })).link;
    assert.notEqual(nova, a.link);
    assert.ok(noAr[branch(a.link)].includes(a.nome) && noAr[branch(nova)].includes(b.nome));
    await api("PATCH", `/previas/${a.id}`, { status: "DESCARTADA" });
    assert.match(noAr[branch(a.link)], /fora do ar/);
    // Página do Estúdio no lugar da antiga: mesmo link, fotos e fontes no próprio endereço.
    const trocada = await api("PATCH", `/previas/${b.id}`, { modeloId: "estudio", publicar: true });
    assert.equal(trocada.erro, "sem_modelo", "ramo sem Estúdio não pode trocar a página");
    db.prepare("update Negocio set categoria='Barbearia' where id=(select negocioId from Previa where id=?)").run(b.id);
    const nb = await api("PATCH", `/previas/${b.id}`, { modeloId: "estudio", valores: { cor: "#0b5f6e" }, publicar: true });
    assert.equal(nb.link, nova, JSON.stringify(nb).slice(0, 400));
    const pagina = noAr[branch(nova)];
    assert.match(pagina, /id="agenda"/);
    assert.match(pagina, /--forte:#0b5f6e/);
    const fotos = [...pagina.matchAll(/src="(\/modelos\/estudio\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(fotos.length > 5 && fotos.every((f) => manifestos[branch(nova)][f]), "foto fora do deploy");
    assert.match(pagina, /og:image" content="https:\/\/painel\.exemplo\/modelos\/estudio\//);
    // Sem modeloId, a prévia nova já nasce no Estúdio.
    const nc = (await api("POST", "/negocios", { nome: "Padaria Teste", categoria: "Padaria", whatsapp: numero() })).negocio;
    const pc = await api("POST", "/previas", { negocioId: nc.id });
    assert.match(noAr[branch(pc.link)], /Monte sua encomenda/);
    db.prepare("delete from Config where chave='integracao.publicacao.cloudflare_pages'").run();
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
    assert.match(pedidosIa.at(-1), /na cidade do cliente/);
    assert.equal((await ficha(n)).etapa, "CONTATADO", "robô não é resposta de gente");
    await chega(n.whatsapp, MENU);
    await dorme(5000);
    assert.equal(para(n).length, 2, "respondeu de novo ao mesmo menu");
    assert.equal(avisos().length, antes, "robô não é motivo para chamar o dono");
  });
  await prova("robô sem ninguém: a IA volta sozinha no dia seguinte, uma vez", async () => {
    resposta = { acao: "responder", mensagem: "Montei um exemplo de site. Quem cuida disso?" };
    const n = await contatado();
    await chega(n.whatsapp, "A loja agradece seu contato. Como podemos ajudar?");
    assert.ok(await ate(() => para(n).length === 2), "não respondeu ao robô");
    await dorme(1500);
    const em = new Date((await ficha(n)).retomarEm);
    assert.ok(em > new Date(Date.now() + 3 * 3_600_000), `não marcou a nova tentativa: ${em}`);
    resposta = { acao: "responder", mensagem: "Consegue passar para quem cuida?" };
    venceu(n);
    assert.ok(await ate(() => para(n).length === 3), "não insistiu");
    await dorme(2500);
    assert.equal((await ficha(n)).retomarEm, null, "insistiria mais de uma vez");
  });
  await prova("a IA preferiu esperar o robô: a nova tentativa fica marcada; régua pausada não insiste", async () => {
    resposta = { acao: "aguardar", nota: "ordem de chegada" };
    const [n, pausado] = [await contatado(), await contatado()];
    db.prepare("insert into Regua(id,negocioId,estado,atualizadoEm) values(?,?,'PAUSADA',?)").run(`r${pausado.id}`, pausado.id, noBanco(0));
    for (const x of [n, pausado]) await chega(x.whatsapp, "Aqui é a secretária virtual. Responderemos por ordem de chegada.");
    await dorme(4500);
    assert.ok((await ficha(n)).retomarEm);
    assert.equal((await ficha(pausado)).retomarEm, null);
    // Uma pessoa apareceu: a nova tentativa sai.
    db.prepare("update Evento set criadoEm=? where negocioId=? and tipo='MENSAGEM_ENVIADA'").run(noBanco(60_000), n.id);
    await chega(n.whatsapp, "oi, sou a dona, pode falar");
    assert.equal((await ficha(n)).retomarEm, null);
  });
  await prova("limite do dia cheio: a IA segue pelo robô que acabou de responder, mas não insiste nem abre contato novo", async () => {
    resposta = { acao: "responder", mensagem: "Falar com atendente" };
    const n = await contatado();
    await api("PUT", "/travas", { id: "limiteDia", valor: 1 });
    try {
      await chega(n.whatsapp, "Fiquei em dúvida.\n[botões do atendimento automático]\n- Ver cardápio\n- Falar com atendente");
      assert.ok(await ate(() => para(n).length === 2), "o limite segurou a resposta ao robô");
      assert.equal((await enviar(await novo())).erro, "limite_diario");
      await dorme(1500);
      venceu(n);
      await dorme(3500);
      assert.equal(para(n).length, 2, "insistiu além do limite");
    } finally {
      await api("PUT", "/travas", { id: "limiteDia", valor: 500 });
    }
  });
  await prova("agente passou pelo robô: a IA continua de onde ele parou", async () => {
    resposta = { acao: "aguardar" };
    const n = await contatado();
    await chega(n.whatsapp, "Não entendi. Digite 1 para cardápio ou 2 para opinião.");
    await dorme(4500);
    assert.equal((await api("POST", "/conversas/enviar", { negocioId: n.id, texto: "Falar com atendente" })).status, 200);
    resposta = { acao: "responder", mensagem: "Montei um exemplo de site para a casa." };
    await chega(n.whatsapp, "Me diz em poucas palavras o que você precisa. Assistente virtual da casa.");
    assert.ok(await ate(() => para(n).length === 3), "parou depois do agente");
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
  await prova("menu com opções em negrito: não é gente, não para a conversa nem chama o dono; esperar fica anotado", async () => {
    resposta = { acao: "aguardar", nota: "só o robô falou" };
    const n = await contatado();
    const antes = avisos().length;
    await chega(n.whatsapp, "Olá, bom dia");
    await chega(n.whatsapp, "Fiquei em dúvida sobre sua solicitação.\nVocê gostaria de *saber o horário* ou *ver o cardápio*?");
    const notas = () => db.prepare("select texto from Evento where negocioId=? and tipo='NOTA'").all(n.id).map((x) => x.texto);
    assert.ok(await ate(() => notas().some((t) => /preferiu esperar: só o robô falou/.test(t))), "não anotou a espera");
    await chega(n.whatsapp, "Desculpe, não consegui entender o que você deseja!\nVocê gostaria de *dar a sua opinião* ou *falar com atendente*?");
    await dorme(4500);
    const f = await ficha(n);
    assert.deepEqual([f.etapa, f.conversaPausada, avisos().length], ["CONTATADO", false, antes]);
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
  await prova("agente passa pelo robô com a volta do recesso marcada: a data fica; se uma pessoa já falou, sai", async () => {
    resposta = { acao: "aguardar" };
    const [robo, gente] = [await contatado(), await contatado()];
    for (const n of [robo, gente]) await chega(n.whatsapp, RECESSO);
    await dorme(4500);
    db.prepare("update Evento set criadoEm=? where negocioId=? and tipo='MENSAGEM_ENVIADA'").run(noBanco(60_000), gente.id);
    await chega(gente.whatsapp, "oi, já voltei, pode mandar");
    for (const n of [robo, gente]) {
      await api("PATCH", `/negocios/${n.id}`, { retomarEm: daqui(12) });
      assert.equal((await api("POST", "/conversas/enviar", { negocioId: n.id, texto: "Falar com atendente" })).status, 200);
    }
    assert.ok((await ficha(robo)).retomarEm, "perdeu a volta");
    assert.equal((await ficha(gente)).retomarEm, null);
  });
  await prova("conversa que outro assumiu: aviso repetido é automático, sem resposta da IA", async () => {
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

  // ---------------------------------------------------------------- régua
  parte = "regua";
  if (!PARTE || PARTE === "regua") {
    config("ativo.ia", "nenhuma"); // sem IA: o assunto da conversa é o padrão, e ninguém responde sozinho
    await api("PUT", "/conversas/ia", { modo: "desligado" });
    await api("PUT", "/travas", { id: "horario", ligado: true, inicio: "00:00", fim: "23:59", dias: [0, 1, 2, 3, 4, 5, 6] });
  }
  const DIA = 86_400_000;
  const regua = (x) => config("regua", { ligada: true, ligadaEm: new Date().toISOString(), revisar: 0, degrau: 1, intervaloMinSeg: 0, intervaloMaxSeg: 0, novosPct: 100, ...x });
  const desligar = () => regua({ ligada: false });
  const envelhecer = (n, dias) => { for (const t of ["Evento", "Toque"]) for (const e of db.prepare(`select id, criadoEm from ${t} where negocioId=?`).all(n.id)) db.prepare(`update ${t} set criadoEm=? where id=?`).run(noBanco(Date.now() - new Date(e.criadoEm).getTime() + dias * DIA), e.id); };
  const comPrevia = (n) => { db.prepare("insert or ignore into Modelo(id,nome,slug,html,atualizadoEm) values('mod','M','m','<html><body>{{nome}}</body></html>',?)").run(noBanco(0)); db.prepare("insert into Previa(id,slug,modeloId,negocioId,criadoEm,expiraEm) values(?,?,'mod',?,?,?)").run(`p${n.id}`, `s${n.id}`, n.id, noBanco(9 * DIA), noBanco(-DIA)); return n; };
  const parado = async (dias = 4) => { const n = comPrevia(await contatado()); envelhecer(n, dias); return n; };
  const naFila = async (n) => (await api("GET", "/regua")).fila.find((i) => i.negocioId === n.id);
  const toques = (n) => db.prepare("select * from Toque where negocioId=? order by criadoEm").all(n.id);
  await prova("régua desligada: a simulação mostra o passo, e nada sai", async () => {
    desligar();
    const n = await parado();
    const i = await naFila(n);
    assert.deepEqual([i.estado, i.sequencia, i.passo], ["AGENDADA", "SEM_RESPOSTA", 1]);
    await dorme(3000);
    assert.equal(para(n).length, 1);
    assert.equal(db.prepare("select count(*) c from Toque").get().c, 0);
  });
  await prova("dia 3: sai uma mensagem só, com os dados do envio e a prévia renovada", async () => {
    const n = (await api("GET", "/regua")).fila.map((i) => ({ id: i.negocioId }))[0];
    n.whatsapp = (await ficha(n)).whatsapp;
    regua();
    assert.ok(await ate(() => para(n).length === 2), "não enviou");
    await dorme(3000);
    assert.equal(para(n).length, 2, "enviou de novo");
    const [t] = toques(n);
    assert.equal(t.status, "ENVIADO"); assert.ok(["A", "B"].includes(t.versao)); assert.equal(t.ramo, "outros"); assert.ok(t.hora >= 0 && t.eventoId && t.mensagemId);
    assert.match(para(n)[1], /exemplo de página/); assert.doesNotMatch(para(n)[1], /[[\]]/);
    assert.ok(new Date(db.prepare("select expiraEm from Previa where negocioId=?").get(n.id).expiraEm) > new Date(Date.now() + 7 * DIA), "mandaria link vencido");
    assert.equal((await naFila(n)).passo, 2);
    desligar();
  });
  await prova("já recebeu o link: o primeiro toque só pergunta, sem repetir e sem contar para A ou B", async () => {
    const n = await parado();
    db.prepare("update Evento set texto=texto||? where negocioId=? and tipo='MENSAGEM_ENVIADA'").run(` https://garimpo.exemplo.com.br/p/s${n.id}`, n.id);
    regua();
    assert.ok(await ate(() => para(n).length === 2), "não enviou");
    desligar();
    assert.match(para(n)[1], /exemplo de página/); assert.doesNotMatch(para(n)[1], /https?:|[[\]]/);
    const [t] = toques(n);
    assert.deepEqual([t.sequencia, t.passo, t.status, t.mensagemId, t.versao], ["SEM_RESPOSTA", 1, "ENVIADO", null, null]);
  });
  await prova("intervalo: de 4 na vez sai 1", async () => {
    const ns = await Promise.all([parado(), parado(), parado(), parado()]);
    regua({ intervaloMinSeg: 600, intervaloMaxSeg: 600 });
    await ate(() => ns.some((n) => para(n).length === 2));
    await dorme(3000);
    assert.equal(ns.filter((n) => para(n).length === 2).length, 1);
    desligar();
    for (const n of ns) await api("POST", `/regua/${n.id}`, { acao: "pausar" });
  });
  await prova("dois relógios ao mesmo tempo: cada um recebe uma vez", async () => {
    const ns = await Promise.all([parado(), parado(), parado()]);
    const outro = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(APP + 5)], { env, stdio: "ignore" });
    try {
      assert.ok(await ate(() => fetch(`http://127.0.0.1:${APP + 5}/entrar`, { redirect: "manual" }).catch(() => null)), "o segundo não subiu");
      regua();
      assert.ok(await ate(() => ns.every((n) => para(n).length >= 2), 20_000), "não enviou a todos");
      await dorme(3000);
      assert.deepEqual(ns.map((n) => para(n).length), [2, 2, 2]);
    } finally { outro.kill("SIGKILL"); desligar(); }
  });
  await prova("resposta que chega durante o envio cancela o passo", async () => {
    const n = await parado();
    // Sem o destino guardado, a consulta do número abre uma janela antes da última conferência.
    db.prepare("update Negocio set whatsappJid=null where id=?").run(n.id);
    let soltar; const espera = new Promise((r) => (soltar = r)); const chegou = new Promise((r) => (naConsulta = async () => { r(); await espera; }));
    regua();
    await chegou;
    await chega(n.whatsapp, "oi, me explica melhor como funciona");
    naConsulta = null; soltar();
    await dorme(2500);
    assert.equal(para(n).length, 1);
    assert.equal(toques(n).length, 0);
    assert.equal((await naFila(n)).estado, "VOCE");
    desligar();
  });
  await prova("resposta que chega com a mensagem já saindo fica sem resposta nossa, e a régua para", async () => {
    const n = await parado();
    regua();
    assert.ok(await ate(() => db.prepare("select 1 from Envio where negocioId=? and status='PENDENTE'").get(n.id)), "não começou");
    await chega(n.whatsapp, "quanto custa?");
    assert.ok(await ate(() => toques(n)[0]?.status === "ENVIADO"), "não enviou");
    assert.equal((await naFila(n)).estado, "VOCE");
    desligar();
  });
  await prova("app que caiu no meio do envio: o que saiu vale, o que não saiu volta, a dúvida pausa", async () => {
    const [saiuJa, naoSaiu, duvida] = [await parado(), await parado(), await parado()];
    regua({ proximoToqueEm: new Date(Date.now() + DIA).toISOString() });
    const env2 = (n, s) => db.prepare("insert into Envio(id,negocioId,automatico,primeira,resposta,status,criadoEm) values(?,?,1,0,0,?,?)").run(`q${n.id}`, n.id, s, noBanco(9 * 60_000));
    env2(saiuJa, "ENVIADO"); env2(duvida, "PENDENTE");
    for (const n of [saiuJa, naoSaiu, duvida]) db.prepare("insert into Toque(id,negocioId,sequencia,passo,ciclo,ramo,hora,status,criadoEm) values(?,?,'SEM_RESPOSTA',1,'0','outros',10,'PENDENTE',?)").run(`t${n.id}`, n.id, noBanco(10 * 60_000));
    assert.ok(await ate(() => toques(duvida)[0].status === "INCERTO" && toques(saiuJa)[0].status === "ENVIADO" && !toques(naoSaiu).length), "não acertou");
    await dorme(300);
    assert.equal((await naFila(duvida)).estado, "PAUSADA");
    desligar();
    for (const n of [saiuJa, naoSaiu, duvida]) await api("POST", `/regua/${n.id}`, { acao: "pausar" });
  });
  await prova("limite por dia vale para a régua mesmo com a trava desligada", async () => {
    const n = await parado();
    await api("PUT", "/travas", { id: "limiteDia", valor: 1 });
    await api("PUT", "/travas", { id: "limiteDia", ligado: false });
    regua();
    await dorme(3000);
    assert.equal(para(n).length, 1);
    desligar();
    await api("PUT", "/travas", { id: "limiteDia", ligado: true, valor: 500 });
    await api("POST", `/regua/${n.id}`, { acao: "pausar" });
  });
  await prova("revisão: nada sai sem o sim, e o texto aprovado é o que sai", async () => {
    const n = await parado();
    const antes = avisos().length;
    regua({ revisar: 500 });
    const linha = () => db.prepare("select * from Regua where negocioId=?").get(n.id);
    assert.ok(await ate(() => linha()?.estado === "REVISAO"), "não pôs em revisão");
    await dorme(2500);
    assert.equal(para(n).length, 1);
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou o dono");
    db.prepare("update Regua set estado='APROVADA', texto='Texto aprovado' where negocioId=?").run(n.id);
    assert.ok(await ate(() => para(n).length === 2), "não saiu depois do sim");
    assert.equal(para(n)[1], "Texto aprovado");
    desligar();
  });
  await prova("texto aprovado que não saiu agora continua aprovado", async () => {
    const n = await parado();
    regua({ revisar: 500 });
    const linha = () => db.prepare("select * from Regua where negocioId=?").get(n.id);
    assert.ok(await ate(() => linha()?.estado === "REVISAO"));
    db.prepare("update Regua set estado='APROVADA', texto='Editado', adiadaAte=? where negocioId=?").run(noBanco(-3_600_000), n.id);
    await dorme(2500);
    assert.deepEqual([linha().estado, linha().texto], ["APROVADA", "Editado"]);
    desligar();
    await api("POST", `/regua/${n.id}`, { acao: "pausar" });
  });
  await prova("o texto usa o nome da página, também no que já esperava revisão", async () => {
    const n = await parado();
    db.prepare("update Previa set valores=? where negocioId=?").run(JSON.stringify({ nome: "Casa Azul" }), n.id);
    regua({ revisar: 999 });
    const texto = () => db.prepare("select texto from Regua where negocioId=? and estado='REVISAO'").get(n.id)?.texto;
    assert.ok(await ate(() => texto()?.includes("Casa Azul")), "não usou o nome da página");
    const { nome } = db.prepare("select nome from Negocio where id=?").get(n.id);
    db.prepare("update Regua set texto=? where negocioId=?").run(`Oi! Viu o exemplo da ${nome}?`, n.id);
    assert.ok(await ate(() => texto() === "Oi! Viu o exemplo da Casa Azul?"), "não trocou o que esperava");
    desligar();
    await api("POST", `/regua/${n.id}`, { acao: "pausar" });
  });
  await prova("viu a prévia passa na frente; sem prévia, para e explica", async () => {
    const [comum, viu] = [await parado(), await parado()];
    const sem = await contatado(); envelhecer(sem, 4);
    for (const [id, tipo, valor, dias] of [["e1", "SAIU", 3, 3], ["e2", "SAIU", 45, 2]]) db.prepare("insert into EventoPrevia(id,previaId,sessao,tipo,valor,criadoEm) values(?,?,'s',?,?,?)").run(id, `p${viu.id}`, tipo, valor, noBanco(dias * DIA));
    assert.equal((await naFila(viu)).sequencia, "VIU_PREVIA");
    regua();
    assert.ok(await ate(() => para(comum).length === 2 && para(viu).length === 2), "não enviou");
    const ordem = saiu.map((s) => s.para);
    assert.ok(ordem.lastIndexOf(viu.whatsapp) < ordem.lastIndexOf(comum.whatsapp), "ordem errada");
    assert.ok(await ate(async () => (await naFila(sem)).estado === "PAUSADA"));
    assert.equal(para(sem).length, 1);
    desligar();
  });
  await prova("pular, pausar e devolver", async () => {
    const n = await parado();
    assert.equal((await api("POST", `/regua/${n.id}`, { acao: "pular" })).status, 200);
    assert.equal((await naFila(n)).passo, 2);
    await api("POST", `/regua/${n.id}`, { acao: "pausar" });
    assert.equal((await naFila(n)).estado, "PAUSADA");
    await api("POST", `/regua/${n.id}`, { acao: "devolver" });
    assert.equal((await naFila(n)).estado, "AGENDADA");
  });
  await prova("envio sem confirmação não se repete: o negócio fica pausado", async () => {
    const n = await parado();
    modo = "sem_confirmacao";
    regua();
    assert.ok(await ate(async () => (await naFila(n)).estado === "PAUSADA"), "não pausou");
    modo = "normal";
    await dorme(3000);
    assert.equal(para(n).length, 2);
    desligar();
  });
  await prova("7 dias depois do encerramento, sem resposta: descartado", async () => {
    const n = await parado(20);
    db.prepare("insert into Toque(id,negocioId,sequencia,passo,ciclo,ramo,hora,status,criadoEm) values('fim',?,'SEM_RESPOSTA',2,'0','outros',10,'ENVIADO',?)").run(n.id, noBanco(8 * DIA));
    regua();
    assert.ok(await ate(async () => (await ficha(n)).etapa === "DESCARTADO"), "não descartou");
    db.prepare("update Negocio set etapa='CONTATADO' where id=?").run(n.id);
    await dorme(2500);
    assert.equal((await ficha(n)).etapa, "CONTATADO", "descartou de novo");
    assert.equal(para(n).length, 1);
    desligar();
  });
  await prova("contatos novos têm teto quando a régua está ligada", async () => {
    regua({ novosPct: 1, proximoToqueEm: new Date(Date.now() + DIA).toISOString() });
    assert.equal((await enviar(await novo())).erro, "limite_novos");
    desligar();
  });
  await prova("a API muda só o teto de contatos novos", async () => {
    regua({ novosPct: 1, proximoToqueEm: new Date(Date.now() + DIA).toISOString() });
    const guardado = () => JSON.parse(db.prepare("select valor from Config where chave='regua'").get().valor);
    const antes = guardado();
    for (const ruim of [{ novosPct: 101 }, { novosPct: -1 }, { novosPct: "100" }, {}, { novosPct: 100, ligada: false }, { revisar: 0 }]) assert.ok((await api("PATCH", "/regua", ruim)).erro, JSON.stringify(ruim));
    assert.deepEqual(guardado(), antes);
    assert.equal((await api("PATCH", "/regua", { novosPct: 100 })).regua.novosPct, 100);
    const depois = guardado();
    // O que faltava ganha o padrão; o que já estava gravado fica igual.
    for (const k of Object.keys(antes)) assert.deepEqual(depois[k], k === "novosPct" ? 100 : antes[k], k);
    assert.notEqual((await enviar(await novo())).erro, "limite_novos");
    desligar();
  });
  await prova("pedidos demais para parar: a régua se desliga e avisa", async () => {
    const n = await parado();
    const antes = avisos().length;
    for (let i = 0; i < 25; i++) { db.prepare("insert into Envio(id,negocioId,automatico,primeira,resposta,status,criadoEm) values(?,?,1,1,0,'ENVIADO',?)").run(`x${i}`, `x${i}`, noBanco(DIA)); if (i < 4) db.prepare("insert into PediuParar(chave,origem,criadoEm) values(?,'conversa',?)").run(`x${i}`, noBanco(DIA)); }
    regua();
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou");
    const c = (await api("GET", "/regua")).regua;
    assert.equal(c.ligada, false); assert.match(c.parada.motivo, /pediram para parar/);
    assert.equal(para(n).length, 1);
  });

  // ---------------------------------------------------------------- venda
  parte = "venda";
  if (!PARTE || PARTE === "venda") {
    config("ativo.ia", "compativel");
    await api("PUT", "/conversas/ia", { modo: "automatico" });
    await api("PUT", "/travas", { id: "horario", ligado: true, inicio: "00:00", fim: "23:59", dias: [0, 1, 2, 3, 4, 5, 6] });
    await api("PUT", "/travas", { id: "iaPorConversa", ligado: false });
    config("integracao.checkout.pix_manual", { chave: "pix@exemplo.com", nome: "LOJA", cidade: "CUIABA" });
    config("ativo.checkout", "pix_manual");
  }
  const ofertas = (n) => db.prepare("select degrau, valor, validaAte, origem from Oferta where negocioId=? order by degrau").all(n.id);
  const cobrancas = (n) => db.prepare("select * from Cobranca where negocioId=? order by criadoEm").all(n.id);
  const notas = (n) => db.prepare("select texto from Evento where negocioId=? and tipo='NOTA'").all(n.id).map((e) => e.texto).join("\n");
  /** A pessoa escreve e a IA responde com `r`. Devolve a mensagem que saiu, se saiu. */
  const conversa = async (n, texto, r, sai = true) => {
    resposta = r;
    envelhecer(n, 0.001); // mais de 1 minuto: não parece robô
    const antes = para(n).length;
    pedidosIa = [];
    await chega(n.whatsapp, texto);
    if (sai) assert.ok(await ate(() => para(n).length > antes), `a IA não respondeu a "${texto}"`);
    else { assert.ok(await ate(() => pedidosIa.length > 0)); await dorme(2500); assert.equal(para(n).length, antes, "não devia sair"); }
    await dorme(300);
    return para(n).at(-1);
  };
  const diz = (mensagem, x = {}) => ({ acao: "responder", mensagem, ...x });
  const comProposta = async () => { const n = await contatado(); await conversa(n, "quanto custa?", diz("O site fica em R$ 1.200, no ar em até 7 dias. Quer seguir?")); return n; };
  await prova("a mensagem com o preço cria a proposta, uma vez só", async () => {
    const n = await comProposta();
    assert.deepEqual(ofertas(n).map((o) => [o.degrau, o.valor, o.validaAte, o.origem]), [[0, 120000, null, "IA"]]);
    await conversa(n, "quanto mesmo?", diz("R$ 1.200, no Pix."));
    assert.equal(ofertas(n).length, 1);
    assert.deepEqual((await api("GET", `/negocios/${n.id}`)).preco.proximo.valor, 100000);
  });
  await prova("a IA não pula degrau: R$ 800 volta para ser reescrito, e R$ 1.000 sai com prazo", async () => {
    const n = await comProposta();
    let v = 0;
    const t = await conversa(n, "achei caro", () => (v++ ? diz("Consigo R$ 1.000 à vista. Fechamos?", { objecao: "preco" }) : diz("Faço por R$ 800.", { objecao: "preco" })));
    assert.match(t, /R\$ 1\.000.*vale até \d\d\/\d\d às \d+h/);
    assert.ok(!para(n).some((x) => x.includes("800")));
    const [, o] = ofertas(n);
    const horas = (new Date(o.validaAte) - Date.now()) / 3_600_000;
    assert.ok(horas >= 47.9 && horas <= 49, String(horas));
    assert.match(pedidosIa[0], /R\$ 1\.000/); assert.doesNotMatch(pedidosIa[0], /R\$ 800|R\$ 600/);
  });
  await prova("desconto sem objeção de preço, porcentagem e valor inventado não saem; o dono é avisado", async () => {
    for (const r of [diz("Faço por R$ 1.000 para você."), diz("Só hoje, 60% off!"), diz("Fecho em quinhentos reais.", { objecao: "preco" })]) {
      const n = await comProposta();
      const antes = avisos().length;
      await conversa(n, "me conta mais", r, false);
      assert.equal(ofertas(n).length, 1);
      assert.match(notas(n), /IA desistiu/);
      assert.ok(await ate(() => avisos().length > antes), "não avisou");
    }
  });
  await prova("agente pela API segue a mesma escada; dois descontos ao mesmo tempo dão um só", async () => {
    const n = await comProposta();
    const manda = (texto) => api("POST", "/conversas/enviar", { negocioId: n.id, texto });
    for (const t of ["Fica por R$ 599", "Fica por R$ 1.000", "50% de desconto"]) assert.equal((await manda(t)).erro, "preco", t);
    await conversa(n, "tá caro", { acao: "aguardar" }, false);
    const rs = await Promise.all([manda("Fica por R$ 1.000"), manda("Fica por R$ 1.000")]);
    assert.equal(rs.filter((r) => r.status === 200).length, 1, JSON.stringify(rs.map((r) => r.erro)));
    assert.equal(ofertas(n).length, 2);
    assert.equal((await api("POST", "/cobrancas", { titulo: "Site", valor: 80000, negocioId: n.id })).erro, "preco");
    const pix = await Promise.all([1, 2, 3].map(() => api("POST", "/cobrancas", { titulo: "Site", valor: 100000, negocioId: n.id })));
    assert.deepEqual(pix.map((r) => r.status), [201, 201, 201]);
    assert.equal(cobrancas(n).length, 1, "duplicou o Pix");
  });
  await prova("quer fechar: sai um Pix no valor em vigor, que vence com a oferta; vencida, volta ao cheio", async () => {
    const n = await comProposta();
    await conversa(n, "tá caro", diz("Consigo R$ 1.000 à vista até [data e hora].", { objecao: "preco" }));
    const antes = avisos().length;
    const t = await conversa(n, "fechado, manda o pix", { acao: "cobrar", mensagem: "Combinado! Segue o link." });
    const [c] = cobrancas(n);
    assert.equal(c.valor, 100000); assert.equal(c.expiraEm, ofertas(n)[1].validaAte);
    assert.ok(t.includes(`/pagar/${c.token}`) && !/\[/.test(t), t);
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou o dono");
    await conversa(n, "manda de novo?", { acao: "cobrar", mensagem: "Claro." });
    assert.equal(cobrancas(n).length, 1, "duplicou o Pix");
    db.prepare("update Oferta set validaAte=? where negocioId=? and degrau=1").run(noBanco(60_000), n.id);
    let v = 0;
    const aviso = await conversa(n, "agora vai, manda", () => (v++ ? diz("O prazo do desconto passou, e agora fica em R$ 1.200. Seguimos?") : { acao: "cobrar", mensagem: "Segue." }));
    assert.match(aviso, /1\.200/); assert.equal(cobrancas(n).length, 1, "cobrou outro valor sem avisar");
    const segundo = await conversa(n, "tá, pode mandar", { acao: "cobrar", mensagem: "Combinado, R$ 1.200." });
    assert.match(segundo, /Valor: R\$ 1\.200/);
    assert.deepEqual(cobrancas(n).map((x) => [x.valor, x.status]), [[100000, "SUBSTITUIDA"], [120000, "ABERTA"]]);
    // A pessoa pagou o link antigo: o dinheiro entrou, então vale, e o outro link sai do ar.
    assert.equal((await api("PATCH", `/cobrancas/${c.id}`, { status: "PAGA" })).cobranca.status, "PAGA");
    assert.deepEqual(cobrancas(n).map((x) => x.status), ["PAGA", "SUBSTITUIDA"]);
    assert.equal((await ficha(n)).etapa, "FECHADO");
  });
  await prova("Pix: sem o seu Não caiu nada sai; com ele, uma ajuda; venceu, avisa e fica com você", async () => {
    const n = await comProposta();
    await conversa(n, "fechado", { acao: "cobrar", mensagem: "Segue o link." });
    // Dois dias inteiros: a ajuda foi ontem e o lembrete é amanhã, a qualquer hora em que o teste rode.
    envelhecer(n, 2);
    db.prepare("update Cobranca set criadoEm=?, perguntas=9 where negocioId=?").run(noBanco(2 * DIA), n.id);
    const antes = para(n).length;
    regua();
    await dorme(3000);
    assert.equal(para(n).length, antes, "cobrou sem confirmação");
    assert.equal((await naFila(n)).estado, "ESPERA");
    db.prepare("update Cobranca set naoCaiuEm=? where negocioId=?").run(noBanco(0), n.id);
    assert.ok(await ate(() => para(n).length === antes + 1), "não ajudou");
    await dorme(2500);
    assert.equal(para(n).length, antes + 1);
    assert.equal(toques(n)[0].sequencia, "PIX");
    desligar();
    const av = avisos().length;
    db.prepare("update Cobranca set expiraEm=? where negocioId=?").run(noBanco(60_000), n.id);
    assert.ok(await ate(() => cobrancas(n)[0].status === "EXPIRADA" && avisos().length === av + 1), "não avisou o vencimento");
    assert.equal((await naFila(n)).estado, "VOCE");
  });
  await prova("a terceira resposta à mesma objeção não sai", async () => {
    const n = await comProposta();
    for (let i = 0; i < 2; i++) await conversa(n, "vou pensar", diz("Ficou algum ponto em aberto?", { objecao: "pensar" }));
    let v = 0;
    const t = await conversa(n, "ainda vou pensar", () => (v++ ? { acao: "retomar", em: daqui(5), mensagem: "Combinado, te chamo depois." } : diz("Mas pensa em quê?", { objecao: "pensar" })));
    assert.equal(t, "Combinado, te chamo depois.");
    assert.ok((await ficha(n)).retomarEm);
  });
  await prova("me chama na quinta: agenda, suspende a régua e retoma no dia", async () => {
    const n = await comProposta();
    await conversa(n, "agora não, me chama outro dia", { acao: "retomar", em: daqui(9), mensagem: "Combinado!" });
    const marcada = (await ficha(n)).retomarEm;
    assert.ok(new Date(marcada) > new Date(Date.now() + 7 * DIA));
    for (const t of ["ok, obrigado", "certo, e vocês atendem sábado?"]) { await conversa(n, t, { acao: "aguardar" }, false); assert.equal((await ficha(n)).retomarEm, marcada, `"${t}" apagou a data`); }
    envelhecer(n, 5);
    assert.equal((await naFila(n)).estado, "ESPERA");
    resposta = diz("Oi! Ficamos de falar hoje. Seguimos com a página?");
    pedidosIa = [];
    const antes = para(n).length;
    venceu(n);
    assert.ok(await ate(() => para(n).length === antes + 1), "não retomou");
    assert.match(pedidosIa[0], /CHEGOU O DIA QUE A PESSOA PEDIU/); assert.doesNotMatch(pedidosIa[0], /ATENDIMENTO AUTOMÁTICO, NÃO/);
    await dorme(2000);
    assert.equal((await ficha(n)).retomarEm, null);
  });
  await prova("agora não, sem data: oito semanas; data que não serve volta para a IA", async () => {
    const n = await comProposta();
    let v = 0;
    const t = await conversa(n, "me chama hoje mais tarde", () => (v++ ? { acao: "retomar", mensagem: "Combinado!" } : { acao: "retomar", em: "2020-01-01", mensagem: "Te chamo hoje." }));
    assert.equal(t, "Combinado!"); assert.equal(v, 2);
    const dias = (new Date((await ficha(n)).retomarEm) - Date.now()) / DIA;
    assert.ok(dias > 54 && dias < 59, String(dias));
  });
  await prova("modo rascunho: quem recusou sai na hora, sem esperar a aprovação", async () => {
    const n = await comProposta();
    await api("PUT", "/conversas/ia", { modo: "rascunho" });
    await conversa(n, "não vou querer", { acao: "encerrar", mensagem: "Sem problema!" }, false);
    await api("PUT", "/conversas/ia", { modo: "automatico" });
    assert.ok(await ate(async () => (await ficha(n)).etapa === "DESCARTADO"));
  });
  await prova("recusou: encerra e um ok não reabre; número errado não recebe mais nada", async () => {
    const n = await comProposta();
    await conversa(n, "não vou querer", { acao: "encerrar", mensagem: "Sem problema, obrigado!" });
    assert.ok(await ate(async () => (await ficha(n)).etapa === "DESCARTADO"));
    await chega(n.whatsapp, "ok");
    await dorme(1500);
    assert.equal((await ficha(n)).etapa, "DESCARTADO");
    assert.equal(await naFila(n), undefined);
    const e = await contatado();
    await conversa(e, "não é da loja, esse número é meu", { acao: "encerrar", mensagem: "Desculpe o engano!", numeroErrado: true });
    assert.ok(await ate(async () => (await enviar(e)).erro === "pediu_parar"));
  });
  await prova("régua: a primeira oferta sai uma vez, com valor e prazo, e entra na escada", async () => {
    const n = await comProposta();
    envelhecer(n, 4);
    db.prepare("update Oferta set criadoEm=? where negocioId=?").run(noBanco(4 * DIA), n.id);
    assert.deepEqual([(await naFila(n)).sequencia, (await naFila(n)).passo], ["PROPOSTA", 1]);
    await api("POST", `/regua/${n.id}`, { acao: "pular" });
    assert.equal((await naFila(n)).passo, 2);
    const antes = para(n).length;
    regua();
    assert.ok(await ate(() => para(n).length === antes + 1), "não enviou");
    await dorme(2500);
    assert.equal(para(n).length, antes + 1);
    assert.match(para(n).at(-1), /R\$ 1\.000/); assert.match(para(n).at(-1), /\d\d\/\d\d às \d+h/); assert.doesNotMatch(para(n).at(-1), /[[\]]/);
    assert.deepEqual(ofertas(n).map((o) => [o.degrau, o.origem]), [[0, "IA"], [1, "REGUA"]]);
    desligar();
  });
  await prova("reconquista: uma vez, 60 dias depois, e sem prometer exemplo atualizado", async () => {
    const n = await contatado();
    await conversa(n, "o que vocês fazem?", diz("Fazemos páginas. Quer ver um exemplo?"));
    envelhecer(n, 66);
    assert.equal((await naFila(n)).sequencia, "RECONQUISTA");
    const antes = para(n).length;
    regua();
    assert.ok(await ate(() => para(n).length === antes + 1), "não enviou");
    await dorme(2500);
    assert.equal(para(n).length, antes + 1);
    assert.match(para(n).at(-1), /chegaram a resolver/);
    desligar();
  });
  await prova("preço que você diz pelo celular entra na conta", async () => {
    const n = await comProposta();
    const r = await fetch(`http://127.0.0.1:${APP}/api/whatsapp/baileys`, { method: "POST", headers: { "x-whatsapp-token": "tok" }, body: JSON.stringify({ id: `r${++seq}`, jid: `${n.whatsapp}@s.whatsapp.net`, telefone: n.whatsapp, deMim: true, texto: "Pra você faço por R$ 900", em: new Date().toISOString() }) });
    assert.equal(r.status, 200);
    const { vigente } = (await api("GET", `/negocios/${n.id}`)).preco;
    assert.deepEqual([vigente.valor, vigente.validaAte], [90000, null]);
  });
  // ---------------------------------------------------------------- painel de vendas
  parte = "vendas";
  await prova("painel de vendas: robô e teste não contam, e cada total bate com a lista dele", async () => {
    let k = 0;
    const evento = (n, tipo, texto, dias, x = {}) => { const o = { id: `pv${++k}`, negocioId: n, agente: "CONVERSA", tipo, texto, criadoEm: noBanco(dias * DIA), ...x }; db.prepare(`insert into Evento(${Object.keys(o)}) values(${Object.keys(o).map(() => "?")})`).run(...Object.values(o)); };
    const novo = (id, x = {}) => { const o = { id, nome: id, categoria: "Vendas de teste", cidade: "Vendópolis", etapa: "CONTATADO", criadoEm: noBanco(9 * DIA), atualizadoEm: noBanco(0), ...x }; db.prepare(`insert into Negocio(${Object.keys(o)}) values(${Object.keys(o).map(() => "?")})`).run(...Object.values(o)); evento(id, "MENSAGEM_ENVIADA", "oi", 5); };
    for (const id of ["pv-mudo", "pv-robo", "pv-parou", "pv-gente", "pv-pagou"]) novo(id);
    novo("pv-teste", { whatsapp: DONO });
    db.prepare("insert into Config(chave,valor,atualizadoEm) values('conversa',?,?) on conflict(chave) do update set valor=json_set(valor,'$.numerosTeste',json(?))").run(JSON.stringify({ numerosTeste: [DONO.slice(2)] }), noBanco(0), JSON.stringify([DONO.slice(2)]));
    evento("pv-robo", "RESPOSTA_RECEBIDA", "Digite 1", 4, { automatica: 1 });
    evento("pv-parou", "RESPOSTA_RECEBIDA", "pare", 4); evento("pv-parou", "NOTA", "Pediu para não receber mais mensagens. Conversa parada.", 3.99);
    evento("pv-gente", "RESPOSTA_RECEBIDA", "quero ver", 4);
    db.prepare("insert into Cobranca(id,token,titulo,valor,provedor,status,negocioId,criadoEm,pagaEm,expiraEm) values('pv','pv','Site',90000,'pix_manual','PAGA','pv-pagou',?,?,?)").run(noBanco(1 * DIA), noBanco(1 * DIA), noBanco(-DIA));
    const q = "/vendas?p=4sem&cidade=vendopolis";
    const v = await api("GET", q);
    const c = v.contas;
    assert.deepEqual([c.contatados, c.responderam, c.proposta, c.pagaram, c.pararam, c.descontoMedio, v.recebidos.valor], [5, 2, 1, 1, 1, 0.25, 90000]);
    for (const l of ["contatados", "link", "viram", "responderam", "proposta", "pagaram", "pararam", "desconto", "ligacoes"]) assert.equal((await api("GET", `${q}&lista=${l}`)).lista.length, c[l], l);
    for (const corte of ["ramo", "cidade", "semana", "faixa"]) assert.equal((await api("GET", `${q}&por=${corte}`)).por.grupos.reduce((s, g) => s + g.contas.contatados, 0), 5, corte);
    db.prepare("update Config set valor=json_set(valor,'$.numerosTeste',json(?)) where chave='conversa'").run("[]");
  });
  await prova("aviso antigo gravado como gente é remarcado uma vez, sem disparar a IA", async () => {
    const aviso = "Olá! O escritório estará em recesso de 17/12/2026 a 11/01/2027. Durante esse período, não entraremos em contato com nossos clientes. Fique atento a golpes. Retornaremos aos atendimentos em 12/01/2027.";
    db.prepare("insert into Evento(id,negocioId,agente,tipo,texto,criadoEm) values('pv-antigo','pv-mudo','CONVERSA','RESPOSTA_RECEBIDA',?,?)").run(aviso, noBanco(3 * DIA));
    db.prepare("update Negocio set categoria='Advogado' where id='pv-mudo'").run();
    const saidas = () => db.prepare("select count(*) c from Evento where tipo='MENSAGEM_ENVIADA'").get().c;
    const automaticas = (id) => db.prepare("select automatica a from Evento where id=?").get(id).a;
    const antes = saidas();
    assert.equal((await api("GET", "/vendas?p=4sem&cidade=vendopolis")).contas.responderam, 3, "antes da correção");
    db.prepare("delete from Config where chave='robosAntigosCorrigidos:3'").run();
    app.kill("SIGKILL"); await dorme(500); await subir();
    assert.ok(await ate(() => automaticas("pv-antigo") === 1), "não remarcou");
    await dorme(1500);
    assert.equal(saidas(), antes);
    assert.equal(db.prepare("select automatica a from Evento where negocioId='pv-gente' and tipo='RESPOSTA_RECEBIDA'").get().a, 0);
    assert.equal(db.prepare("select retomarEm r from Negocio where id='pv-mudo'").get().r, null);
    assert.equal((await api("GET", "/vendas?p=4sem&cidade=vendopolis")).contas.responderam, 2);
    const { grupos } = (await api("GET", "/vendas?p=4sem&cidade=vendopolis&por=ramo")).por;
    assert.equal(grupos.find((g) => g.nome === "Advogados")?.contas.contatados, 1);
  });
  await prova("venda fechada à mão: acertar o valor não muda a data, e o Pix da mesma venda não dobra", async () => {
    await api("POST", "/negocios/pv-gente/etapa", { etapa: "FECHADO", valorFechado: 100000 });
    const ficha = () => db.prepare("select etapaEm, valorFechado from Negocio where id='pv-gente'").get();
    const antes = ficha(); await dorme(20);
    await api("POST", "/negocios/pv-gente/etapa", { etapa: "FECHADO", valorFechado: 110000 });
    assert.deepEqual([ficha().etapaEm, ficha().valorFechado], [antes.etapaEm, 110000]);
    assert.equal((await api("GET", "/vendas?p=4sem&cidade=vendopolis")).recebidos.valor, 200000);
    db.prepare("insert into Cobranca(id,token,titulo,valor,provedor,status,negocioId,criadoEm,expiraEm) values('pv2','pv2','Site',110000,'pix_manual','ABERTA','pv-gente',?,?)").run(noBanco(0), noBanco(-DIA));
    await api("PATCH", "/cobrancas/pv2", { status: "PAGA" });
    assert.equal(ficha().valorFechado, 110000);
    assert.equal((await api("GET", "/vendas?p=4sem&cidade=vendopolis")).recebidos.valor, 200000);
  });
  await prova("sem login, nenhuma página do painel entrega dados", async () => {
    const segmentos = (await import("node:fs")).globSync("src/app/(painel)/**/page.tsx").map((f) => f.split("(painel)")[1].slice(1, -"/page.tsx".length).replace(/\\/g, "/"));
    assert.ok(segmentos.length > 20);
    // Como o navegador pede quando o layout já está aberto: só a página é executada, sem o login do layout.
    const arvore = encodeURIComponent(JSON.stringify(["", { children: ["(painel)", { children: ["outra", {}] }] }]));
    for (const s of segmentos) {
      const caminho = s.replace("[id]", "pv-pagou").replace("[slug]", "abertura");
      const r = await fetch(`http://localhost:${APP}/${caminho}?p=tudo&lista=contatados`, { headers: { rsc: "1", "next-router-state-tree": arvore } });
      assert.match(await r.text(), /NEXT_REDIRECT;[^"]*\/(entrar|instalar)/, `/${s} abriu sem login`);
    }
  });
  await prova("ligação atendida para a régua do negócio; a não atendida só conta", async () => {
    await api("POST", "/negocios/pv-mudo/ligacoes", { atendeu: false });
    assert.equal(db.prepare("select count(*) c from Regua where negocioId='pv-mudo' and estado='PAUSADA'").get().c, 0);
    await api("POST", "/negocios/pv-mudo/ligacoes", { atendeu: true, texto: "Vai pensar" });
    assert.equal(db.prepare("select estado from Regua where negocioId='pv-mudo'").get().estado, "PAUSADA");
    const { contas } = await api("GET", "/vendas?cidade=vendopolis");
    assert.deepEqual([contas.totalLigacoes, contas.atendidas, contas.ligacoes], [2, 1, 1]);
    assert.match(db.prepare("select texto from Evento where negocioId='pv-mudo' and tipo='LIGACAO' order by criadoEm desc").get().texto, /atendida\. Vai pensar/);
  });

  // ---------------------------------------------------------------- textos que aprendem
  parte = "textos";
  if (!PARTE || PARTE === "textos") {
    config("ativo.ia", "compativel");
    await api("PUT", "/conversas/ia", { modo: "desligado" });
    await api("PUT", "/avisos", { ligado: true, numero: DONO });
    await api("PUT", "/travas", { id: "horario", ligado: true, inicio: "00:00", fim: "23:59", dias: [0, 1, 2, 3, 4, 5, 6] });
  }
  const lugar = async (sequencia, passo, versao) => (await api("GET", "/regua/textos")).textos.find((t) => t.sequencia === sequencia && t.passo === passo).lugares.find((l) => l.versao === versao);
  const ativoDe = (sequencia, passo, versao) => db.prepare("select id, texto from MensagemRegua where sequencia=? and passo=? and versao=? and ativa=1").get(sequencia, passo, versao);
  /** Envios de 10 dias atrás com o que veio depois de cada um. */
  let velho = 0;
  const jaSairam = (sequencia, passo, versao, quantos, x = {}) => {
    const m = ativoDe(sequencia, passo, versao);
    for (let i = 0; i < quantos; i++) {
      const id = `v${++velho}`;
      db.prepare("insert into Negocio(id,nome,etapa,criadoEm,atualizadoEm) values(?,?,'DESCARTADO',?,?)").run(id, id, noBanco(20 * DIA), noBanco(0));
      db.prepare("insert into Toque(id,negocioId,sequencia,passo,ciclo,mensagemId,versao,ramo,hora,status,criadoEm) values(?,?,?,?,'0',?,?,'outros',10,'ENVIADO',?)").run(id, id, sequencia, passo, m.id, versao, noBanco(10 * DIA));
      const evento = (tipo, texto, automatica = 0) => db.prepare("insert into Evento(id,negocioId,agente,tipo,texto,automatica,criadoEm) values(?,?,'CONVERSA',?,?,?,?)").run(`${id}${tipo}${automatica}`, id, tipo, texto, automatica, noBanco(9 * DIA));
      if (i < (x.robos ?? 0)) evento("RESPOSTA_RECEBIDA", "Olá! Digite 1", 1);
      if (i < (x.respostas ?? 0)) evento("RESPOSTA_RECEBIDA", "quero ver");
      if (i < (x.paradas ?? 0)) evento("NOTA", "Pediu para não receber mais mensagens. Conversa parada.");
    }
    return m;
  };
  await prova("texto de fábrica corrigido entra no lugar do antigo só se ele nunca saiu", async () => {
    await api("GET", "/regua/textos");
    const antigo = "Quer que eu grave um áudio curto explicando como funcionaria na [negócio]?";
    const novo = ativoDe("SUMIU", 2, "B");
    const n = await contatado();
    db.prepare("update MensagemRegua set texto=? where id=?").run(antigo, novo.id);
    db.prepare("insert or replace into Regua(id,negocioId,estado,mensagemId,texto,atualizadoEm) values('rv',?,'APROVADA',?,?,?)").run(n.id, novo.id, antigo, noBanco(0));
    assert.equal((await lugar("SUMIU", 2, "B")).noAr.texto, novo.texto);
    assert.doesNotMatch(novo.texto, /áudio/);
    assert.deepEqual({ ...db.prepare("select estado, texto from Regua where id='rv'").get() }, { estado: "ATIVA", texto: null }); // O texto antigo já aprovado não sai.
    db.prepare("delete from Negocio where id=?").run(n.id);
  });
  await prova("resultado de cada versão: robô não conta, gente conta", async () => {
    await api("GET", "/regua/textos");
    jaSairam("SUMIU", 1, "A", 10, { robos: 5, respostas: 3 });
    const { placar } = (await lugar("SUMIU", 1, "A")).noAr;
    assert.deepEqual([placar.enviados, placar.maduros, placar.respostas, placar.paradas], [10, 10, 3, 0]);
  });
  await prova("20 envios e 2 pedidos para parar: a versão sai do ar, a IA sugere outra e nada dela é enviado", async () => {
    const a = jaSairam("SEM_RESPOSTA", 1, "A", 20, { paradas: 2 });
    resposta = "Oi! Montei uma página de exemplo para a [negócio]. Quer dar uma olhada?";
    const antes = avisos().length;
    const ns = await Promise.all([parado(), parado(), parado()]);
    regua();
    assert.ok(await ate(() => ns.every((n) => para(n).length === 2)), "não enviou");
    assert.equal(db.prepare("select situacao from MensagemRegua where id=?").get(a.id).situacao, "SUSPENSA");
    for (const n of ns) assert.equal(toques(n)[0].versao, "B");
    assert.ok(await ate(async () => (await lugar("SEM_RESPOSTA", 1, "A")).sugestao), "não sugeriu");
    const l = await lugar("SEM_RESPOSTA", 1, "A");
    assert.equal(l.noAr, null); assert.match(l.saiu.motivo, /2 de 20/); assert.equal(l.sugestao.texto, resposta);
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou"); assert.match(avisos().at(-1).texto, /saiu do ar[\s\S]*versão A[\s\S]*com o seu sim/);
    desligar();
  });
  await prova("as duas fora do ar: o passo espera, ninguém é pausado e os outros passos andam", async () => {
    resposta = { acao: "nada" };
    jaSairam("SEM_RESPOSTA", 1, "B", 40, { paradas: 9 });
    const preso = await parado();
    const segue = await parado(9);
    envelhecer(segue, 0);
    regua();
    assert.ok(await ate(() => para(segue).length === 2), "o passo 2 não saiu");
    await dorme(2500);
    assert.equal(para(preso).length, 1);
    assert.equal((await naFila(preso)).estado, "AGENDADA");
    assert.equal(await lugar("SEM_RESPOSTA", 1, "B").then((l) => l.noAr), null);
    // Textos de fábrica não voltam sozinhos.
    assert.equal(db.prepare("select count(*) c from MensagemRegua where sequencia='SEM_RESPOSTA' and passo=1 and ativa=1").get().c, 0);
    desligar();
    await api("POST", `/regua/${preso.id}`, { acao: "pausar" });
  });
  await prova("sobrou uma versão que não serve a este negócio: espera, sem pausar", async () => {
    resposta = { acao: "nada" };
    jaSairam("SUMIU", 2, "B", 20, { paradas: 2 }); // A que fica precisa do link da prévia.
    const n = await contatado();
    await chega(n.whatsapp, "quero sim, como funciona?"); await dorme(300);
    db.prepare("update Evento set automatica=0 where negocioId=?").run(n.id); // Resposta rápida demais parece robô.
    db.prepare("insert into Evento(id,negocioId,agente,tipo,texto,porIa,criadoEm) values(?,?,'IA','MENSAGEM_ENVIADA','Funciona assim',1,?)").run(`ia${n.id}`, n.id, noBanco(-1000));
    envelhecer(n, 7);
    const ciclo = db.prepare("select criadoEm from Evento where negocioId=? and tipo='RESPOSTA_RECEBIDA'").get(n.id).criadoEm;
    db.prepare("insert into Toque(id,negocioId,sequencia,passo,ciclo,ramo,hora,status,criadoEm) values(?,?,'SUMIU',1,?,'outros',10,'PULADO',?)").run(`t${n.id}`, n.id, new Date(ciclo).toISOString(), noBanco(5 * DIA));
    assert.equal((await naFila(n)).passo, 2);
    regua();
    const estado = () => db.prepare("select estado, adiadaAte, motivo from Regua where negocioId=?").get(n.id);
    assert.ok(await ate(() => estado()?.adiadaAte), `não esperou: ${JSON.stringify([await naFila(n), estado(), toques(n), para(n)])}`);
    assert.equal(estado().estado, "ATIVA"); assert.match(estado().motivo, /texto novo/);
    assert.equal((await naFila(n)).estado, "AGENDADA");
    desligar();
  });
  await prova("60 envios de cada: a que perde sai do ar e a melhor segue", async () => {
    resposta = "Fica R$ 500 no Pix, topa?"; // Preço escrito à mão: a sugestão não serve.
    jaSairam("SEM_RESPOSTA", 2, "A", 60, { respostas: 18 });
    const b = jaSairam("SEM_RESPOSTA", 2, "B", 60, { respostas: 2 });
    const n = await parado(9);
    regua();
    assert.ok(await ate(() => para(n).length === 2), "não enviou");
    assert.equal(toques(n)[0].versao, "A");
    const l = await lugar("SEM_RESPOSTA", 2, "B");
    assert.match(l.saiu.motivo, /3% de respostas em 60 envios, contra 30% da versão A/); assert.equal(l.sugestao, null);
    assert.equal(db.prepare("select situacao from MensagemRegua where id=?").get(b.id).situacao, "RETIRADA");
    desligar();
  });

  parte = "copias";
  const COPIAS = path.join(PASTA, "copias");
  const naPasta = () => (existsSync(COPIAS) ? readdirSync(COPIAS).sort() : []);
  const baixar = (arquivo, h = { authorization: `Bearer ${CHAVE}` }) => fetch(`http://127.0.0.1:${APP}/api/v1/copias/${arquivo}`, { headers: h });
  await prova("cópia do dia sai sozinha, uma só", async () => {
    assert.ok(await ate(() => naPasta().length === 1), "não saiu");
    await dorme(2500);
    assert.match(naPasta().join(), /^garimpo-\d{4}-\d\d-\d\d\.db$/);
  });
  await prova("cópia baixada abre inteira e tem o que foi gravado, mesmo com gravação ao mesmo tempo", async () => {
    await novo(); await novo();
    const antes = db.prepare("select count(*) n from Negocio").get().n;
    const [r] = await Promise.all([api("POST", "/copias"), ...Array.from({ length: 10 }, () => novo())]);
    assert.equal(r.status, 201);
    const b = await baixar(r.copia.arquivo);
    assert.equal(b.status, 200);
    const aqui = path.join(PASTA, "baixada.db");
    writeFileSync(aqui, Buffer.from(await b.arrayBuffer()));
    const c = new db.constructor(aqui);
    assert.equal(c.pragma("integrity_check", { simple: true }), "ok");
    const n = c.prepare("select count(*) n from Negocio").get().n;
    c.close();
    assert.ok(n >= antes && n <= antes + 10, `${n} negócios`);
    assert.equal(r.copia.negocios, n);
  });
  await prova("cópia só com login, e só arquivos de cópia", async () => {
    const [um] = naPasta();
    assert.equal((await baixar(um, {})).status, 401);
    for (const n of ["..%2Ft.db", "t.db", ".garimpo-2026-01-01.db.parte", "garimpo-2020-01-01.db"]) assert.equal((await baixar(n)).status, 404, n);
  });
  await prova("falha ao copiar: avisa o dono uma vez e guarda as anteriores", async () => {
    const antes = avisos().length;
    await api("PUT", "/avisos", { ligado: true, numero: DONO });
    const diaria = naPasta().find((n) => n.length === 21);
    renameSync(path.join(COPIAS, diaria), path.join(COPIAS, "garimpo-2020-01-01.db"));
    // O arquivo temporário vira uma pasta com conteúdo: a cópia não consegue gravar.
    execFileSync("mkdir", ["-p", path.join(COPIAS, `.${diaria}.parte`, "x")]);
    assert.ok(await ate(() => avisos().length === antes + 1), "não avisou");
    assert.match(avisos().at(-1).texto, /cópia diária da base falhou/);
    assert.ok(naPasta().includes("garimpo-2020-01-01.db"));
    assert.ok((await api("GET", "/copias")).falha.erro);
    await dorme(2500);
    assert.equal(avisos().length, antes + 1);
  });
  await prova("app novo com a cópia no lugar do banco volta com os dados", async () => {
    const r = await api("GET", "/copias");
    const escolhida = r.copias.find((c) => !c.diaria);
    app.kill("SIGKILL"); await dorme(500);
    db.close();
    renameSync(BANCO, `${BANCO}.antigo`);
    renameSync(path.join(COPIAS, escolhida.arquivo), BANCO);
    await subir();
    const l = await api("GET", "/negocios?limite=200");
    assert.equal(l.status, 200);
    assert.equal(l.negocios.length, escolhida.negocios);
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
  wa.close(); ia.close(); cf.close(); db.close();
  rmSync(PASTA, { recursive: true, force: true });
}
console.log(falhas ? `\n${falhas} falharam` : "\ntudo certo");
process.exit(falhas ? 1 : 0);
