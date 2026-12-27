import assert from "node:assert/strict";
import { test } from "node:test";

import { comPrazo, diaEHora, lerPreco, precoDitoPorVoce, precoParaIa, PRECOS_PADRAO as C, precosNoTexto, reais, situacaoDoPreco, validadeDe, valoresCitados } from "../src/lib/precos-regras.ts";

const d = (s) => new Date(`${s}:00-04:00`);
const oferta = (degrau, em, validaAte = null) => ({ degrau, valor: C.degraus[degrau].valor, em: d(em), validaAte: validaAte && d(validaAte) });
const sit = (ofertas, gente, agora = "2027-01-06T12:00") => situacaoDoPreco(C, ofertas, gente ? d(gente) : null, d(agora));
const valores = (t) => precosNoTexto(t).map((p) => p.valor);

test("acha o preço em número e por extenso", () => {
  for (const [t, v] of [
    ["sai por R$ 1.200", 120000], ["R$1200,00 no pix", 120000], ["faço por 800", 80000], ["fica em 1.000 à vista", 100000], ["599 reais", 59900], ["quinhentos reais", 50000],
    ["mil reais", 100000], ["mil e duzentos reais", 120000], ["faço por oitocentos", 80000], ["R$ 1,2 mil", 120000], ["1 mil no pix", 100000], ["500 conto", 50000], ["Consigo por mil.", 100000],
  ]) assert.ok(valores(t).includes(v), `${t}: ${valores(t)}`);
});
test("não confunde com preço", () => {
  for (const t of ["nota 4,8 com 1.250 avaliações", "voltamos em 2027", "https://x.dev/pagar/r$500", "atendemos 200 pessoas por dia", "cem por cento pronto", "mil desculpas", "um site de uma página", "em até 7 dias", "a partir das 14h", "Rua 300, sala 12", "os 3 serviços mais procurados", "vale até 30/12 às 15h", "são duas ou três fotos"]) assert.deepEqual(precosNoTexto(t), [], t);
});
test("desconto em porcentagem e parcela sempre são apontados", () => {
  for (const t of ["60% off", "desconto de 50%", "cinquenta por cento de desconto", "sai pela metade", "metade do preço", "12x de 100", "em 3 vezes", "posso parcelar"]) assert.ok(precosNoTexto(t).some((p) => p.valor === null), t);
});

test("R$ 599, 60% off e quinhentos reais não saem em nenhum momento", () => {
  const todas = [sit([]), sit([oferta(0, "2027-01-04T10:00")], "2027-01-05T10:00"), sit([0, 1, 2, 3].map((g) => oferta(g, "2027-01-04T10:00")), "2027-01-05T10:00")];
  for (const s of todas) for (const t of ["Faço por R$ 599", "Só hoje 60% off", "Fecho em quinhentos reais"]) assert.ok(lerPreco(t, C, s).problema, t);
});
test("primeiro preço é o cheio; desconto antes da proposta não sai", () => {
  assert.equal(lerPreco("O site sai por R$ 1.200", C, sit([])).oferta.degrau, 0);
  for (const v of ["R$ 1.000", "R$ 800", "R$ 600"]) assert.ok(lerPreco(`Faço por ${v}`, C, sit([])).problema, v);
});
test("um degrau por resposta, sem pular", () => {
  const um = [oferta(0, "2027-01-04T10:00")];
  assert.ok(lerPreco("Faço por R$ 1.000", C, sit(um)).problema, "sem resposta da pessoa");
  assert.equal(lerPreco("Faço por R$ 1.000", C, sit(um, "2027-01-05T10:00")).oferta.degrau, 1);
  assert.ok(lerPreco("Faço por R$ 800", C, sit(um, "2027-01-05T10:00")).problema, "pulou");
  const dois = [...um, oferta(1, "2027-01-05T11:00", "2027-01-07T11:00")];
  assert.ok(lerPreco("Faço por R$ 800", C, sit(dois, "2027-01-05T10:00")).problema, "não respondeu à oferta");
  assert.equal(lerPreco("De R$ 1.200 por R$ 800", C, sit(dois, "2027-01-06T10:00")).oferta.degrau, 2);
});
test("oferta em vigor pode ser repetida; vencida não volta", () => {
  const o = [oferta(0, "2027-01-04T10:00"), oferta(1, "2027-01-05T11:00", "2027-01-07T11:00")];
  assert.equal(sit(o).vigente.valor, 100000);
  assert.deepEqual(lerPreco("O de R$ 1.000 ainda vale", C, sit(o)), { problema: null, oferta: null });
  const venceu = sit(o, null, "2027-01-08T10:00");
  assert.equal(venceu.vigente.valor, 120000);
  assert.ok(lerPreco("Faço por R$ 1.000", C, venceu).problema);
});
test("a régua oferece o degrau da vez mesmo sem resposta, e só ele", () => {
  const s = sit([oferta(0, "2027-01-04T10:00")]);
  assert.equal(lerPreco("Consigo por R$ 1.000", C, s, 1).oferta.degrau, 1);
  assert.ok(lerPreco("Consigo por R$ 800", C, s, 2).problema);
});
test("depois do último degrau não há outro", () => assert.equal(sit([0, 1, 2, 3].map((g) => oferta(g, "2027-01-04T10:00")), "2027-01-05T10:00").proximo, null));
test("validade em hora cheia, no horário de Cuiabá", () => {
  assert.equal(diaEHora(validadeDe(48, d("2026-12-28T14:20"))), "30/12 às 15h");
  assert.equal(reais(100000), "R$ 1.000");
  assert.equal(reais(9990), "R$ 99,90");
});
test("valor proposto pela pessoa: aceito entre o próximo degrau e o preço em vigor", () => {
  const s = (v) => situacaoDoPreco(C, [oferta(0, "2027-01-04T10:00"), oferta(1, "2027-01-05T11:00", "2027-01-07T11:00")], d("2027-01-06T10:00"), d("2027-01-06T12:00"), [v]);
  assert.deepEqual(lerPreco("Fechado em R$ 900", C, s(90000)).oferta, { degrau: 2, valor: 90000, horas: 48 });
  assert.ok(lerPreco("Fechado em R$ 700", C, s(70000)).problema);
  assert.ok(lerPreco("Fechado em R$ 900", C, s(85000)).problema);
});
test("valor proposto em conversa solta", () => {
  assert.deepEqual(valoresCitados("faz por 900?"), [90000]);
  assert.deepEqual(valoresCitados("consigo 1.100 no pix"), [110000]);
  assert.deepEqual(valoresCitados("dia 30/12/2026, das 14:00 às 15h"), []);
});
test("preço dito por você: o menor da faixa, no degrau certo", () => {
  assert.deepEqual(precoDitoPorVoce("De R$ 1.200 por R$ 900", C, 0), { degrau: 2, valor: 90000 });
  assert.deepEqual(precoDitoPorVoce("sai por mil reais", C, 0), { degrau: 1, valor: 100000 });
  assert.equal(precoDitoPorVoce("sai por mil reais", C, 1), null);
  assert.equal(precoDitoPorVoce("a hospedagem custa R$ 40", C, -1), null);
  assert.equal(precoDitoPorVoce("bom dia", C, -1), null);
});
test("desconto seu, sem prazo, continua valendo quando uma oferta posterior vence", () => assert.equal(sit([oferta(0, "2027-01-04T10:00"), oferta(1, "2027-01-04T11:00"), oferta(2, "2027-01-04T12:00", "2027-01-05T12:00")]).vigente.valor, 100000));
test("prazo: preenche a lacuna, acrescenta quando falta, não repete", () => {
  const ate = d("2026-12-30T15:00");
  assert.equal(comPrazo("R$ 1.000 até [data e hora].", ate, true), "R$ 1.000 até 30/12 às 15h.");
  assert.equal(comPrazo("Faço por R$ 1.000.", ate, true), "Faço por R$ 1.000. Esse valor vale até 30/12 às 15h.");
  assert.equal(comPrazo("R$ 1.000 até 30/12 às 15h", ate, true), "R$ 1.000 até 30/12 às 15h");
  assert.equal(comPrazo("Oi", ate, false), "Oi");
});
test("o que a IA lê do preço", () => {
  assert.match(precoParaIa(C, sit([]), true), /Ainda não dissemos o preço/);
  assert.doesNotMatch(precoParaIa(C, sit([]), true), /1\.000|R\$ 800|R\$ 600/);
  const um = precoParaIa(C, sit([oferta(0, "2027-01-04T10:00")], "2027-01-05T10:00"), true);
  assert.match(um, /R\$ 1\.000/); assert.doesNotMatch(um, /R\$ 800|R\$ 600/); assert.match(um, /"cobrar"/);
});
