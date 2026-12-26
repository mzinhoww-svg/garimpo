import assert from "node:assert/strict";
import { test } from "node:test";

import { pedidoExplicito } from "../src/lib/regras.ts";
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
