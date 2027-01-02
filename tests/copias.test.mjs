import assert from "node:assert/strict";
import test from "node:test";

import { ehDiaria, faltaCopia, nomeDeCopia, nomeNovo, sobrando } from "../src/lib/copias-regras.ts";

const dia = (n) => `garimpo-2026-12-${String(n).padStart(2, "0")}.db`;

test("nome segue o dia do negócio (Cuiabá), não o do servidor", () => {
  assert.equal(nomeNovo(new Date("2026-12-28T02:30:05Z"), true), "garimpo-2026-12-27.db");
  assert.equal(nomeNovo(new Date("2026-12-28T04:00:05Z"), false), "garimpo-2026-12-28-000005.db");
});

test("só vale nome gerado aqui", () => {
  for (const n of ["../garimpo-2026-12-27.db", "garimpo.db", ".garimpo-2026-12-27.db.parte", "garimpo-2026-12-27.db-wal", "garimpo-2026-12-27.db\n"]) assert.equal(nomeDeCopia(n), false, n);
  assert.equal(ehDiaria(dia(27)), true);
  assert.equal(ehDiaria("garimpo-2026-12-27-143205.db"), false);
});

test("cópia do dia a partir das 3h; se passou da hora, sai na volta", () => {
  assert.equal(faltaCopia(new Date("2026-12-28T06:59:00Z"), [dia(27)]), false); // 2h59
  assert.equal(faltaCopia(new Date("2026-12-28T07:00:00Z"), [dia(27)]), true); // 3h
  assert.equal(faltaCopia(new Date("2026-12-28T20:00:00Z"), [dia(27)]), true);
  assert.equal(faltaCopia(new Date("2026-12-28T20:00:00Z"), [dia(28)]), false);
  assert.equal(faltaCopia(new Date("2026-12-28T05:00:00Z"), [dia(26)]), true); // a de ontem não saiu
  assert.equal(faltaCopia(new Date("2026-12-28T05:00:00Z"), []), true);
  assert.equal(faltaCopia(new Date("2026-12-28T20:00:00Z"), ["garimpo-2026-12-28-100000.db"]), true); // a feita à mão não conta
});

test("guarda 7 diárias e 5 à mão, por quantidade", () => {
  const diarias = Array.from({ length: 9 }, (_, i) => dia(i + 1));
  const mao = Array.from({ length: 6 }, (_, i) => `garimpo-2026-12-20-10000${i}.db`);
  assert.deepEqual(sobrando([...diarias, ...mao, "outra-coisa.db"]).sort(), [dia(1), dia(2), "garimpo-2026-12-20-100000.db"].sort());
  assert.deepEqual(sobrando(["garimpo-2020-01-01.db"]), []);
});
