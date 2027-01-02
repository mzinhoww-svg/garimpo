import assert from "node:assert/strict";
import { test } from "node:test";

import { dentroDoHorario, feriadoNacional, fusoDe } from "../src/lib/regras.ts";
import { chaveDe, horaLocal, jaMandouLink, janelaAberta, lacunasEstranhas, nomeCurto, passouDoLimiteDeParadas, planejar, preencherTexto, ramoDe, SEQUENCIAS, soConfirmou, TEXTOS, TEXTOS_JA_TEM_LINK, vaga } from "../src/lib/regua-regras.ts";

const H = { ligado: true, inicio: "09:00", fim: "18:00", dias: [1, 2, 3, 4, 5] };
// Horários em Cuiabá (UTC−4). 4/1/2027 é segunda.
const d = (s) => new Date(`${s}:00-04:00`);
const dia = (x) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Cuiaba" }).format(x);
const nossa = (em, quem = "AGENTE") => ({ em: d(em), nossa: true, automatica: false, quem, texto: "oi" });
const dela = (em, texto = "quanto custa?", automatica = false) => ({ em: d(em), nossa: false, automatica, quem: "LEAD", texto });
const f = (x = {}) => ({ id: "n1", etapa: "CONTATADO", ramo: "outros", conversaParada: false, retomarEm: null, temSite: false, falas: [nossa("2027-01-04T10:00")], visitas: [], toques: [], pausada: false, devolvidaEm: null, ofertas: [], cobranca: null, ...x });
const toque = (sequencia, passo, em, ciclo = "0") => ({ sequencia, passo, ciclo, em: d(em) });
const plano = (x, agora = "2027-01-04T12:00") => planejar(f(x), H, d(agora));
const resumo = (p) => (p.estado === "AGENDADA" ? `${p.sequencia} ${p.passo} ${dia(p.quando)}${p.degrau ? ` d${p.degrau}` : ""}` : p.estado);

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

const C1 = d("2027-01-04T11:00").toISOString();
const CONVERSA = [nossa("2027-01-04T10:00"), dela("2027-01-04T11:00"), nossa("2027-01-04T11:05", "IA")];
const oferta = (degrau, em, ate) => ({ degrau, valor: [120000, 100000, 80000, 60000][degrau], em: d(em), validaAte: ate ? d(ate) : null });
const preco = (degraus, toques = [], mais = []) => ({ etapa: "RESPONDEU", falas: [...CONVERSA, ...mais], toques, ofertas: degraus.map((g) => oferta(g, "2027-01-04T11:05", g ? "2027-01-09T12:00" : null)) });
const pix = (x) => ({ ...preco([0]), cobranca: { id: "c1", criadaEm: d("2027-01-04T11:05"), expiraEm: d("2027-01-09T11:00"), confirmar: true, naoCaiuEm: null, ...x } });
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
  ["agente passou pelo robô: continua na régua", { falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T10:01", "Digite 1", true), nossa("2027-01-04T10:30")] }, "SEM_RESPOSTA 1 2027-01-07"],
  ["você passou pelo robô: continua na régua", { falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T10:01", "Digite 1", true), nossa("2027-01-04T10:30", "VOCE")] }, "SEM_RESPOSTA 1 2027-01-07"],
  ["você escreveu bem depois do robô: assumiu", { falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T10:01", "Digite 1", true), nossa("2027-01-04T11:30", "VOCE")] }, "VOCE"],
  ["agente falou com gente depois do robô: assumiu", { falas: [nossa("2027-01-04T10:00"), dela("2027-01-04T10:01", "Digite 1", true), dela("2027-01-04T10:20"), nossa("2027-01-04T10:30")] }, "VOCE"],
  ["véspera de Ano Novo: vai para o próximo dia útil", { falas: [nossa("2026-12-28T10:00")] }, "SEM_RESPOSTA 1 2027-01-04", "2026-12-28T12:00"],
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

  // ---- proposta
  ["recebeu o preço e sumiu: dúvidas no dia seguinte", preco([0]), "PROPOSTA 1 2027-01-05"],
  ["preço na abertura, sem resposta de gente: segue como sem resposta", { ofertas: [oferta(0, "2027-01-04T10:00")] }, "SEM_RESPOSTA 1 2027-01-07"],
  ["dia 3: primeira oferta", preco([0], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1)]), "PROPOSTA 2 2027-01-07 d1", "2027-01-05T12:00"],
  ["dia 7: segunda oferta, com a primeira vencida", preco([0, 1], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1), toque("PROPOSTA", 2, "2027-01-07T10:00", C1)]), "PROPOSTA 3 2027-01-11 d2", "2027-01-07T12:00"],
  ["segunda oferta espera a primeira vencer", { ...preco([0], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1), toque("PROPOSTA", 2, "2027-01-07T10:00", C1)]), ofertas: [oferta(0, "2027-01-04T11:05"), oferta(1, "2027-01-11T09:00", "2027-01-13T09:00")] }, "PROPOSTA 3 2027-01-14 d2", "2027-01-11T12:00"],
  ["oferta atrasada não é pulada", preco([0], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1)]), "PROPOSTA 2 2027-01-07 d1", "2027-01-12T09:00"],
  ["R$ 1.000 já foi dado na conversa: não repete, vai ao segundo", { ...preco([0, 1], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1)]), ofertas: [oferta(0, "2027-01-04T11:05"), oferta(1, "2027-01-04T11:05", "2027-01-06T12:00")] }, "PROPOSTA 3 2027-01-11 d2", "2027-01-05T12:00"],
  ["R$ 800 já foi dado: vai ao encerramento", preco([0, 1, 2], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1)]), "PROPOSTA 4 2027-01-18", "2027-01-05T12:00"],
  ["desconto seu, sem prazo: a régua não baixa mais", { ...preco([0, 1], [toque("PROPOSTA", 1, "2027-01-05T10:00", C1)]), ofertas: [oferta(0, "2027-01-04T11:05"), oferta(1, "2027-01-04T11:05")] }, "PROPOSTA 4 2027-01-18", "2027-01-05T12:00"],
  ["terminou a proposta: reconquista em 60 dias", preco([0, 1, 2], [toque("PROPOSTA", 4, "2027-01-18T10:00", C1)], [nossa("2027-01-18T10:00", "REGUA")]), "RECONQUISTA 1 2027-03-19", "2027-01-20T12:00"],
  // ---- reconquista
  ["conversa parada há 40 dias: espera a reconquista", { etapa: "RESPONDEU", falas: CONVERSA }, "RECONQUISTA 1 2027-03-05", "2027-02-13T12:00"],
  ["reconquista só uma vez: sem resposta, descarta", { etapa: "RESPONDEU", falas: [...CONVERSA, nossa("2027-03-05T10:00", "REGUA")], toques: [toque("RECONQUISTA", 1, "2027-03-05T10:00")] }, "DESCARTAR", "2027-03-12T12:00"],
  ["antes dos 7 dias, espera", { etapa: "RESPONDEU", falas: [...CONVERSA, nossa("2027-03-05T10:00", "REGUA")], toques: [toque("RECONQUISTA", 1, "2027-03-05T10:00")] }, "FIM", "2027-03-08T12:00"],
  ["respondeu à reconquista e sumiu: régua normal", { etapa: "RESPONDEU", falas: [...CONVERSA, nossa("2027-03-05T10:00", "REGUA"), dela("2027-03-08T09:00"), nossa("2027-03-08T09:05", "IA")], toques: [toque("RECONQUISTA", 1, "2027-03-05T10:00")] }, "SUMIU 1 2027-03-10", "2027-03-08T12:00"],
  ["segunda vez parada: não reconquista de novo", { etapa: "RESPONDEU", falas: [...CONVERSA, nossa("2027-03-05T10:00", "REGUA"), dela("2027-03-08T09:00"), nossa("2027-03-08T09:05", "IA")], toques: [toque("RECONQUISTA", 1, "2027-03-05T10:00")] }, "FIM", "2027-05-20T12:00"],
  ["nunca conversou: sem reconquista", { visitas: [d("2027-01-05T10:00")], toques: [toque("VIU_PREVIA", 3, "2027-01-15T10:00")] }, "FIM", "2027-03-20T12:00"],
  ["quem recusou está descartado: fora", { etapa: "DESCARTADO", falas: CONVERSA }, "FORA", "2027-03-05T12:00"],
  // ---- pix
  ["Pix sem a sua confirmação: não cobra", pix({}), "ESPERA", "2027-01-05T18:00"],
  ["Não caiu: ajuda no dia seguinte", pix({ naoCaiuEm: d("2027-01-05T09:00") }), "PIX 1 2027-01-05", "2027-01-05T09:30"],
  ["depois da ajuda, precisa de outro Não caiu", { ...pix({ naoCaiuEm: d("2027-01-05T09:00") }), toques: [toque("PIX", 1, "2027-01-05T10:00", "c1")] }, "ESPERA", "2027-01-07T12:00"],
  ["vencimento no dia 3", { ...pix({ naoCaiuEm: d("2027-01-06T09:00") }), toques: [toque("PIX", 1, "2027-01-05T10:00", "c1")] }, "PIX 2 2027-01-07", "2027-01-06T12:00"],
  ["oferta de 48 h: lembrete 6 h antes", { ...pix({ expiraEm: d("2027-01-06T15:00"), naoCaiuEm: d("2027-01-05T20:00") }), toques: [toque("PIX", 1, "2027-01-05T10:00", "c1")] }, "PIX 2 2027-01-06", "2027-01-05T21:00"],
  ["já lembrou: espera o vencimento", { ...pix({ naoCaiuEm: d("2027-01-08T09:00") }), toques: [toque("PIX", 2, "2027-01-07T10:00", "c1")] }, "ESPERA", "2027-01-08T12:00"],
  ["venceu: com você", pix({}), "VOCE", "2027-01-09T12:00"],
  ["venceu e devolvida: segue na proposta", { ...pix({}), devolvidaEm: d("2027-01-11T09:00") }, "PROPOSTA 1 2027-01-12", "2027-01-11T12:00"],
  ["disse que pagou depois do Não caiu: espera outro", (() => { const x = pix({ naoCaiuEm: d("2027-01-05T09:00") }); return { ...x, falas: [...x.falas, dela("2027-01-05T09:30", "paguei agora, segue comprovante"), nossa("2027-01-05T09:32", "IA")] }; })(), "ESPERA", "2027-01-06T09:00"],
  ["Pix pelo provedor não precisa de confirmação", pix({ confirmar: false }), "PIX 1 2027-01-05", "2027-01-05T09:00"],
  ["escreveu sobre o Pix: falta a nossa resposta", { ...pix({}), falas: [...CONVERSA, dela("2027-01-05T09:00", "não abriu aqui")] }, "VOCE", "2027-01-05T10:00"],
];
for (const [nome, x, esperado, agora] of casos) test(nome, () => assert.equal(resumo(plano(x, agora)), esperado));

test("adiada: não antes da hora marcada", () => assert.equal(plano({ adiadaAte: d("2027-01-08T15:00") }).quando.getTime(), d("2027-01-08T15:00").getTime()));
test("confirmação simples", () => {
  for (const t of ["ok", "Ok!", "👍", "blz", "Obrigada!", "[figurinha]", "ok, obrigado", "tá bom, obrigada", "combinado", "perfeito", "ok 👍", "blz valeu", "certo, até quinta", "obrigada, sucesso!", "Tá ótimo, até lá", "combinado então, boa tarde"]) assert.ok(soConfirmou(t), t);
  for (const t of ["ok, quanto custa?", "sim", "?", "pode mandar", "não", "oi", "fechado", "ok, pode mandar", "certo, mas é caro", "obrigada, não quero"]) assert.ok(!soConfirmou(t), t);
});
test("ramo pela categoria", () => {
  for (const [c, r] of [["Dentista", "dentista"], ["Clínica odontológica", "dentista"], ["Psicóloga", "psicologo"], ["Nutricionista", "nutricionista"], ["Hamburgueria", "comida"], ["Pizzaria", "comida"], ["Advogado", "advogado"], ["Escritório de advocacia", "advogado"], ["Marcenaria", "outros"], [null, "outros"]]) assert.equal(ramoDe(c), r);
});
test("ramo: a categoria vem antes do nome, e restaurante genérico cede para pizzaria", () => {
  for (const [c, n, r] of [
    ["Restaurante", "Sabor do Mar", "restaurante"], ["restaurant", "Grill do Zé", "restaurante"], ["Restaurante", "Restaurante e Café Central", "restaurante"], ["Churrascaria", "Churrascaria e Pizzaria Sul", "restaurante"],
    ["Restaurante", "Zé Hamburgueria", "comida"], ["restaurant", "Restaurante Pizza Boa", "comida"], ["Lanchonete", "Xis", "comida"],
    ["Padaria", "Pão e Mini Mercado", "padaria"], ["Confeitaria", "Doces da Lu", "padaria"], ["Cafeteria", "Grão", "padaria"], ["bakery", "Trigo", "padaria"],
    ["Mercearia", "Mercado, Açougue e Padaria Silva", "mercado"], ["Supermercado", "Bom Preço", "mercado"], ["supermarket", "Bom Preço", "mercado"],
    ["Barbearia", "Corte", "beleza"], ["Salão de Beleza", "Lu Hair", "beleza"], ["Cabeleireiro", "Lu", "beleza"], ["Manicure", "Lu", "beleza"], [null, "Studio de Beleza Lu", "beleza"],
    ["Academia", "Corpo", "outros"], [null, "Salão de Festas Lua", "outros"],
  ]) assert.equal(ramoDe(c, n), r, `${c} / ${n}`);
});
test("fuso do cliente: estado escrito na cidade, depois o DDD", () => {
  for (const [whatsapp, cidade, fuso] of [
    ["5565999990000", "Cuiabá, MT", "America/Cuiaba"], ["5547999990000", "Itapema", "America/Sao_Paulo"], ["554733330000", null, "America/Sao_Paulo"], ["5511999990000", "Cuiabá, MT", "America/Cuiaba"],
    ["5565999990000", "Itapema - SC", "America/Sao_Paulo"], ["5568999990000", null, "America/Rio_Branco"], ["14155550000", null, "America/Cuiaba"], [null, null, "America/Cuiaba"],
  ]) assert.equal(fusoDe({ whatsapp, cidade }), fuso, `${whatsapp} ${cidade}`);
});
test("a régua segue o relógio do cliente", () => {
  const SP = "America/Sao_Paulo";
  for (const id of ["a", "b", "xyz"]) {
    const v = vaga(d("2027-01-04T10:00"), 3, "dentista", H, id, SP);
    assert.ok(horaLocal(v, SP) >= 9 && horaLocal(v, SP) < 11);
    assert.equal(vaga(d("2027-01-04T10:00"), 3, "dentista", H, id).getTime() - v.getTime(), 3_600_000);
  }
  // 8h30 em Cuiabá são 9h30 em Itapema; 17h30 são 18h30.
  assert.ok(janelaAberta(H, d("2027-01-04T08:30"), SP) && !janelaAberta(H, d("2027-01-04T08:30")));
  assert.ok(!janelaAberta(H, d("2027-01-04T17:30"), SP) && janelaAberta(H, d("2027-01-04T17:30")));
  assert.ok(!janelaAberta(H, d("2026-12-31T10:00")) && janelaAberta(H, d("2026-12-30T10:00")), "véspera de Ano Novo");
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
test("quem já recebeu o link não recebe de novo", () => {
  const [link, slug] = ["https://ex.pages.dev/loja-a/", "loja-a"];
  for (const t of ["veja https://ex.pages.dev/loja-a", "veja https://ex.pages.dev/loja-a/ e me diga", "https://ex.pages.dev/loja-a.", "https://app.x/p/loja-a"]) assert.equal(jaMandouLink(["oi", t], link, slug), true, t);
  for (const t of ["oi", "https://ex.pages.dev/loja-a-2", "https://ex.pages.dev/loja-b", "https://app.x/p/loja-ab"]) assert.equal(jaMandouLink([t], link, slug), false, t);
  for (const t of TEXTOS_JA_TEM_LINK) assert.match(preencherTexto(t, { "negócio": "Loja" }), /^[^\[\]]+$/);
});
test("nome curto: o da página, ou o cadastrado até o separador", () => {
  for (const [nome, pagina, certo] of [
    ["Barbearia Modelo - Centro - 2ª Avenida", null, "Barbearia Modelo"],
    ["Barbearia Modelo - Cabelo & Barba", "Modelo Barber", "Modelo Barber"],
    ["Padaria Sol | Pães e Doces", "", "Padaria Sol"],
    ["Mercado Bom (Loja 2)", null, "Mercado Bom"],
    ["Hamburgueria Ponto-Chave", null, "Hamburgueria Ponto-Chave"],
    ["Bar - Itapema", null, "Bar - Itapema"],
    ["Armazém 270 - Empório", null, "Armazém 270"],
    ["Empório Armazém", "Armazém 800", "Empório Armazém"],
  ]) assert.equal(nomeCurto(nome, pagina), certo);
});
test("freio dos pedidos para parar: mais de 5%, com pelo menos 20 contatos", () => {
  assert.equal(passouDoLimiteDeParadas(19, 5), false); assert.equal(passouDoLimiteDeParadas(20, 1), false); assert.equal(passouDoLimiteDeParadas(20, 2), true);
});
test("chave do passo", () => assert.equal(chaveDe({ sequencia: "SUMIU", passo: 1, ciclo: "0" }), "SUMIU/1/0"));
