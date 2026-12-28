import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("o log do WhatsApp não mostra as chaves da sessão", () => {
  const sessao = `{ indexInfo: { closed: -1 }, currentRatchet: { rootKey: Buffer.from("SEGREDO"), ephemeralKeyPair: { privKey: Buffer.from("SEGREDO"), pubKey: "SEGREDO" } } }`;
  const p = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--input-type=module", "-e", `
    import "./servicos/whatsapp/src/log-seguro.ts";
    const s = ${sessao};
    for (const nivel of ["log", "info", "warn", "error", "debug", "dir"]) console[nivel]("Closing session:", s, [s], () => s);
    console.dir(s);
    const e = Object.assign(new Error("caiu de verdade"), { sessao: s });
    console.error("[whatsapp] erro:", e);
    console.log("[whatsapp] conectado", 1);
  `], { encoding: "utf8" });
  const r = p.stdout + p.stderr;
  assert.equal(p.status, 0, r);
  assert.match(r, /caiu de verdade/);
  assert.match(r, /Closing session: \[oculto\]/);
  assert.match(r, /\[whatsapp\] conectado 1/);
  assert.doesNotMatch(r, /privKey|rootKey|SEGREDO|53 45 47/);
});
