import assert from "node:assert/strict";
import { test } from "node:test";

import { pareceAutomatica } from "../src/lib/regras.ts";
import { textoDa, tiposIgnorados } from "../servicos/whatsapp/src/texto.ts";

const de = (message) => textoDa({ message })?.texto;
const ESPERADO = "Como ajudar?\n[botões do atendimento automático]\n- Cardápio\n- Falar com atendente";
const rotulos = ["Cardápio", "Falar com atendente"];

test("menus com botões e listas chegam em texto e contam como robô", () => {
  const formas = [
    { buttonsMessage: { contentText: "Como ajudar?", buttons: rotulos.map((displayText) => ({ buttonText: { displayText } })) } },
    { listMessage: { description: "Como ajudar?", sections: [{ rows: rotulos.map((title) => ({ title })) }] } },
    { templateMessage: { hydratedTemplate: { hydratedContentText: "Como ajudar?", hydratedButtons: [{ quickReplyButton: { displayText: rotulos[0] } }, { urlButton: { displayText: rotulos[1] } }] } } },
    { interactiveMessage: { body: { text: "Como ajudar?" }, nativeFlowMessage: { buttons: rotulos.map((display_text) => ({ name: "quick_reply", buttonParamsJson: JSON.stringify({ display_text }) })) } } },
    { interactiveMessage: { body: { text: "Como ajudar?" }, nativeFlowMessage: { buttons: [{ name: "single_select", buttonParamsJson: JSON.stringify({ title: "Opções", sections: [{ rows: rotulos.map((title) => ({ title })) }] }) }] } } },
    { pollCreationMessageV3: { name: "Como ajudar?", options: rotulos.map((optionName) => ({ optionName })) } },
  ];
  for (const f of formas) {
    assert.equal(de(f), ESPERADO, Object.keys(f)[0]);
    assert.equal(de({ viewOnceMessage: { message: f } }), ESPERADO);
  }
  assert.ok(pareceAutomatica(ESPERADO));
});

test("texto comum segue igual; o que não se lê aparece só pelo nome do tipo", () => {
  assert.equal(de({ conversation: "oi" }), "oi");
  assert.equal(de({ ephemeralMessage: { message: { extendedTextMessage: { text: "oi" } } } }), "oi");
  assert.equal(de({ interactiveMessage: { body: { text: "Só um aviso" }, nativeFlowMessage: { buttons: [{ buttonParamsJson: "{" }] } } }), "Só um aviso");
  assert.equal(textoDa({ message: { reactionMessage: { text: "👍" } } }), null);
  assert.deepEqual(tiposIgnorados({ message: { reactionMessage: { text: "👍" }, messageContextInfo: {} } }), []);
  assert.deepEqual(tiposIgnorados({ message: { orderMessage: { message: "segredo" } } }), ["orderMessage"]);
});
