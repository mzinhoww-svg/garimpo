import assert from "node:assert/strict";
import { test } from "node:test";

import { abrirPor, chaveCidade, contar, fichaDe, inicioDaSemana, LISTAS, listaDe, painelDe, periodoDe, periodosDoResumo, textoDoResumo, vezDoResumo } from "../src/lib/vendas-regras.ts";

const d = (s) => new Date(`${s}:00-04:00`);
const C = "2027-01-04T10:00"; // segunda
let n = 0;
const fatos = (x = {}) => ({ id: `n${++n}`, nome: "Loja", categoria: "Dentista", cidade: "Cuiabá", etapa: "CONTATADO", etapaEm: null, valorFechado: null, nossas: [{ em: d(C), texto: "oi" }], respostas: [], paradas: [], previas: [], visitas: [], ofertas: [], pagamentos: [], ligacoes: [], envios: [], custoMicro: 0, ...x });
const ficha = (x) => fichaDe(fatos(x));
const paga = (valor, em = "2027-01-20T10:00", x = {}) => ficha({ respostas: [d("2027-01-05T10:00")], ofertas: [{ degrau: 0 }], pagamentos: [{ valor, em: d(em) }], etapa: "FECHADO", ...x });
const TUDO = { de: null, ate: d("2030-01-01T00:00"), nome: "Tudo" };

test("resposta: em até 7 dias da nossa última mensagem", () => {
  assert.equal(ficha({ respostas: [d("2027-01-11T09:59")] }).respondeu, true);
  assert.equal(ficha({ respostas: [d("2027-01-11T10:01")] }).respondeu, false);
  assert.equal(ficha({ nossas: [{ em: d(C), texto: "" }, { em: d("2027-01-12T10:00"), texto: "" }], respostas: [d("2027-01-14T10:00")] }).respondeu, true);
  assert.equal(ficha({ respostas: [d("2027-01-03T10:00")] }).respondeu, false, "antes do contato");
  assert.equal(fichaDe(fatos({ nossas: [] })), null);
});
test("pedido para parar não é resposta, mas o que veio antes dele é", () => {
  const p = d("2027-01-05T10:00");
  assert.deepEqual([ficha({ respostas: [p], paradas: [d("2027-01-05T10:01")] })].map((f) => [f.respondeu, f.parou])[0], [false, true]);
  assert.equal(ficha({ respostas: [d("2027-01-04T12:00"), p], paradas: [d("2027-01-05T10:01")] }).respondeu, true);
});
test("prévia: recebeu o link, viu, e visita de antes do contato não conta", () => {
  const previas = [{ slug: "clinica-x", linkPublico: null, enviada: false }];
  assert.equal(ficha({ previas }).link, false);
  assert.equal(ficha({ previas, nossas: [{ em: d(C), texto: "veja https://a.b/p/clinica-x" }] }).link, true);
  const f = ficha({ previas, visitas: [d("2027-01-04T11:00")] });
  assert.deepEqual([f.link, f.viu], [true, true]);
  assert.equal(ficha({ previas, visitas: [d("2027-01-03T11:00")] }).viu, false);
});
test("as etapas nunca passam de 100%", () => {
  const fs = [paga(100000), ficha({ etapa: "FECHADO", valorFechado: 80000, etapaEm: d("2027-01-09T10:00") }), ficha({ ofertas: [{ degrau: 0 }] }), ficha({ ofertas: [{ degrau: 0 }], respostas: [d("2027-01-25T10:00")] })];
  const c = contar(fs, 120000);
  assert.deepEqual([c.contatados, c.responderam, c.proposta, c.pagaram], [4, 3, 3, 2]);
  for (const t of Object.values(c.taxas)) assert.ok(t === null || (t >= 0 && t <= 1));
});
test("desconto médio, custo por venda e ligações", () => {
  const c = contar([paga(120000), paga(60000, undefined, { custoMicro: 3e6, ligacoes: [{ atendeu: true }, { atendeu: false }], ofertas: [{ degrau: 3 }] }), ficha({ custoMicro: 1e6 })], 120000);
  assert.equal(c.descontoMedio, 0.25); assert.equal(c.custoPorVendaMicro, 2e6); assert.equal(c.valorPago, 180000);
  assert.deepEqual([c.totalLigacoes, c.atendidas, c.ligacoes, c.desconto], [2, 1, 1, 1]);
  const vazio = contar([], 120000);
  assert.deepEqual([vazio.taxas.resposta, vazio.descontoMedio, vazio.custoPorVendaMicro], [null, null, null]);
});

const VARIAS = [
  paga(100000), ficha({ nome: "Burger", categoria: "Hamburgueria", cidade: "cuiaba - MT" }), ficha({ categoria: "Oficina", cidade: "Várzea Grande", nossas: [{ em: d("2027-01-13T15:00"), texto: "" }] }),
  ficha({ categoria: null, cidade: null, envios: [{ sequencia: "SEM_RESPOSTA", versao: "A" }, { sequencia: "PROPOSTA", versao: "B" }] }), ficha({ respostas: [d("2027-01-05T10:00")], paradas: [d("2027-01-08T10:00")] }),
];
test("cada total é o tamanho da lista; a soma dos grupos é o total", () => {
  const p = painelDe(VARIAS, TUDO, {}, 120000);
  for (const k of Object.keys(LISTAS)) {
    assert.equal(p.contas[k], listaDe(p, k).length, k);
    for (const corte of ["ramo", "cidade", "semana", "faixa"]) assert.equal(abrirPor(p.fichas, corte, 120000).reduce((s, g) => s + g.contas[k], 0), p.contas[k], `${corte} ${k}`);
  }
  assert.equal(abrirPor(p.fichas, "cidade", 1).length, 3);
  assert.equal(chaveCidade("Cuiabá, MT"), chaveCidade("cuiaba - MT"));
});
test("cada grupo bate com o filtro dele", () => {
  const p = painelDe(VARIAS, TUDO, {}, 120000);
  for (const corte of ["ramo", "cidade", "faixa", "sequencia"]) for (const g of abrirPor(p.fichas, corte, 120000)) assert.deepEqual(painelDe(VARIAS, TUDO, { [corte]: g.chave }, 120000).contas, g.contas, `${corte} ${g.chave}`);
  assert.equal(painelDe(VARIAS, TUDO, { sequencia: "PROPOSTA", versao: "A" }, 1).fichas.length, 0, "a versão é a daquela sequência");
  assert.equal(painelDe(VARIAS, TUDO, { versao: "A" }, 1).fichas.length, 1);
});
test("venda conta no grupo do primeiro contato; o dinheiro, na semana em que entrou", () => {
  const semana = (s) => painelDe(VARIAS, periodoDe({ de: s, ate: new Date(d(`${s}T12:00`).getTime() + 6 * 864e5).toISOString().slice(0, 10) }), {}, 120000);
  assert.deepEqual([semana("2027-01-04").contas.pagaram, semana("2027-01-04").recebidos.length], [1, 0]);
  assert.deepEqual([semana("2027-01-18").contas.pagaram, semana("2027-01-18").valorRecebido], [0, 100000]);
});
test("períodos: semana começa na segunda, no fuso de Cuiabá", () => {
  assert.equal(inicioDaSemana(d("2027-01-10T23:59")).toISOString(), d("2027-01-04T00:00").toISOString());
  assert.equal(inicioDaSemana(d("2027-01-11T00:00")).toISOString(), d("2027-01-11T00:00").toISOString());
  assert.equal(periodoDe({ p: "4sem" }, d("2027-01-27T10:00")).de.toISOString(), d("2027-01-04T00:00").toISOString());
  assert.equal(periodoDe({ p: "xx", de: "lixo" }).id, "4sem");
  assert.equal(periodoDe({ de: "2027-01-04" }, d("2027-01-27T10:00")).ate.toISOString(), d("2027-01-28T00:00").toISOString());
  assert.deepEqual([periodoDe({ ate: "2027-01-04" }).de, periodoDe({ ate: "2027-01-04" }).nome], [null, "Até 04/01"]);
  assert.equal(periodoDe({ de: "2027-01-04", ate: "2027-01-01" }).id, "4sem");
  const p = periodoDe({ de: "2027-01-04", ate: "2027-01-10" });
  assert.equal(p.ate.toISOString(), d("2027-01-11T00:00").toISOString()); assert.equal(p.nome, "04/01 a 10/01");
});
test("resumo da semana: segunda ou terça, das 8h às 20h, com os números do painel", () => {
  assert.equal(vezDoResumo(d("2027-01-11T07:59")), null);
  assert.equal(vezDoResumo(d("2027-01-11T08:00")), "2027-01-11");
  assert.equal(vezDoResumo(d("2027-01-12T19:59")), "2027-01-11");
  assert.equal(vezDoResumo(d("2027-01-13T09:00")), null);
  assert.equal(vezDoResumo(d("2027-01-10T09:00")), null);
  const s = painelDe(VARIAS, periodoDe({ de: "2027-01-04", ate: "2027-01-10" }), {}, 120000);
  const t = textoDoResumo(s, painelDe(VARIAS, periodoDe({ de: "2026-12-14", ate: "2027-01-10" }), {}, 120000), 5, "https://x");
  assert.match(t, new RegExp(`Contatados: ${s.contas.contatados}\\nResponderam: ${s.contas.responderam} \\(25%\\)`)); assert.match(t, /Pagaram: 1, R\$ 1\.000/); assert.match(t, /Nenhuma venda/); assert.match(t, /Desconto médio: 17%/);
});
test("dois pagamentos em semanas diferentes entram cada um na sua", () => {
  const f = [ficha({ pagamentos: [{ valor: 60000, em: d("2027-01-06T10:00") }, { valor: 50000, em: d("2027-01-13T10:00") }] })];
  assert.deepEqual(["2027-01-04", "2027-01-11"].map((de) => painelDe(f, periodoDe({ de, ate: de.replace("04", "10").replace("11", "17") }), {}, 1).valorRecebido), [60000, 50000]);
});
test("resumo cobre a semana passada e as quatro últimas", () => {
  const { semana, mes } = periodosDoResumo(d("2027-01-11T08:00"));
  assert.deepEqual([semana.nome, mes.nome], ["04/01 a 10/01", "14/12 a 10/01"]);
});
test("dinheiro recebido por fora soma ao Pix, e a mesma venda não conta duas vezes", () => {
  const x = (valorFechado) => ficha({ etapa: "FECHADO", etapaEm: d("2027-01-06T10:00"), valorFechado, pagamentos: [{ valor: 20000, em: d("2027-01-13T10:00") }] });
  assert.equal(x(120000).pago, 120000);
  assert.deepEqual(x(120000).pagamentos.map((p) => p.valor), [20000, 100000]);
  assert.equal(x(20000).pagamentos.length, 1);
  assert.equal(x(null).pago, 20000);
});
test("quem ouviu o preço e só pediu para parar não respondeu nem recebeu proposta", () => {
  const f = ficha({ ofertas: [{ degrau: 0 }], respostas: [d("2027-01-04T11:00")], paradas: [d("2027-01-04T11:01")] });
  assert.deepEqual([f.respondeu, f.proposta, f.parou], [false, false, true]);
});
test("por sequência com filtro de versão, a linha bate com o clique", () => {
  const fs = [ficha({ envios: [{ sequencia: "SEM_RESPOSTA", versao: "A" }, { sequencia: "PROPOSTA", versao: "B" }] })];
  assert.deepEqual(abrirPor(fs, "sequencia", 1, { versao: "A" }).map((g) => g.chave), ["SEM_RESPOSTA"]);
});
test("datas impossíveis e cidade com a sigla do estado", () => {
  for (const de of ["2027-02-31", "0001-01-01"]) assert.equal(periodoDe({ de, ate: "2027-12-01" }).de, null);
  for (const c of ["Cuiabá-MT", "Cuiabá MT", "Cuiabá/MT"]) assert.equal(chaveCidade(c), "cuiaba", c);
  assert.equal(contar([paga(180000)], 120000).descontoMedio, 0);
});
