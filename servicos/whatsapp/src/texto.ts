/** O que uma mensagem do WhatsApp diz, em texto. Puro: sem Baileys em tempo de execução. */
import type { WAMessage } from "@whiskeysockets/baileys";

type Conteudo = NonNullable<WAMessage["message"]>;

/** Só um atendimento automático manda botões ou lista. O Garimpo reconhece esta linha como robô. */
export const MARCA_BOTOES = "[botões do atendimento automático]";

const ENVELOPES = ["ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension", "documentWithCaptionMessage", "editedMessage"] as const;
export function semEnvelope(c: Conteudo): Conteudo {
  for (let i = 0; i < 5; i++) {
    const dentro = ENVELOPES.map((k) => c[k]?.message).find(Boolean);
    if (!dentro) break;
    c = dentro;
  }
  return c;
}

const junta = (...t: (string | null | undefined)[]) => t.map((x) => x?.trim()).filter(Boolean).join("\n");

/** Rótulos de um botão "nativo": cada um traz um JSON com o texto dele, ou com as linhas de uma lista. */
function rotulosNativos(json: string | null | undefined): string[] {
  try {
    const p = JSON.parse(json || "{}") as { display_text?: string; sections?: { rows?: { title?: string }[] }[] };
    const linhas = (p.sections ?? []).flatMap((s) => s.rows ?? []).map((r) => r.title ?? "");
    return linhas.length ? linhas : [p.display_text ?? ""];
  } catch {
    return [];
  }
}

function comBotoes(msg: Conteudo): string | null {
  let corpo = "";
  let opcoes: (string | null | undefined)[] = [];
  const b = msg.buttonsMessage;
  const l = msg.listMessage;
  const t = msg.templateMessage;
  const h = t?.hydratedTemplate ?? t?.hydratedFourRowTemplate;
  const i = msg.interactiveMessage ?? t?.interactiveMessageTemplate;
  const enquete = msg.pollCreationMessage ?? msg.pollCreationMessageV2 ?? msg.pollCreationMessageV3;
  if (b) [corpo, opcoes] = [junta(b.text, b.contentText, b.footerText), (b.buttons ?? []).map((x) => x.buttonText?.displayText)];
  else if (l) [corpo, opcoes] = [junta(l.title, l.description, l.footerText), (l.sections ?? []).flatMap((s) => s.rows ?? []).map((r) => r.title)];
  else if (h) [corpo, opcoes] = [junta(h.hydratedTitleText, h.hydratedContentText, h.hydratedFooterText), (h.hydratedButtons ?? []).map((x) => x.quickReplyButton?.displayText ?? x.urlButton?.displayText ?? x.callButton?.displayText)];
  else if (i) [corpo, opcoes] = [junta(i.header?.title, i.body?.text, i.footer?.text), (i.nativeFlowMessage?.buttons ?? []).flatMap((x) => rotulosNativos(x.buttonParamsJson))];
  else if (enquete) [corpo, opcoes] = [junta(enquete.name), (enquete.options ?? []).map((x) => x.optionName)];
  else return null;
  const lista = opcoes.map((x) => x?.trim()).filter(Boolean).map((x) => `- ${x}`);
  return junta(corpo, lista.length ? [MARCA_BOTOES, ...lista].join("\n") : null) || null;
}

export function textoDa(m: WAMessage): { texto: string; tipo: string } | null {
  if (!m.message) return null;
  const msg = semEnvelope(m.message);
  if (msg.conversation) return { texto: msg.conversation, tipo: "texto" };
  if (msg.extendedTextMessage?.text) return { texto: msg.extendedTextMessage.text, tipo: "texto" };
  if (msg.imageMessage) return { texto: msg.imageMessage.caption || "[imagem]", tipo: "imagem" };
  if (msg.videoMessage) return { texto: msg.videoMessage.caption || "[vídeo]", tipo: "video" };
  if (msg.audioMessage) return { texto: "[áudio]", tipo: "audio" };
  if (msg.documentMessage) return { texto: msg.documentMessage.caption || `[documento${msg.documentMessage.fileName ? `: ${msg.documentMessage.fileName}` : ""}]`, tipo: "documento" };
  if (msg.stickerMessage) return { texto: "[figurinha]", tipo: "figurinha" };
  if (msg.contactMessage) return { texto: "[contato]", tipo: "contato" };
  if (msg.locationMessage) return { texto: "[localização]", tipo: "localizacao" };
  if (msg.buttonsResponseMessage?.selectedDisplayText) return { texto: msg.buttonsResponseMessage.selectedDisplayText, tipo: "texto" };
  if (msg.listResponseMessage?.title) return { texto: msg.listResponseMessage.title, tipo: "texto" };
  const botoes = comBotoes(msg);
  return botoes ? { texto: botoes, tipo: "texto" } : null;
}

/** Mensagens de controle, sem nada para ler. */
const CONTROLE = new Set(["messageContextInfo", "senderKeyDistributionMessage", "protocolMessage", "reactionMessage", "encReactionMessage", "pollUpdateMessage", "keepInChatMessage", "pinInChatMessage", "deviceSentMessage"]);
/** Tipos que não sabemos ler, só o nome (nunca o conteúdo), para o log. */
export const tiposIgnorados = (m: WAMessage): string[] => (m.message ? Object.entries(semEnvelope(m.message)).filter(([k, v]) => v && !CONTROLE.has(k)).map(([k]) => k) : []);
