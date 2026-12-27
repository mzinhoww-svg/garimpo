import assert from "node:assert/strict";
import { test } from "node:test";

import { chanceDeSerMelhor, partes, placarDe, resultadosDe, saemDoAr, tendencia } from "../src/lib/aprendizado-regras.ts";

const d = (s) => new Date(`${s}:00-04:00`);
const nada = { respostas: [], paradas: [], visitas: [], propostas: [], vendas: [], nossas: [] };
const envio = (id, em) => ({ id, em: d(em), eventoId: `e${id}` });
const placar = (enviados, respostas, paradas = 0, maduros = enviados) => ({ enviados, maduros, respostas, visitas: 0, propostas: 0, vendas: 0, paradas });
const AGORA = d("2027-02-01T10:00");

test("resposta conta para o último envio, e só em até 7 dias", () => {
  const dois = [envio("1", "2027-01-04T10:00"), envio("2", "2027-01-08T10:00")];
  const r = resultadosDe(dois, { ...nada, respostas: [d("2027-01-09T10:00")] }, AGORA);
  assert.deepEqual(r.map((x) => x.resposta), [false, true]);
  assert.equal(resultadosDe([dois[1]], { ...nada, respostas: [d("2027-01-15T10:01")] }, AGORA)[0].resposta, false);
  assert.equal(resultadosDe([dois[1]], { ...nada, respostas: [d("2027-01-07T10:00")] }, AGORA)[0].resposta, false);
});
test("o prazo é igual para todos: receber o passo seguinte não fecha antes", () => {
  const r = resultadosDe([envio("1", "2027-01-04T10:00"), envio("2", "2027-01-08T10:00")], nada, d("2027-01-09T10:00"));
  assert.deepEqual(r.map((x) => x.fechado), [false, false]);
});
test("se alguém escreveu depois da régua, a resposta é àquela mensagem", () => {
  const a = { ...nada, respostas: [d("2027-01-06T10:00")], nossas: [{ id: "e1", em: d("2027-01-04T10:01") }, { id: "x", em: d("2027-01-05T10:00") }] };
  assert.equal(resultadosDe([envio("1", "2027-01-04T10:00")], a, AGORA)[0].resposta, false);
  assert.equal(resultadosDe([envio("1", "2027-01-04T10:00")], { ...a, nossas: a.nossas.slice(0, 1) }, AGORA)[0].resposta, true);
});
test("pedido para parar não é resposta", () => {
  const [r] = resultadosDe([envio("1", "2027-01-04T10:00")], { ...nada, respostas: [d("2027-01-04T11:00")], paradas: [d("2027-01-04T11:00")] }, AGORA);
  assert.deepEqual([r.resposta, r.parada], [false, true]);
});
test("visita, proposta e venda entram; a taxa só usa envio com o prazo encerrado", () => {
  const es = [envio("1", "2027-01-04T10:00"), envio("2", "2027-01-31T10:00")];
  const rs = resultadosDe(es, { ...nada, respostas: [d("2027-01-31T11:00")], visitas: [d("2027-01-05T10:00")], propostas: [d("2027-01-06T10:00")], vendas: [d("2027-01-07T10:00")] }, AGORA);
  assert.deepEqual(placarDe(rs), { enviados: 2, maduros: 1, respostas: 0, visitas: 1, propostas: 1, vendas: 1, paradas: 0 });
  assert.equal(rs[1].resposta, true);
});

test("chance de ser melhor: bate com a conta por amostragem", () => {
  assert.ok(Math.abs(chanceDeSerMelhor(placar(0, 0), placar(0, 0)) - 0.5) < 1e-9);
  assert.ok(Math.abs(chanceDeSerMelhor(placar(40, 4), placar(40, 9)) + chanceDeSerMelhor(placar(40, 9), placar(40, 4)) - 1) < 1e-9);
  // Beta(2,1) contra Beta(1,1): 2/3.
  assert.ok(Math.abs(chanceDeSerMelhor(placar(1, 1), placar(0, 0)) - 2 / 3) < 1e-9);
  assert.ok(chanceDeSerMelhor(placar(3000, 600), placar(3000, 300)) > 0.999);
});
test("antes de 30 envios fechados as versões se revezam; depois, ninguém passa de 80%", () => {
  assert.equal(partes(placar(29, 0), placar(200, 60)), null);
  assert.deepEqual(partes(placar(100, 0), placar(100, 40)).map((x) => +x.toFixed(2)), [0.2, 0.8]);
  assert.ok(Math.abs(partes(placar(30, 6), placar(30, 6))[0] - 0.5) < 1e-9);
});

test("sai do ar: perdeu com 60 envios, ou incomodou com 20", () => {
  const v = (id, p, texto = "") => ({ id, placar: p, texto });
  const quem = (...vs) => saemDoAr(vs).map((s) => `${s.versao.id} ${s.situacao}`);
  assert.deepEqual(quem(v("A", placar(60, 3)), v("B", placar(60, 15))), ["A RETIRADA"]);
  assert.deepEqual(quem(v("A", placar(59, 0)), v("B", placar(60, 30))), []);
  assert.deepEqual(quem(v("A", placar(60, 6)), v("B", placar(60, 8))), []);
  assert.deepEqual(quem(v("A", placar(200, 0))), [], "a única que resta não sai por perder");
  assert.deepEqual(quem(v("A", placar(20, 5, 2)), v("B", placar(20, 5, 1))), ["A SUSPENSA"]);
  assert.deepEqual(quem(v("A", placar(19, 5, 3))), []);
  assert.deepEqual(quem(v("A", placar(20, 5, 2, 0))), ["A SUSPENSA"], "pedido para parar conta na hora");
  assert.deepEqual(quem(v("A", placar(60, 3)), v("B", placar(60, 15, 9))), ["B SUSPENSA"], "sobrou uma: ela fica");
  assert.deepEqual(quem(v("A", placar(60, 3), "Atualizei: [link atualizado]"), v("B", placar(60, 15))), [], "públicos diferentes não se comparam");
});

test("simulação: 10% contra 20% favorece a segunda", () => {
  let x = 7;
  const sorte = () => ((x = (Math.imul(x, 1103515245) + 12345) >>> 0) >>> 8) / 2 ** 24;
  let [favorecidas, erradas, envios] = [0, 0, [0, 0]];
  for (let rodada = 0; rodada < 200; rodada++) {
    const vs = [placar(0, 0), placar(0, 0)];
    for (let i = 0; i < 400; i++) {
      if (i % 10 === 0 && saemDoAr(vs.map((p) => ({ placar: p, texto: "" }))).length) break;
      const p = partes(vs[0], vs[1]);
      const k = p ? (sorte() < p[0] ? 0 : 1) : vs[0].enviados <= vs[1].enviados ? 0 : 1;
      vs[k].enviados++; vs[k].maduros++;
      if (sorte() < [0.1, 0.2][k]) vs[k].respostas++;
    }
    const [s] = saemDoAr(vs.map((p, k) => ({ k, placar: p, texto: "" })));
    if (vs[1].enviados > vs[0].enviados || s?.versao.k === 0) favorecidas++;
    if (s?.versao.k === 1) erradas++;
    envios = envios.map((e, k) => e + vs[k].enviados);
  }
  assert.ok(favorecidas > 160, `favoreceu a melhor em ${favorecidas} de 200`);
  assert.ok(erradas <= 10, `tirou a melhor em ${erradas} de 200`);
  assert.ok(envios[1] > envios[0] * 1.3, `${envios}`);
});
test("no painel é tendência, nunca vencedora", () => {
  assert.match(tendencia(placar(10, 1), placar(10, 5)), /cedo/);
  assert.match(tendencia(placar(60, 3), placar(60, 15)), /Tendência: a versão B/);
  assert.match(tendencia(placar(60, 10), placar(60, 11)), /Sem diferença/);
});
