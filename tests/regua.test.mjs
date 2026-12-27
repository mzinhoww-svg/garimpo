import assert from "node:assert/strict";
import { test } from "node:test";

import { dentroDoHorario, feriadoNacional } from "../src/lib/regras.ts";
import { chaveDe, horaLocal, lacunasEstranhas, passouDoLimiteDeParadas, planejar, preencherTexto, ramoDe, SEQUENCIAS, soConfirmou, TEXTOS, vaga } from "../src/lib/regua-regras.ts";

const H = { ligado: true, inicio: "09:00", fim: "18:00", dias: [1, 2, 3, 4, 5] };
// Horários em Cuiabá (UTC−4). 4/1/2027 é segunda.
const d = (s) => new Date(`${s}:00-04:00`);
const dia = (x) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Cuiaba" }).format(x);
const nossa = (em, quem = "AGENTE") => ({ em: d(em), nossa: true, automatica: false, quem, texto: "oi" });
const dela = (em, texto = "quanto custa?", automatica = false) => ({ em: d(em), nossa: false, automatica, quem: "LEAD", texto });
const f = (x = {}) => ({ id: "n1", etapa: "CONTATADO", ramo: "outros", conversaParada: false, retomarEm: null, temSite: false, falas: [nossa("2027-01-04T10:00")], visitas: [], toques: [], pausada: false, devolvidaEm: null, ...x });
const toque = (sequencia, passo, em, ciclo = "0") => ({ sequencia, passo, ciclo, em: d(em) });
const plano = (x, agora = "2027-01-04T12:00") => planejar(f(x), H, d(agora));
const resumo = (p) => (p.estado === "AGENDADA" ? `${p.sequencia} ${p.passo} ${dia(p.quando)}` : p.estado);

test("horário: 8h59, 18h01, sábado e feriado ficam para depois", () => {
  for (const [s, abre] of [["2027-01-04T08:59", false], ["2027-01-04T09:00", true], ["2027-01-04T17:59", true], ["2027-01-04T18:00", false], ["2027-01-04T18:01", false], ["2027-01-09T10:00", false], ["2027-01-01T10:00", false]]) assert.equal(dentroDoHorario(H, d(s)), abre, s);
});
test("feriados: Sexta-feira Santa muda de data", () => {
  for (const s of ["2026-04-03", "2027-03-26", "2028-04-14", "2027-12-25"]) assert.ok(feriadoNacional(s), s);
  for (const s of ["2027-03-27", "2027-02-09", "2027-01-04"]) assert.ok(!feriadoNacional(s), s);
});
test("vaga: cai em dia útil, na faixa do ramo", () => {
  for (const [ramo, de, ate] of [["dentista", 9, 11], ["psicologo", 11, 14], ["comida", 14, 17], ["outros", 9, 17]])
    for (const id of ["a", "b", "xyz", "clx123"]) { const v = vaga(d("2027-01-06T23:30"), 3, ramo, H, id); assert.equal(dia(v), "2027-01-11"); assert.ok(horaLocal(v) >= de && horaLocal(v) < ate); }
});

const casos = [
  ["nunca respondeu: dia 3", {}, "SEM_RESPOSTA 1 2027-01-07"],
  ["depois do 1º toque: dia 8", { falas: [nossa("2027-01-04T10:00"), nossa("2027-01-07T10:00", "REGUA")], toques: [toque("SEM_RESPOSTA", 1, "2027-01-07T10:00")] }, "SEM_RESPOSTA 2 2027-01-12", "2027-01-07T12:00"],
  ["robô não é resposta", { falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T10:00", "Olá! Digite 1", true)] }, "SEM_RESPOSTA 1 2027-01-07"],
  ["viu a prévia no mesmo dia: 2 dias de folga", { visitas: [d("2027-01-04T11:00")] }, "VIU_PREVIA 1 2027-01-06"],
  ["viu a prévia dias depois: dia seguinte", { visitas: [d("2027-01-06T11:00")] }, "VIU_PREVIA 1 2027-01-07", "2027-01-06T12:00"],
  ["visita de antes do contato não conta", { visitas: [d("2027-01-03T11:00")] }, "SEM_RESPOSTA 1 2027-01-07"],
  ["conversou e sumiu: dia 2", { etapa: "RESPONDEU", falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T11:00"), nossa("2027-01-04T11:05", "IA")] }, "SUMIU 1 2027-01-06"],
  ["a pessoa escreveu por último: a régua não fala", { etapa: "RESPONDEU", falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T11:00")] }, "VOCE"],
  ["só mandou ok: entra em conversou e sumiu", { etapa: "RESPONDEU", falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T11:00", "ok 👍".slice(0, 2))] }, "SUMIU 1 2027-01-06"],
  ["voltou a responder: ciclo novo, do começo", { etapa: "RESPONDEU", falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T11:00"), nossa("2027-01-04T11:05", "IA"), nossa("2027-01-06T11:05", "REGUA"), dela("2027-01-07T09:00"), nossa("2027-01-07T09:05", "IA")], toques: [toque("SUMIU", 1, "2027-01-06T11:05", d("2027-01-04T11:00").toISOString())] }, "SUMIU 1 2027-01-11", "2027-01-07T12:00"],
  ["você escreveu: sai da régua", { falas: [nossa("2027-01-04T10:00"), nossa("2027-01-04T11:00", "VOCE")] }, "VOCE"],
  ["você devolveu: volta", { falas: [nossa("2027-01-04T10:00"), nossa("2027-01-04T11:00", "VOCE")], devolvidaEm: d("2027-01-04T11:30") }, "SEM_RESPOSTA 1 2027-01-07"],
  ["outro agente assumiu depois do robô", { falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T10:01", "Recesso", true), nossa("2027-01-04T10:30")] }, "VOCE"],
  ["recesso com volta marcada espera", { retomarEm: d("2027-01-12T10:00") }, "ESPERA"],
  ["conversa parada", { conversaParada: true }, "VOCE"],
  ["pausada", { pausada: true }, "PAUSADA"],
  ["ganhou site", { temSite: true }, "FIM"],
  ["fechado", { etapa: "FECHADO" }, "FORA"],
  ["descartado", { etapa: "DESCARTADO" }, "FORA"],
  ["sem abertura", { falas: [] }, "FORA"],
  ["atrasou mais de 3 dias: pula para o passo seguinte", {}, "SEM_RESPOSTA 2 2027-01-12", "2027-01-11T17:00"],
  ["atrasou até 3 dias: ainda sai", {}, "SEM_RESPOSTA 1 2027-01-07", "2027-01-08T12:00"],
  ["terminou: espera 7 dias", { toques: [toque("SEM_RESPOSTA", 2, "2027-01-12T10:00")] }, "FIM", "2027-01-15T12:00"],
  ["terminou há 7 dias: descarta", { toques: [toque("SEM_RESPOSTA", 2, "2027-01-12T10:00")] }, "DESCARTAR", "2027-01-19T12:00"],
  ["viu e terminou: não descarta sozinho", { visitas: [d("2027-01-05T10:00")], toques: [toque("VIU_PREVIA", 3, "2027-01-15T10:00")] }, "FIM", "2027-02-15T12:00"],
  ["viu depois da despedida: não recomeça sozinha", { visitas: [d("2027-01-13T10:00")], toques: [toque("SEM_RESPOSTA", 1, "2027-01-07T10:00"), toque("SEM_RESPOSTA", 2, "2027-01-12T10:00")] }, "VOCE", "2027-01-15T12:00"],
  ["viu depois da 1ª retomada: um passo a menos", { falas: [nossa("2027-01-04T10:00"), nossa("2027-01-11T10:00", "REGUA")], visitas: [d("2027-01-08T10:00")], toques: [toque("SEM_RESPOSTA", 1, "2027-01-07T10:00"), toque("VIU_PREVIA", 1, "2027-01-11T10:00")] }, "VIU_PREVIA 3 2027-01-18", "2027-01-11T12:00"],
  ["beleza à despedida: acabou", { etapa: "RESPONDEU", falas: [nossa("2027-01-04T10:00"), nossa("2027-01-12T10:00", "REGUA"), dela("2027-01-12T11:00", "beleza")], toques: [toque("SEM_RESPOSTA", 2, "2027-01-12T10:00")] }, "FIM", "2027-01-15T12:00"],
  ["ok no meio não recomeça a sequência", { etapa: "RESPONDEU", falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T11:00"), nossa("2027-01-04T11:05", "IA"), nossa("2027-01-06T11:05", "REGUA"), dela("2027-01-06T12:00", "ok")], toques: [toque("SUMIU", 1, "2027-01-06T11:05", d("2027-01-04T11:00").toISOString())] }, "SUMIU 2 2027-01-11", "2027-01-06T13:00"],
  ["parada há 60 dias: sem despedida do nada", {}, "VOCE", "2027-03-05T12:00"],
  ["parada há 60 dias e devolvida: recomeça no dia seguinte", { devolvidaEm: d("2027-03-04T12:00") }, "SEM_RESPOSTA 1 2027-03-05", "2027-03-04T13:00"],
  ["volta marcada que passou e foi esquecida não segura", { retomarEm: d("2027-01-12T10:00") }, "SEM_RESPOSTA 1 2027-01-13", "2027-01-13T12:00"],
  ["descartada, trazida de volta e devolvida: não descarta de novo", { devolvidaEm: d("2027-01-20T10:00"), toques: [toque("SEM_RESPOSTA", 2, "2027-01-12T10:00")] }, "FIM", "2027-02-15T12:00"],
];
for (const [nome, x, esperado, agora] of casos) test(nome, () => assert.equal(resumo(plano(x, agora)), esperado));

test("adiada: não antes da hora marcada", () => assert.equal(plano({ adiadaAte: d("2027-01-08T15:00") }).quando.getTime(), d("2027-01-08T15:00").getTime()));
test("confirmação simples", () => {
  for (const t of ["ok", "Ok!", "👍", "blz", "Obrigada!", "[figurinha]"]) assert.ok(soConfirmou(t), t);
  for (const t of ["ok, quanto custa?", "sim", "?", "pode mandar", "não", "oi"]) assert.ok(!soConfirmou(t), t);
});
test("ramo pela categoria", () => {
  for (const [c, r] of [["Dentista", "dentista"], ["Clínica odontológica", "dentista"], ["Psicóloga", "psicologo"], ["Nutricionista", "nutricionista"], ["Hamburgueria", "comida"], ["Pizzaria", "comida"], ["Marcenaria", "outros"], [null, "outros"]]) assert.equal(ramoDe(c), r);
});
test("artigo antes do nome do negócio", () => {
  const t = (n) => preencherTexto("página para a [negócio], a cara da [negócio]", { "negócio": n });
  assert.equal(t("Clínica Sol"), "página para a Clínica Sol, a cara da Clínica Sol");
  assert.equal(t("Dr. Caio"), "página para o Dr. Caio, a cara do Dr. Caio");
  assert.equal(t("Caio Lima"), "página para Caio Lima, a cara de Caio Lima");
});
test("texto com buraco não sai, e lacuna inventada é apontada", () => {
  assert.equal(preencherTexto("Oi [negócio]: [link]", { "negócio": "Loja", link: "https://x" }), "Oi Loja: https://x");
  assert.equal(preencherTexto("Oi [negócio]: [link]", { "negócio": "Loja", link: null }), null);
  assert.deepEqual(lacunasEstranhas("Oi [nome], da [negócio]"), ["nome"]);
});
test("todo passo tem as duas versões, só com lacunas que existem", () => {
  for (const [s, { dias, passos }] of Object.entries(SEQUENCIAS)) {
    assert.equal(TEXTOS[s].length, dias.length); assert.equal(passos.length, dias.length);
    for (const t of TEXTOS[s]) for (const v of [t.A, t.B]) { assert.ok(v); assert.deepEqual(lacunasEstranhas(v), []); }
  }
});
test("freio dos pedidos para parar: mais de 5%, com pelo menos 20 contatos", () => {
  assert.equal(passouDoLimiteDeParadas(19, 5), false); assert.equal(passouDoLimiteDeParadas(20, 1), false); assert.equal(passouDoLimiteDeParadas(20, 2), true);
});
test("chave do passo", () => assert.equal(chaveDe({ sequencia: "SUMIU", passo: 1, ciclo: "0" }), "SUMIU/1/0"));
