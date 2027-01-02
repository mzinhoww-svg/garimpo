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
test("preço dito por você: só quando não há dúvida de qual é", () => {
  assert.deepEqual(precoDitoPorVoce("De R$ 1.200 por R$ 900", C), { degrau: 2, valor: 90000 });
  assert.deepEqual(precoDitoPorVoce("sai por mil reais", C), { degrau: 1, valor: 100000 });
  assert.deepEqual(precoDitoPorVoce("Tudo bem, mantenho os R$ 1.000 pra você", C), { degrau: 1, valor: 100000 });
  for (const t of ["a hospedagem custa R$ 40", "bom dia", "tenho 900 clientes"]) assert.equal(precoDitoPorVoce(t, C), null, t);
  for (const t of ["Não consigo por R$ 600, o mínimo é R$ 1.000", "O concorrente cobra R$ 800, mas o meu é R$ 1.200", "A hospedagem fica R$ 600 por ano, por fora", "Não faço por R$ 600"]) assert.equal(precoDitoPorVoce(t, C), "duvida", t);
});
test("desconto seu, sem prazo, continua valendo quando uma oferta posterior vence", () => assert.equal(sit([oferta(0, "2027-01-04T10:00"), oferta(1, "2027-01-04T11:00"), oferta(2, "2027-01-04T12:00", "2027-01-05T12:00")]).vigente.valor, 100000));
test("prazo: preenche a lacuna, acrescenta quando falta, não repete", () => {
  const ate = d("2026-12-30T15:00");
  assert.equal(comPrazo("R$ 1.000 até [data e hora].", ate, true), "R$ 1.000 até 30/12 às 15h.");
  assert.equal(comPrazo("Faço por R$ 1.000.", ate, true), "Faço por R$ 1.000. Esse valor vale até 30/12 às 15h.");
  assert.equal(comPrazo("R$ 1.000 até 30/12 às 15h", ate, true), "R$ 1.000 até 30/12 às 15h");
  assert.equal(comPrazo("Oi", ate, false), "Oi");
  // O prazo sai na hora do cliente, e a de outro fuso não passa.
  const SP = "America/Sao_Paulo";
  assert.equal(comPrazo("R$ 1.000 até [data e hora].", ate, true, SP), "R$ 1.000 até 30/12 às 16h.");
  const s = { ...sit([]), fuso: SP };
  assert.equal(lerPreco("R$ 1.200 até 30/12 às 16h", C, s, undefined, [ate]).problema, null);
  assert.ok(lerPreco("R$ 1.200 até 30/12 às 15h", C, s, undefined, [ate]).problema);
});
test("o que a IA lê do preço", () => {
  assert.match(precoParaIa(C, sit([]), true), /Ainda não dissemos o preço/);
  assert.doesNotMatch(precoParaIa(C, sit([]), true), /1\.000|R\$ 800|R\$ 600/);
  const um = precoParaIa(C, sit([oferta(0, "2027-01-04T10:00")], "2027-01-05T10:00"), true);
  assert.match(um, /R\$ 1\.000/); assert.doesNotMatch(um, /R\$ 800|R\$ 600/); assert.match(um, /"cobrar"/);
});

const escapam = [
  "Consigo fazer a 900", "Fecho 700", "Pode ser 750?", "Deixo em 900", "Baixo para 800", "O valor cai para 700", "Rola 800?", "Consigo os 1000", "800 no pix", "1000,00 no pix", "o valor seria 800", "Valor: 800", "preço: 800", "investimento de 800", "fazemos por 850 mesmo", "1,1 mil", "0,9k", "700 paus",
  "Te dou 200 de desconto", "desconto de 300", "Tiro 200 do valor", "Te dou 20%", "10% no pix", "20 por cento", "2 vezes sem juros", "em duas vezes", "50% agora e 50% na entrega", "entrada de 300 e o resto depois", "metade agora e metade depois", "50 por mês", "hospedagem grátis no primeiro ano", "Consigo 800 nesse caso",
];
test("formas comuns de dizer preço, desconto e parcela não passam", () => {
  for (const t of escapam) assert.ok(lerPreco(t, C, sit([])).problema, t);
});
test("número que não é dinheiro continua passando", () => {
  for (const t of ["(65) 99622-7110", "65 99622 7110", "CEP 78000-000", "Rua 13 de Junho, 1200, sala 300", "atende das 08:00 às 18:00", "24/7", "nota 5 e 320 ótimas avaliações", "10 mil seguidores", "80% das pessoas procuram no Google", "100% pronto", "3x mais pedidos", "2 vezes por semana", "voltamos em 2027.", "o exemplo é gratuito", "https://x.pages.dev/800", "fica pronto em até 7 dias", "uma semana", "duas fotos e três cores"]) assert.equal(lerPreco(t, C, sit([])).problema, null, t);
});
test("prazo inventado não sai; o da oferta sai", () => {
  const s = sit([oferta(0, "2027-01-04T10:00"), oferta(1, "2027-01-05T11:00", "2027-01-07T11:00")], "2027-01-06T10:00");
  for (const t of ["R$ 1.000 até sexta às 18h. Fechamos?", "R$ 1.000 só até hoje à noite", "R$ 1.000 até amanhã", "R$ 1.000 até 09/01 às 11h", "R$ 1.000 válido por 24 horas", "R$ 1.200 e fica pronto em 2 dias", "Fica no ar em 24h"]) assert.ok(lerPreco(t, C, s).problema, t);
  for (const t of ["R$ 1.000 vale até 07/01 às 11h", "R$ 1.000 até [data e hora]", "R$ 1.000, no ar em até 7 dias", "R$ 1.000. Pronto em uma semana.", "Te respondo até amanhã"]) assert.equal(lerPreco(t, C, s).problema, null, t);
  assert.equal(lerPreco("Valor: R$ 1.000. Vale até 08/01 às 9h.", C, s, undefined, [d("2027-01-08T09:00")]).problema, null);
});
test("quem já ouviu o preço não muda quando o preço cheio muda", () => {
  const novo = { ...C, degraus: [{ valor: 150000, horas: null }, ...C.degraus.slice(1)] };
  const s = situacaoDoPreco(novo, [oferta(0, "2027-01-04T10:00")], d("2027-01-05T10:00"), d("2027-01-06T12:00"));
  assert.equal(s.vigente.valor, 120000);
  assert.ok(lerPreco("Fica R$ 1.500", novo, s).problema);
  assert.equal(lerPreco("Fica R$ 1.200", novo, s).problema, null);
});
test("quantidade não vira proposta de preço", () => assert.deepEqual(valoresCitados("tenho 850 clientes e 700 seguidores"), []));

test("número do nome do negócio não é preço", () => {
  const com = (nome) => ({ ...sit([]), nome });
  const livre = (nome, t) => assert.equal(lerPreco(t, C, com(nome)).problema, null, `${nome}: ${t}`);
  const barra = (nome, t) => assert.ok(lerPreco(t, C, com(nome)).problema, `${nome}: ${t}`);
  livre("100 Estilo Barbers", "Oi! Montei um site para a 100 Estilo Barbers, posso mandar?");
  livre("100 Estilo Barbers", "Oi, pessoal da 100 Estilo! Tudo bem?");
  livre("Empório 270", "Fiz uma página para o Empório 270.");
  livre("Empório 101 Mercearia e Conveniência", "É do Empório 101?");
  livre("3k conveniência", "Fiz uma página para a 3k Conveniência");
  livre("Mercado & Cia Sol 256", "Oi, Mercado & Cia Sol 256!");
  assert.equal(lerPreco("Para a 100 Estilo Barbers sai por R$ 1.200", C, com("100 Estilo Barbers")).oferta.degrau, 0);
  assert.ok(lerPreco("Oi, 100 Estilo Barbers!", C, sit([])).problema, "sem o nome, continua barrando");
  barra("100 Estilo Barbers", "Para a 100 Estilo Barbers faço por 500");
  barra("100 Estilo Barbers", "Faço por 100");
  barra("100 Estilo Barbers", "Faço por R$ 100 estilo barbers");
  barra("Empório 270", "Faço para o Empório 270 reais");
  barra("Padaria 800", "Faço para a padaria 800 à vista");
  barra("100 Reais Modas", "Fecho em 100 reais");
  barra("100 Por Cento Pão", "Faço 100 por peça");
});
