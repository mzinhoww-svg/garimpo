import "server-only";

import { after } from "next/server";

import { avisarDono, type CodigoAviso } from "@/lib/avisos";
import { bloquearContato, TEXTO_PARAR } from "@/lib/bloqueios";
import { configGeral } from "@/lib/config";
import { EnvioBloqueado, enviarMensagem, situacaoEnvio, type Bloqueio } from "@/lib/conversa";
import { db } from "@/lib/db";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { chamarIa, ErroIa, iaLigada } from "@/lib/ia/modelo";
import { checarTexto } from "@/lib/lista-negra";
import { registrarEvento } from "@/lib/negocios";
import { diaDeRetomar, inicioDoDia, podeContornar } from "@/lib/regras";
import { vozLigada } from "@/lib/voz";
import { lerAgente } from "@/lib/ia/config";

/**
 * A IA que responde as conversas (issue #2). Quando chega uma resposta humana:
 *   espera um atraso humano → confere se ninguém respondeu nesse meio tempo →
 *   monta o contexto (skills ativas, lista negra, ficha, conversa) → pede a
 *   resposta → passa pela lista negra (reescreve até 2 vezes) → envia pelas
 *   mesmas travas da API (modo automático) ou deixa rascunho (modo rascunho).
 * Nunca responde conversa parada ou quem pediu humano. Com resposta automática
 * (menu, ausência, recesso) o objetivo é outro: chegar a uma pessoa, em poucas
 * tentativas, ou voltar a falar no dia em que ela informa que volta.
 */

type Decisao = { acao: "responder" | "aguardar" | "humano" | "parar" | "retomar"; mensagem?: string; nota?: string; em?: string };
/** aviso: chegou uma resposta automática. retomada: chegou a hora marcada de voltar a falar. */
type Robo = "aviso" | "retomada";
type Opcoes = { eventoId?: string; veioDeAudio?: boolean; forcarRascunho?: boolean; instrucao?: string; robo?: Robo };

/** Travas que passam com o tempo: a tentativa fica para depois, sem gastar a IA. */
const PASSAGEIRAS: Bloqueio[] = ["pausado", "fora_do_horario", "limite_diario", "desconectado", "sem_provedor"];
const ADIAR_MS = 30 * 60_000;

const pendentes = new Set<string>();
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chamado por receberMensagem. Não bloqueia o webhook. */
export function agendarResposta(negocioId: string, eventoId: string, veioDeAudio: boolean, robo = false) {
  const tarefa = async () => {
    const cfg = await lerAgente();
    const ligada = cfg.modo !== "desligado" && (await iaLigada());
    if (!ligada && robo) return;
    if (!ligada) return avisarDono(negocioId, "ia_desligada", "Respondeu, e a IA está desligada. Responda você.");
    const { lerTravas } = await import("@/lib/travas");
    const seg = (await lerTravas()).iaAtraso.ligado ? cfg.atrasoMinSeg + Math.random() * Math.max(0, cfg.atrasoMaxSeg - cfg.atrasoMinSeg) : 3;
    await dorme(seg * 1000);
    await responderAgora(negocioId, { eventoId, veioDeAudio, robo: robo ? "aviso" : undefined }).catch(async (e) => {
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

export type ResultadoIa = { feito: "enviada" | "rascunho" | "aguardar" | "humano" | "ignorado" | "adiado"; mensagem: string; texto?: string; eventoId?: string };

/**
 * Gera (e, no modo automático, envia) a resposta para um negócio.
 * `forcarRascunho`: só sugere (botão "Sugerir com IA" no painel), qualquer que seja o modo.
 */
export async function responderAgora(negocioId: string, opcoes: Opcoes = {}): Promise<ResultadoIa> {
  if (pendentes.has(negocioId)) return { feito: opcoes.robo === "retomada" ? "adiado" : "ignorado", mensagem: "A IA já está escrevendo para este negócio." };
  pendentes.add(negocioId);
  try {
    return await responder(negocioId, opcoes);
  } finally {
    pendentes.delete(negocioId);
  }
}

/**
 * Volta a falar com quem está com a hora marcada, um por vez. Chamado a cada minuto.
 * Empurrar a hora antes de começar é a reserva: se outra cópia do app pegar o mesmo, só uma segue.
 */
export async function retomarMarcados() {
  const cfg = await lerAgente();
  if (cfg.modo === "desligado" || !(await iaLigada())) return;
  const vencida = { lte: new Date() };
  await db.negocio.updateMany({ where: { retomarEm: vencida, OR: [{ conversaPausada: true }, { etapa: { in: ["FECHADO", "DESCARTADO"] } }] }, data: { retomarEm: null } });
  const n = await db.negocio.findFirst({ where: { retomarEm: vencida }, orderBy: { retomarEm: "asc" }, select: { id: true, retomarEm: true } });
  if (!n) return;
  const reserva = new Date(Date.now() + ADIAR_MS);
  if ((await db.negocio.updateMany({ where: { id: n.id, retomarEm: n.retomarEm }, data: { retomarEm: reserva } })).count !== 1) return;
  const r = await responderAgora(n.id, { robo: "retomada" });
  // Só limpa a própria reserva: a IA pode ter marcado outra data.
  if (r.feito !== "adiado") await db.negocio.updateMany({ where: { id: n.id, retomarEm: reserva }, data: { retomarEm: null } });
}

async function responder(negocioId: string, o: Opcoes): Promise<ResultadoIa> {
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
    if (o.robo) {
      const falas = n.eventos.filter((e) => e.tipo !== "NOTA").map((e) => ({ nossa: e.tipo === "MENSAGEM_ENVIADA", automatica: e.automatica, porIa: e.porIa, texto: e.texto }));
      if (!podeContornar(falas, o.robo === "retomada")) {
        // Com a volta marcada, o robô repetir o aviso é esperado: é só aguardar o dia.
        if (o.robo === "aviso" && n.retomarEm) return { feito: "aguardar", mensagem: "Volta já marcada." };
        return desistirDoRobo(negocioId, n.eventos);
      }
      const s = await situacaoEnvio(negocioId);
      if (!s.pode && cfg.modo === "automatico") return s.motivo && PASSAGEIRAS.includes(s.motivo) ? adiar(negocioId, o.robo, s.mensagem) : { feito: "ignorado", mensagem: s.mensagem ?? "Não dá para enviar." };
    } else if (ultima?.tipo !== "RESPOSTA_RECEBIDA" || ultima.automatica) return { feito: "ignorado", mensagem: "Nada humano para responder." };
    const [hojeConversa, hojeTotal] = await Promise.all([
      db.evento.count({ where: { negocioId, porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
      db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    ]);
    const { lerTravas } = await import("@/lib/travas");
    const tv = await lerTravas();
    if (o.robo && ((tv.iaPorConversa.ligado && hojeConversa >= cfg.limitePorConversa) || (tv.iaPorDia.ligado && hojeTotal >= cfg.limiteDia))) return adiar(negocioId, o.robo, "Limite da IA por hoje.");
    if (tv.iaPorConversa.ligado && hojeConversa >= cfg.limitePorConversa) return nota(negocioId, `IA parou: ${cfg.limitePorConversa} mensagens hoje nesta conversa. Assuma daqui.`);
    if (tv.iaPorDia.ligado && hojeTotal >= cfg.limiteDia) return nota(negocioId, `IA parou: limite de ${cfg.limiteDia} mensagens por dia.`);
  }

  const sistema = (await montarSistema(cfg.instrucoes)) + (o.robo ? regrasDoRobo(o.robo) : "");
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
      if (o.robo) return adiar(negocioId, o.robo, `IA não respondeu: ${e instanceof ErroIa ? e.message : e}`);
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
    if (o.robo && d.acao === "humano") return { feito: "aguardar", mensagem: d.nota ?? "O robô avisou que alguém vai atender." };
    if (d.acao === "retomar") {
      const em = o.robo && d.em ? diaDeRetomar(d.em) : null;
      if (em) {
        await db.negocio.update({ where: { id: negocioId }, data: { retomarEm: em } });
        await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: `Resposta automática. A IA volta a falar em ${em.toLocaleDateString("pt-BR", { timeZone: process.env.TZ_NEGOCIO || "America/Sao_Paulo" })}.` });
      }
      if (!d.mensagem?.trim()) return { feito: "aguardar", mensagem: em ? "Volta marcada." : "A IA não achou uma data que sirva." };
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
      if (o.robo && e instanceof EnvioBloqueado && PASSAGEIRAS.includes(e.motivo)) return adiar(negocioId, o.robo, e.message);
      if (e instanceof EnvioBloqueado) return rascunho(negocioId, texto, tokens, `Não saiu: ${e.message}`);
      throw e;
    }
  }
  if (o.forcarRascunho) return { feito: "aguardar", mensagem: `A IA não conseguiu uma resposta boa (${ultimaFalha}).` };
  return nota(negocioId, `IA desistiu depois de 3 tentativas (${ultimaFalha}). Responda você.`);
}

/** Tenta de novo daqui a pouco. Na retomada a reserva já é essa nova hora; uma data já marcada não muda. */
async function adiar(negocioId: string, robo: Robo, motivo = "Agora não dá para enviar."): Promise<ResultadoIa> {
  if (robo === "aviso") await db.negocio.updateMany({ where: { id: negocioId, retomarEm: null }, data: { retomarEm: new Date(Date.now() + ADIAR_MS) } });
  return { feito: "adiado", mensagem: motivo };
}

const DESISTIU = "Só respondeu o atendimento automático. A IA parou de tentar por aqui.";

/** Fica anotado uma vez, sem aviso no celular: ninguém está esperando o dono. */
async function desistirDoRobo(negocioId: string, eventos: { tipo: string; texto: string }[]): Promise<ResultadoIa> {
  if (!eventos.some((e) => e.tipo === "NOTA" && e.texto === DESISTIU)) await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: DESISTIU });
  return { feito: "ignorado", mensagem: DESISTIU };
}

function regrasDoRobo(robo: Robo) {
  const hoje = new Intl.DateTimeFormat("pt-BR", { timeZone: process.env.TZ_NEGOCIO || "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  return `

AGORA QUEM RESPONDEU FOI UM ATENDIMENTO AUTOMÁTICO, NÃO UMA PESSOA (isto vale acima do resto)
Hoje é ${hoje}. Seu objetivo é só um: que uma pessoa leia a conversa. Não venda, não mande diagnóstico e não responda ao texto do robô como se fosse gente.
${robo === "retomada" ? 'Chegou o dia marcado para voltar a falar. Escreva uma mensagem curta que retome o assunto da nossa primeira mensagem, sem cobrar resposta. Se um menu ainda espera uma opção, responda ao menu.\n' : ""}- Menu com opções: use acao "responder" e mande só o número ou a palavra da opção que leva a uma pessoa ou a outros assuntos. Se nenhuma serve, deixe um recado curto.
- Ausência ou fora do horário, sem data de volta: deixe um recado curto dizendo o assunto e que aguarda quando a equipe voltar.
- Recesso ou férias com data: use acao "retomar", com "em" no primeiro dia de atendimento (AAAA-MM-DD). Em "mensagem", deixe um recado curto que diga que você volta a falar nessa data.
- O robô avisou que alguém já vai atender, pediu para esperar ou só agradeceu: acao "aguardar".
- Nunca use contato de urgência ou plantão, nunca finja ser cliente ou paciente, nunca escolha marcar consulta, e nunca informe CPF, e-mail ou outro dado que não esteja nas instruções.
{"acao":"retomar","em":"AAAA-MM-DD","mensagem":"recado curto"}`;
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
    if (!["responder", "aguardar", "humano", "parar", "retomar"].includes(d.acao)) return null;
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
