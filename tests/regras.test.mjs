import assert from "node:assert/strict";
import { test } from "node:test";

import { diaDeRetomar, faltaInsistir, pareceAutomatica, pedidoExplicito, podeContornar, respostaAutomatica, robosNaoReconhecidos } from "../src/lib/regras.ts";
import { chaveNumero, formasDeParear } from "../src/lib/telefone.ts";

const casos = {
  parar: [
    "não quero mais receber mensagem", "Não quero receber mensagens", "para de me mandar mensagem", "Pare de me mandar mensagens!", "parem com essas mensagens", "me tira dessa lista",
    "Me tire da lista por favor", "remova meu número", "tira meu contato daí", "exclua meu cadastro", "sair", "SAIR.", "Stop", "stop, por favor", "parar", "cancelar", "não quero",
    "Não quero mais, obrigado", "não me mande mais nada", "não me chame mais", "não manda mais mensagem", "não tenho interesse", "Não temos interesse, obrigada", "sem interesse", "não estou interessado",
    "me tira daí", "me remove", "me deixa em paz", "vou denunciar", "isso é spam", "não autorizo contato", "quero sair dessa lista", "não gostaria de receber mensagens", "pode parar de mandar mensagem",
  ],
  duvida: ["não tenho interesse em site, mas quero saber do agendamento", "para de mandar mensagem aqui e me liga, mas manda o valor", "Não tenho interesse agora, quanto custa?"],
  humano: ["quero falar com uma pessoa", "posso conversar com um atendente?"],
  nada: [
    "não quero perder essa oportunidade, me explica", "quanto custa?", "não quero gastar muito", "oi, tudo bem?", "pode mandar a prévia", "vou sair agora, falo depois", "quero parar de pagar o ifood",
    "manda para o meu contato", "me manda no meu número", "tira uma dúvida, funciona no celular?", "dá pra tirar o preço da página?", "me envia para eu ver", "não me mande áudio, estou no trabalho",
    "qual a lista de serviços?", "pode apagar a foto da página?", "para mandar mensagem é por aqui?", "vocês cancelam quando quiser?", "não, obrigado", "me tira uma dúvida", "me tira umas dúvidas, por favor", "vocês podem me tirar uma dúvida?",
  ],
};
for (const [esperado, frases] of Object.entries(casos))
  for (const f of frases) test(`${esperado}: ${f}`, () => assert.equal(pedidoExplicito(f) ?? "nada", esperado));
import { branchDoLink, branchDoSlug, comFotosDoPainel } from "../src/lib/endereco-previa.ts";

test("o mesmo celular, com ou sem nono dígito e 55, tem uma chave só", () => {
  for (const n of ["65 99622-0000", "6596220000", "+55 65 99622-0000", "556596220000"]) assert.equal(chaveNumero(n), "5565996220000");
});

test("número para conectar por código: sem o 9 do DDD 31 em diante, com o 9 antes", () => {
  assert.deepEqual(formasDeParear("(65) 99622-0000"), ["556596220000", "5565996220000"]);
  assert.deepEqual(formasDeParear("65 9622-0000"), ["556596220000", "5565996220000"]);
  assert.deepEqual(formasDeParear("11 99622-0000"), ["5511996220000", "551196220000"]);
  assert.deepEqual(formasDeParear("+1 415 555 01234"), ["141555501234"]);
  assert.deepEqual(formasDeParear("abc"), []);
});

test("aviso de recesso é resposta automática; pessoa falando do recesso, não", () => {
  for (const t of [
    "Olá! O escritório agradece o contato e a confiança. Acompanhando o recesso do Judiciário, estaremos em recesso de 21/12/2026 a 20/01/2027. Nesse período, os prazos processuais estão suspensos. Em caso de urgência, envie um e-mail. Desejamos um feliz Natal!",
    "Prezado(a) cliente,\n\nInformamos que o Poder Judiciário está em recesso. No período de 20 de dezembro a 20 de janeiro não teremos andamentos. Em razão das férias coletivas, o escritório estará fechado de 21 de dezembro de 2026 a 4 de janeiro de 2027, retornando ao atendimento no dia 5 de janeiro.",
    "Olá! O escritório estará em recesso de 17/12/2026 a 11/01/2027. Durante esse período, não entraremos em contato com nossos clientes. Fique atento a golpes. Retornaremos aos atendimentos em 12/01/2027. Desejamos a todos um Feliz Natal!",
  ]) assert.equal(pareceAutomatica(t), true, t);
  for (const t of [
    "Estamos em recesso, mas me manda a apresentação",
    "Bom dia! Estamos de recesso de 21/12 a 05/01, mas achei interessante. Nesse período eu consigo olhar com calma, então pode mandar a apresentação por aqui mesmo que eu vejo com meu sócio. Obrigada",
    "Olá, tudo bem? Estamos em recesso de 21/12 a 05/01. Quanto custa o site e como funciona? Agradecemos o contato, retornaremos ao assunto depois das festas de fim de ano.",
    "Prezado, estamos em recesso de 21/12/2026 a 20/01/2027 e agradecemos o contato, porém não temos interesse. Por favor, não envie mais mensagens para este número nesse período nem depois.",
    "Voltamos do recesso dia 5, me chama lá",
  ]) assert.equal(pareceAutomatica(t), false, t);
});

test("contornar o robô: no máximo 3 tentativas, e para quando ele repete o mesmo texto", () => {
  const robo = (texto) => ({ nossa: false, automatica: true, porIa: false, texto });
  const gente = { nossa: false, automatica: false, porIa: false, texto: "oi" };
  const abertura = { nossa: true, automatica: false, porIa: false, texto: "Oi, vi a loja" };
  const ia = { nossa: true, automatica: false, porIa: true, texto: "2" };
  // Da mais nova para a mais antiga.
  assert.equal(podeContornar([robo("Digite 1 ou 2"), abertura]), true);
  assert.equal(podeContornar([robo("Atendimento 10"), robo("Digite 1 ou 2"), abertura]), true);
  assert.equal(podeContornar([robo("Escolha o setor"), ia, robo("Digite 1 ou 2"), abertura]), true);
  assert.equal(podeContornar([robo("Protocolo 124. Digite 1 ou 2"), ia, robo("Protocolo 123. Digite 1 ou 2"), abertura]), false);
  assert.equal(podeContornar([robo("d"), ia, robo("c"), ia, robo("b"), ia, robo("a"), abertura]), false);
  assert.equal(podeContornar([robo("d"), ia, gente, ia, ia, ia, abertura]), true, "conversa com gente zera a conta");
  const recado = { nossa: true, automatica: false, porIa: false, texto: "Volto a falar em janeiro" };
  const dono = { ...recado, dono: true };
  assert.equal(podeContornar([robo("Diga o que precisa"), recado, robo("Digite 1 ou 2"), abertura]), true, "agente que só passou pelo robô não assumiu");
  assert.equal(podeContornar([robo("Digite 1 ou 2"), recado, gente, abertura]), false, "agente respondeu a uma pessoa");
  assert.equal(podeContornar([robo("Digite 1 ou 2"), dono, robo("Em recesso"), abertura]), false, "o dono está na conversa");
  assert.equal(podeContornar([robo("Digite 1 ou 2"), { ...abertura, dono: true }]), true, "a abertura do dono não é assumir");
  assert.equal(podeContornar([robo("Em recesso"), { ...robo("Em recesso"), automatica: false }, recado, robo("Em recesso"), abertura]), false, "aviso antigo gravado como gente");
  assert.equal(podeContornar([robo("Em recesso"), ia, robo("Em recesso"), abertura], true), true, "no dia marcado, o aviso repetido não impede");
  assert.equal(podeContornar([ia, ia, ia, robo("Em recesso"), abertura], true), false);
  assert.deepEqual([[robo("a"), abertura], [ia, robo("a"), abertura], [ia, ia, robo("a"), abertura], [ia, robo("a"), gente, abertura], [abertura]].map(faltaInsistir), [true, true, false, false, false]);
});

test("dia de retomar: de manhã, em dia útil, nunca hoje, no passado ou longe demais", () => {
  const agora = new Date("2026-12-26T15:00:00Z");
  const dia = (t) => diaDeRetomar(t, agora)?.toISOString().slice(0, 10) ?? null;
  assert.equal(dia("2027-01-05"), "2027-01-05");
  assert.equal(dia("2027-01-02"), "2027-01-04", "sábado vai para segunda");
  assert.equal(dia("2027-01-03"), "2027-01-04", "domingo vai para segunda");
  for (const t of ["2026-12-20", "2026-12-26", "2027-08-01", "2027-02-30", "05/01/2027", ""]) assert.equal(dia(t), null, t);
  const exato = (t) => diaDeRetomar(t, agora)?.toISOString() ?? null;
  assert.equal(exato("2026-12-26T16:00"), "2026-12-26T20:00:00.000Z", "hoje, com hora");
  assert.equal(exato("2026-12-28T09:30"), "2026-12-28T13:30:00.000Z");
  for (const t of ["2026-12-26T10:00", "2026-12-28T03:00", "2026-12-28T25:00"]) assert.equal(exato(t), null, t);
  assert.ok(dia("2027-04-12"), "abril serve");
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Cuiaba", hour: "numeric", hour12: false }).format(diaDeRetomar("2027-01-05", agora)));
  assert.ok(h === 10 || h === 11, String(h));
});

test("endereço da prévia: nomes com o mesmo começo não dividem o endereço", () => {
  const [a, b] = ["consultorio-odontologico-exemplo-um-ab1c", "consultorio-odontologico-exemplo-dois-x9z2"].map(branchDoSlug);
  assert.notEqual(a, b);
  for (const x of [a, b]) assert.match(x, /^[a-z0-9][a-z0-9-]{0,26}[a-z0-9]$/);
  assert.ok(a.endsWith("-ab1c"));
  assert.equal(branchDoSlug("loja-ab1c"), "loja-ab1c", "slug curto continua igual");
  assert.equal(branchDoLink("https://loja-ab1c.previas.pages.dev"), "loja-ab1c");
});

test("prévia fora do painel: fotos dos modelos com endereço completo", () => {
  const b = "https://painel.exemplo";
  assert.equal(comFotosDoPainel('<img src="/modelos/a/1.webp" srcset="/modelos/a/1p.webp 828w, /modelos/a/1.webp"><i style="background:url(/modelos/a/2.webp)">', b), `<img src="${b}/modelos/a/1.webp" srcset="${b}/modelos/a/1p.webp 828w, ${b}/modelos/a/1.webp"><i style="background:url(${b}/modelos/a/2.webp)">`);
  assert.equal(comFotosDoPainel(`<img src="${b}/modelos/a/1.webp">`, b), `<img src="${b}/modelos/a/1.webp">`, "já completo fica igual");
});

test("respostas antigas: aviso, repetição e anexo do robô são remarcados; gente, não", () => {
  const RECESSO = "Olá! O escritório estará em recesso de 17/12/2026 a 11/01/2027. Durante esse período, não entraremos em contato com nossos clientes. Fique atento a golpes. Retornaremos aos atendimentos em 12/01/2027.";
  const FERIAS = "Olá! A equipe estará em férias coletivas de 19/12 a 10/01, retornando às atividades no dia 11/01. Abraços!";
  const r = (id, s, texto, x = {}) => ({ id, nossa: false, texto, automatica: false, midia: null, em: new Date(Date.UTC(2026, 11, 26, 18, 0, s)), ...x });
  assert.deepEqual(robosNaoReconhecidos([r("a", 0, RECESSO)]), ["a"]);
  assert.deepEqual(robosNaoReconhecidos([r("a", 0, FERIAS, { automatica: true }), r("b", 1, "[vídeo]", { midia: "video" }), r("c", 900, FERIAS)]), ["b", "c"]);
  assert.deepEqual(robosNaoReconhecidos([r("a", 0, FERIAS, { automatica: true }), r("b", 14, "Obrigada pelo contato."), r("c", 15, "Pode enviar por aqui."), r("d", 16, "[imagem]", { midia: "imagem" })]), []);
  assert.deepEqual(robosNaoReconhecidos([r("a", 0, FERIAS, { automatica: true }), r("b", 60, "[vídeo]", { midia: "video" }), r("c", 70, RECESSO, { midia: "audio" })]), []);
  const nos = (s) => r("n", s, "Falar com atendente", { nossa: true });
  const RECADO = "Entendido! Deixei sua mensagem com a equipe. Valeu por esperar!";
  assert.deepEqual(robosNaoReconhecidos([nos(0), r("a", 2, "Olá, bom dia", { automatica: true }), nos(100), r("b", 105, RECADO)]), ["b"], "só o robô falou, e em 5 s");
  assert.deepEqual(robosNaoReconhecidos([nos(0), r("a", 2, FERIAS, { automatica: true }), r("b", 16, "Obrigada pelo contato e pelo cuidado."), nos(100), r("c", 105, RECADO)]), [], "já havia gente na conversa");
  assert.deepEqual(robosNaoReconhecidos([nos(0), r("a", 2, FERIAS, { automatica: true }), nos(100), r("b", 104, "Desculpe, *não consegui te entender.*"), r("c", 105, "Olá, Boa noite Fulano"), r("d", 105, "No momento não estamos abertos. Hoje funcionamos das 18:30 às 22:00.")]), ["b", "c", "d"], "três frases seguidas do robô");
  assert.deepEqual(robosNaoReconhecidos([nos(0), r("a", 2, FERIAS, { automatica: true }), nos(100), r("b", 105, "Não quero receber mensagens, por favor me tirem da lista")]), [], "pedido para parar é sempre de gente");
});

test("robô que oferece opções não é gente, nem pede atendente", () => {
  for (const t of ["Fiquei em dúvida sobre sua solicitação.\nVocê gostaria de *saber o horário* ou *ver o cardápio*?", "Desculpe, não consegui entender o que você deseja! 😕\nVocê gostaria de *dar a sua opinião* ou *falar com atendente*?"]) assert.equal(pareceAutomatica(t), true, t);
  for (const t of ["Você gostaria de falar com um atendente?", "Vocês gostariam de falar com uma pessoa?"]) assert.equal(pedidoExplicito(t), null, t);
  for (const t of ["Gostaria de falar com um atendente", "eu quero falar com uma pessoa", "posso falar com atendente?"]) assert.equal(pedidoExplicito(t), "humano", t);
  for (const t of ["É *muito* caro ou dá pra parcelar?", "Desculpe, não consegui entender. O que é?", "Pode ser hoje ou *amanhã*?"]) assert.equal(pareceAutomatica(t), false, t);
});

test("resposta em segundos: robô enquanto só o robô falou, e só se for longa", () => {
  const r = (texto, seg, x = {}) => respostaAutomatica({ texto, primeiraResposta: false, soRobo: true, nossaUltimaEm: new Date(0), recebidaEm: new Date(seg * 1000), ...x });
  const LONGO = "Não achei essa opção por aqui. Me diga de outro jeito o que você procura.";
  assert.equal(r(LONGO, 5), true);
  assert.equal(r(LONGO, 16), false);
  assert.equal(r("Oi, sou o dono", 5), false);
  for (const t of ["Desculpe, *não consegui te entender.*", "Olá, Boa noite Fulano"]) assert.deepEqual([r(t, 5), r(t, 8), r(t, 5, { soRobo: false })], [true, false, false], t);
  assert.equal(r(LONGO, 5, { soRobo: false }), false, "já falou com gente");
  assert.equal(r("Oi", 5, { primeiraResposta: true }), true);
});
