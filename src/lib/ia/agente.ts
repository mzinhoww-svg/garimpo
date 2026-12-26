import "server-only";

import { after } from "next/server";

import { avisarDono, type CodigoAviso } from "@/lib/avisos";
import { bloquearContato, TEXTO_PARAR } from "@/lib/bloqueios";
import { configGeral } from "@/lib/config";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { db } from "@/lib/db";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { chamarIa, ErroIa, iaLigada } from "@/lib/ia/modelo";
import { checarTexto } from "@/lib/lista-negra";
import { registrarEvento } from "@/lib/negocios";
import { inicioDoDia } from "@/lib/regras";
import { vozLigada } from "@/lib/voz";
import { lerAgente } from "@/lib/ia/config";

/**
 * A IA que responde as conversas (issue #2). Quando chega uma resposta humana:
 *   espera um atraso humano → confere se ninguém respondeu nesse meio tempo →
 *   monta o contexto (skills ativas, lista negra, ficha, conversa) → pede a
 *   resposta → passa pela lista negra (reescreve até 2 vezes) → envia pelas
 *   mesmas travas da API (modo automático) ou deixa rascunho (modo rascunho).
 * Nunca responde resposta automática, conversa parada ou quem pediu humano.
 */

type Decisao = { acao: "responder" | "aguardar" | "humano" | "parar"; mensagem?: string; nota?: string };

const pendentes = new Set<string>();
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chamado por receberMensagem. Não bloqueia o webhook. */
export function agendarResposta(negocioId: string, eventoId: string, veioDeAudio: boolean) {
  const tarefa = async () => {
    const cfg = await lerAgente();
    if (cfg.modo === "desligado" || !(await iaLigada())) return avisarDono(negocioId, "ia_desligada", "Respondeu, e a IA está desligada. Responda você.");
    const { lerTravas } = await import("@/lib/travas");
    const seg = (await lerTravas()).iaAtraso.ligado ? cfg.atrasoMinSeg + Math.random() * Math.max(0, cfg.atrasoMaxSeg - cfg.atrasoMinSeg) : 3;
    await dorme(seg * 1000);
    await responderAgora(negocioId, { eventoId, veioDeAudio }).catch(async (e) => {
      console.error("[ia]", e instanceof Error ? e.message : e);
      await avisarDono(negocioId, "ia_parou", "A IA falhou ao responder. Responda você.");
    });
  };
  try {
    after(tarefa);
  } catch {
    void tarefa();
  }
}

export type ResultadoIa = { feito: "enviada" | "rascunho" | "aguardar" | "humano" | "ignorado"; mensagem: string; texto?: string; eventoId?: string };

/**
 * Gera (e, no modo automático, envia) a resposta para um negócio.
 * `forcarRascunho`: só sugere (botão "Sugerir com IA" no painel), qualquer que seja o modo.
 */
export async function responderAgora(negocioId: string, opcoes: { eventoId?: string; veioDeAudio?: boolean; forcarRascunho?: boolean; instrucao?: string } = {}): Promise<ResultadoIa> {
  if (pendentes.has(negocioId)) return { feito: "ignorado", mensagem: "A IA já está escrevendo para este negócio." };
  pendentes.add(negocioId);
  try {
    return await responder(negocioId, opcoes);
  } finally {
    pendentes.delete(negocioId);
  }
}

async function responder(negocioId: string, o: { eventoId?: string; veioDeAudio?: boolean; forcarRascunho?: boolean; instrucao?: string }): Promise<ResultadoIa> {
  const cfg = await lerAgente();
  const n = await db.negocio.findUnique({
    where: { id: negocioId },
    include: {
      eventos: { where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA", "NOTA"] } }, orderBy: { criadoEm: "desc" }, take: 40 },
      previas: { where: { status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1 },
    },
  });
  if (!n) return { feito: "ignorado", mensagem: "Negócio não encontrado." };

  if (!o.forcarRascunho) {
    if (n.conversaPausada) return { feito: "ignorado", mensagem: "Conversa parada." };
    if (n.etapa === "DESCARTADO" || n.etapa === "FECHADO") return { feito: "ignorado", mensagem: "Negócio fora da conversa." };
    const ultima = n.eventos.find((e) => e.tipo !== "NOTA");
    // Chegou outra mensagem (ou alguém respondeu) durante a espera: a vez é de outro job.
    if (o.eventoId && ultima?.id !== o.eventoId) return { feito: "ignorado", mensagem: "A conversa andou durante a espera." };
    if (ultima?.tipo !== "RESPOSTA_RECEBIDA" || ultima.automatica) return { feito: "ignorado", mensagem: "Nada humano para responder." };
    const [hojeConversa, hojeTotal] = await Promise.all([
      db.evento.count({ where: { negocioId, porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
      db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    ]);
    const { lerTravas } = await import("@/lib/travas");
    const tv = await lerTravas();
    if (tv.iaPorConversa.ligado && hojeConversa >= cfg.limitePorConversa) return nota(negocioId, `IA parou: ${cfg.limitePorConversa} mensagens hoje nesta conversa. Assuma daqui.`);
    if (tv.iaPorDia.ligado && hojeTotal >= cfg.limiteDia) return nota(negocioId, `IA parou: limite de ${cfg.limiteDia} mensagens por dia.`);
  }

  const sistema = await montarSistema(cfg.instrucoes);
  const conversa = [...n.eventos].reverse();
  const historico = conversa
    .map((e) => {
      const quem = e.tipo === "NOTA" ? "[nota interna]" : e.tipo === "MENSAGEM_ENVIADA" ? "NÓS" : "LEAD";
      const txt = e.midia === "audio" ? `(áudio) ${e.transcricao ?? "[sem transcrição]"}` : e.texto;
      return `${quem}${e.automatica ? " (resposta automática)" : ""}: ${txt}`;
    })
    .join("\n");
  const base = (await configGeral()).appUrl || process.env.APP_URL || "";
  const ficha = [
    `Negócio: ${n.nome}`,
    n.categoria && `Categoria: ${n.categoria}`,
    n.cidade && `Cidade: ${n.cidade}`,
    n.nota && `Nota no Google: ${n.nota} (${n.avaliacoes ?? 0} avaliações)`,
    n.site ? `Site: ${n.site}` : "Não tem site próprio.",
    n.instagram && `Instagram: ${n.instagram}`,
    `Etapa: ${NOME_ETAPA[n.etapa as Etapa] ?? n.etapa}`,
    n.observacoes && `Observações: ${n.observacoes}`,
    n.previas[0] && base && `Prévia pronta: ${base.replace(/\/+$/, "")}/p/${n.previas[0].slug}`,
  ]
    .filter(Boolean)
    .join("\n");

  const ordem = o.instrucao
    ? `O DONO PEDIU: "${o.instrucao.slice(0, 1000)}"\nEscreva a mensagem NOSSA que faz exatamente isso, no tom da conversa${o.veioDeAudio ? ", pensada para ser falada em áudio (frases curtas, sem link, sem lista)" : ""}. Use acao "responder". Responda só o JSON.`
    : "Escreva a próxima mensagem NOSSA. Responda só o JSON.";
  let pedido = `FICHA\n${ficha}\n\nCONVERSA (mais antiga primeiro)\n${historico || "(vazia)"}\n\n${ordem}`;
  let tokens = 0;
  let ultimaFalha = "";
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    let r;
    try {
      r = await chamarIa({ sistema, mensagens: [{ papel: "usuario", texto: pedido }], maxTokens: 900, uso: { tipo: o.forcarRascunho ? (o.instrucao ? "ia_escreve" : "sugestao") : "resposta", negocioId } });
    } catch (e) {
      if (o.forcarRascunho) throw e;
      return nota(negocioId, `IA não respondeu: ${e instanceof ErroIa ? e.message : e}`);
    }
    tokens += r.tokensEntrada + r.tokensSaida;
    const d = lerDecisao(r.texto);
    if (!d) {
      ultimaFalha = "a IA não devolveu o formato combinado";
      pedido += `\n\nSua resposta anterior não era um JSON válido. Responda SÓ o JSON.`;
      continue;
    }
    if (d.acao === "parar") {
      if (o.forcarRascunho) return { feito: "humano", mensagem: "O contato pediu para não receber mais mensagens." };
      const pedido = n.eventos.find((e) => e.tipo === "RESPOSTA_RECEBIDA");
      await bloquearContato({ whatsapp: n.whatsapp, jid: n.whatsappJid }, "ia", pedido?.texto ?? null);
      await db.negocio.update({ where: { id: negocioId }, data: { conversaPausada: true } });
      await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: TEXTO_PARAR });
      return { feito: "ignorado", mensagem: TEXTO_PARAR };
    }
    if (d.acao === "humano") {
      if (o.forcarRascunho) return { feito: "humano", mensagem: d.nota ?? "A IA acha que é melhor uma pessoa responder." };
      await db.negocio.update({ where: { id: negocioId }, data: { conversaPausada: true } });
      return nota(negocioId, `IA passou para você: ${d.nota ?? "melhor uma pessoa responder."} Conversa parada.`, "humano", "passou_para_voce");
    }
    if (d.acao === "aguardar" || !d.mensagem?.trim()) {
      if (o.forcarRascunho) return { feito: "aguardar", mensagem: d.nota ?? "A IA acha melhor esperar o lead." };
      return { feito: "aguardar", mensagem: d.nota ?? "IA decidiu esperar." };
    }
    const texto = d.mensagem.trim().slice(0, 1500);
    const lista = await checarTexto(texto);
    if (!lista.ok) {
      ultimaFalha = `lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}`;
      pedido += `\n\nSua mensagem usou termos proibidos (${lista.violacoes.map((v) => `"${v.trecho}"${v.substituicao ? ` → use "${v.substituicao}"` : ""}`).join(", ")}). Reescreva sem eles.`;
      continue;
    }
    if (o.forcarRascunho) return { feito: "rascunho", mensagem: "Sugestão pronta.", texto };

    const emAudio = (cfg.voz === "sempre" || (cfg.voz === "espelhar" && !!o.veioDeAudio)) && !!(await vozLigada());
    if (cfg.modo === "rascunho") return rascunho(negocioId, texto, tokens, "Modo rascunho: aprove para enviar.");
    try {
      const env = await enviarMensagem(negocioId, texto, { agente: "IA", agenteNome: `IA · ${r.modelo}` }, { porIa: true, tokens, emAudio });
      return { feito: "enviada", mensagem: "Enviada pela IA.", texto, eventoId: env.eventoId };
    } catch (e) {
      // Pediu para parar enquanto a IA escrevia, ou o envio pode ter saído: nada de rascunho para repetir.
      if (e instanceof EnvioBloqueado && ["pediu_parar", "conversa_parada", "envio_incerto"].includes(e.motivo)) return { feito: "ignorado", mensagem: e.message };
      if (e instanceof EnvioBloqueado) return rascunho(negocioId, texto, tokens, `Não saiu: ${e.message}`);
      throw e;
    }
  }
  if (o.forcarRascunho) return { feito: "aguardar", mensagem: `A IA não conseguiu uma resposta boa (${ultimaFalha}).` };
  return nota(negocioId, `IA desistiu depois de 3 tentativas (${ultimaFalha}). Responda você.`);
}

async function rascunho(negocioId: string, texto: string, tokens: number, motivo: string): Promise<ResultadoIa> {
  await db.evento.deleteMany({ where: { negocioId, tipo: "RASCUNHO_IA" } });
  const e = await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "RASCUNHO_IA", texto, porIa: true, tokens, transcricao: motivo });
  await avisarDono(negocioId, "aprovar", `A IA deixou uma resposta para você aprovar. ${motivo}`);
  return { feito: "rascunho", mensagem: motivo, texto, eventoId: e.id };
}

async function nota(negocioId: string, texto: string, feito: ResultadoIa["feito"] = "ignorado", codigo: CodigoAviso = "ia_parou"): Promise<ResultadoIa> {
  await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto });
  await avisarDono(negocioId, codigo, texto);
  return { feito, mensagem: texto };
}

function lerDecisao(t: string): Decisao | null {
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const d = JSON.parse(m[0]) as Decisao;
    if (!["responder", "aguardar", "humano", "parar"].includes(d.acao)) return null;
    return d;
  } catch {
    return null;
  }
}

async function montarSistema(instrucoes: string) {
  const { configOferta } = await import("@/lib/config");
  const { ofertaParaIa } = await import("@/lib/oferta");
  const oferta = ofertaParaIa(await configOferta());
  const [skills, itens] = await Promise.all([
    db.skill.findMany({ where: { ativa: true }, select: { nome: true, conteudo: true }, orderBy: { slug: "asc" } }),
    db.itemListaNegra.findMany({ where: { ativo: true } }),
  ]);
  const proibidos = itens.filter((i) => i.tipo !== "REGRA" && i.tipo !== "REGEX").map((i) => `"${i.termo}"`);
  const regras = itens.filter((i) => i.tipo === "REGRA").map((i) => `- ${i.termo}`);
  // Skills inteiras são longas: cada uma entra cortada e o manual todo tem teto,
  // para cada resposta custar centavos, não reais.
  const porSkill = Math.max(1200, Math.floor(18_000 / Math.max(1, skills.length)));
  const manual = skills.map((s) => `### ${s.nome}\n${s.conteudo.replace(/^---[\s\S]*?---\s*/, "").slice(0, porSkill)}`).join("\n\n").slice(0, 18_000);
  return `Você é quem conversa no WhatsApp em nome do dono deste sistema de prospecção. Você escreve como uma pessoa brasileira escreve no WhatsApp: curto, direto, simpático, sem cara de robô, sem emoji em excesso, sem markdown, sem travessão.

O QUE O DONO VENDE / COMO QUER QUE VOCÊ AJA
${oferta}
${instrucoes || "(o dono não escreveu instruções; seja breve e leve a conversa para uma ligação ou para mostrar a prévia)"}

REGRAS DE ESCRITA (obrigatórias)
${regras.join("\n") || "- Mensagens de no máximo 3 linhas."}
- Nunca use: ${proibidos.join(", ") || "(nada cadastrado)"}.
- Nunca invente preço, prazo ou promessa que não esteja nas instruções.
- Se o lead mandou áudio, você recebe a transcrição: responda ao que ele disse, sem comentar que era áudio.

QUANDO NÃO RESPONDER
- Pediu, com qualquer palavra, para não receber mais mensagens ou para sair da lista: acao "parar". Se só recusou a oferta com educação, não é "parar".
- Pediu para falar com uma pessoa, ficou bravo, fez pergunta que você não sabe responder com segurança, ou quer fechar/pagar: acao "humano".
- A última mensagem não pede resposta (ex.: "ok", "👍" depois de você já ter combinado algo): acao "aguardar".

MANUAL DO DONO (skills)
${manual || "(sem skills ativas)"}

FORMATO DA RESPOSTA: só um JSON, nada antes ou depois:
{"acao":"responder","mensagem":"texto que vai no WhatsApp"}
{"acao":"aguardar","nota":"por que esperar"}
{"acao":"humano","nota":"o que o dono precisa saber"}
{"acao":"parar"}`;
}
