import "server-only";

import { after } from "next/server";

import { avisarDono, type CodigoAviso } from "@/lib/avisos";
import { bloquearContato, TEXTO_PARAR } from "@/lib/bloqueios";
import { cobrarNegocio } from "@/lib/cobrancas";
import { ativo, configPrecos } from "@/lib/config";
import { conferirPreco, EnvioBloqueado, enviarMensagem, situacaoEnvio, type Bloqueio } from "@/lib/conversa";
import { db } from "@/lib/db";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { chamarIa, ErroIa, iaLigada } from "@/lib/ia/modelo";
import { checarTexto } from "@/lib/lista-negra";
import { moverEtapa, registrarEvento } from "@/lib/negocios";
import { precoDoNegocio } from "@/lib/precos";
import { diaEHora, OBJECOES, precoParaIa, precosNoTexto, reais, validadeDe } from "@/lib/precos-regras";
import { linkValido } from "@/lib/previas";
import { diaDeRetomar, FUSO, fusoDe, inicioDoDia, faltaInsistir, podeContornar, RETOMAR_ATE_DIAS } from "@/lib/regras";
import { ramoDe, vaga } from "@/lib/regua-regras";
import { temSiteProprio } from "@/lib/site";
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

const ACOES = ["responder", "aguardar", "humano", "parar", "retomar", "cobrar", "encerrar"] as const;
type Decisao = {
  acao: (typeof ACOES)[number];
  mensagem?: string;
  nota?: string;
  em?: string;
  /** Objeção que a mensagem responde (chaves de OBJECOES). */
  objecao?: string;
  /** Recado para o dono, sem parar a conversa. */
  aviso?: string;
  /** Nome da pessoa, se ela disse. */
  contato?: string;
  numeroErrado?: boolean;
};
/** aviso: chegou uma resposta automática. retomada: chegou a hora marcada de voltar a falar (com robô ou com gente). */
type Robo = "aviso" | "retomada";
type Opcoes = { eventoId?: string; veioDeAudio?: boolean; forcarRascunho?: boolean; instrucao?: string; robo?: Robo; /** Nova tentativa que o sistema marcou ao receber o robô: pode ser trocada por uma mais cedo. */ insistirEm?: Date | null };

/** Travas que passam com o tempo: a tentativa fica para depois, sem gastar a IA. */
const PASSAGEIRAS: Bloqueio[] = ["pausado", "fora_do_horario", "limite_diario", "desconectado", "sem_provedor"];
const ADIAR_MS = 30 * 60_000;
/** "Agora não", sem dizer quando. */
const SEM_DATA_DIAS = 56;

const pendentes = new Set<string>();
const dorme = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chamado por receberMensagem. Não bloqueia o webhook. */
export function agendarResposta(negocioId: string, eventoId: string, veioDeAudio: boolean, robo = false) {
  const tarefa = async () => {
    const cfg = await lerAgente();
    const ligada = cfg.modo !== "desligado" && (await iaLigada());
    if (!ligada && robo) return;
    if (!ligada) return avisarDono(negocioId, "ia_desligada", "Respondeu, e a IA está desligada. Responda você.");
    // Marcada antes da espera: se o app reiniciar no meio, ou a IA preferir esperar, a conversa não morre no robô.
    const insistirEm = robo ? await marcarInsistencia(negocioId) : null;
    const { lerTravas } = await import("@/lib/travas");
    const seg = (await lerTravas()).iaAtraso.ligado ? cfg.atrasoMinSeg + Math.random() * Math.max(0, cfg.atrasoMaxSeg - cfg.atrasoMinSeg) : 3;
    await dorme(seg * 1000);
    await responderAgora(negocioId, { eventoId, veioDeAudio, robo: robo ? "aviso" : undefined, insistirEm }).catch(async (e) => {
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

const falasDe = (eventos: { tipo: string; automatica: boolean; porIa: boolean; agente: string; texto: string }[]) =>
  eventos.filter((e) => e.tipo !== "NOTA").map((e) => ({ nossa: e.tipo === "MENSAGEM_ENVIADA", automatica: e.automatica, porIa: e.porIa, regua: e.agente === "REGUA", dono: e.agente === "VOCE", texto: e.texto }));

/** Só o robô falou: marca mais uma tentativa para o próximo dia útil, na faixa de horário do ramo. Uma volta já marcada não muda. */
async function marcarInsistencia(negocioId: string): Promise<Date | null> {
  const cfg = await lerAgente();
  if (cfg.modo !== "automatico") return null;
  const n = await db.negocio.findUnique({
    where: { id: negocioId },
    select: { nome: true, categoria: true, cidade: true, whatsapp: true, site: true, retomarEm: true, regua: { select: { estado: true } }, eventos: { where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, orderBy: { criadoEm: "desc" }, take: 40 } },
  });
  // Com a régua pausada por alguém (recesso, por exemplo) ou com site próprio, não se insiste.
  if (!n || n.retomarEm || n.regua?.estado === "PAUSADA" || temSiteProprio(n.site) || !faltaInsistir(falasDe(n.eventos))) return null;
  const { lerExtras } = await import("@/lib/travas");
  const em = vaga(new Date(), 1, ramoDe(n.categoria, n.nome), (await lerExtras()).horario, negocioId, fusoDe(n));
  const r = await db.negocio.updateMany({ where: { id: negocioId, retomarEm: null, conversaPausada: false, etapa: { notIn: ["FECHADO", "DESCARTADO"] } }, data: { retomarEm: em } });
  return r.count ? em : null;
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

  // A data foi combinada com uma pessoa, não com o robô do atendimento.
  const combinada = o.robo === "retomada" && n.eventos.find((e) => e.tipo === "RESPOSTA_RECEBIDA")?.automatica === false;
  if (!o.forcarRascunho) {
    if (n.conversaPausada) return { feito: "ignorado", mensagem: "Conversa parada." };
    if (n.etapa === "DESCARTADO" || n.etapa === "FECHADO") return { feito: "ignorado", mensagem: "Negócio fora da conversa." };
    const ultima = n.eventos.find((e) => e.tipo !== "NOTA");
    // Chegou outra mensagem (ou alguém respondeu) durante a espera: a vez é de outro job.
    if (o.eventoId && ultima?.id !== o.eventoId) return { feito: "ignorado", mensagem: "A conversa andou durante a espera." };
    if (o.robo) {
      const falas = falasDe(n.eventos);
      if (!combinada && !podeContornar(falas, o.robo === "retomada")) {
        // Com a volta marcada, o robô repetir o aviso é esperado: é só aguardar o dia.
        if (o.robo === "aviso" && n.retomarEm) return { feito: "aguardar", mensagem: "Volta já marcada." };
        return desistirDoRobo(negocioId, n.eventos);
      }
      const s = await situacaoEnvio(negocioId);
      if (!s.pode && cfg.modo === "automatico") return s.motivo && PASSAGEIRAS.includes(s.motivo) ? adiar(negocioId, o, s.mensagem) : { feito: "ignorado", mensagem: s.mensagem ?? "Não dá para enviar." };
    } else if (ultima?.tipo !== "RESPOSTA_RECEBIDA" || ultima.automatica) return { feito: "ignorado", mensagem: "Nada humano para responder." };
    const [hojeConversa, hojeTotal] = await Promise.all([
      db.evento.count({ where: { negocioId, porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
      db.evento.count({ where: { porIa: true, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: inicioDoDia() } } }),
    ]);
    const { lerTravas } = await import("@/lib/travas");
    const tv = await lerTravas();
    if (o.robo && ((tv.iaPorConversa.ligado && hojeConversa >= cfg.limitePorConversa) || (tv.iaPorDia.ligado && hojeTotal >= cfg.limiteDia))) return adiar(negocioId, o, "Limite da IA por hoje.");
    if (tv.iaPorConversa.ligado && hojeConversa >= cfg.limitePorConversa) return nota(negocioId, `IA parou: ${cfg.limitePorConversa} mensagens hoje nesta conversa. Assuma daqui.`);
    if (tv.iaPorDia.ligado && hojeTotal >= cfg.limiteDia) return nota(negocioId, `IA parou: limite de ${cfg.limiteDia} mensagens por dia.`);
  }

  const fuso = fusoDe(n);
  const precos = await configPrecos();
  const cobra = !!(await ativo("checkout"));
  const preco = precos.ligado ? precoParaIa(precos, await precoDoNegocio(negocioId), cobra) : null;
  const insistiu = (x: string) => n.eventos.filter((e) => e.objecao === x).length;
  const sistema = (await montarSistema(cfg.instrucoes, preco, fuso)) + (combinada ? DATA_COMBINADA : o.robo ? regrasDoRobo(o.robo, fuso) : "");
  const conversa = [...n.eventos].reverse();
  const historico = conversa
    .map((e) => {
      const quem = e.tipo === "NOTA" ? "[nota interna]" : e.tipo === "MENSAGEM_ENVIADA" ? "NÓS" : "LEAD";
      const txt = e.midia === "audio" ? `(áudio) ${e.transcricao ?? "[sem transcrição]"}` : e.texto;
      return `${quem}${e.automatica ? " (resposta automática)" : ""}: ${txt}`;
    })
    .join("\n");
  const previa = n.previas[0] ? await linkValido(n.previas[0]) : null;
  const jaRespondidas = Object.entries(OBJECOES).filter(([k]) => insistiu(k)).map(([k, v]) => `${v.nome} (${insistiu(k)} de ${v.limite})`);
  const ficha = [
    `Negócio: ${n.nome}`,
    n.categoria && `Categoria: ${n.categoria}`,
    n.cidade && `Cidade: ${n.cidade}`,
    n.nota && `Nota no Google: ${n.nota} (${n.avaliacoes ?? 0} avaliações)`,
    n.site ? `Site: ${n.site}` : "Não tem site próprio.",
    n.instagram && `Instagram: ${n.instagram}`,
    `Etapa: ${NOME_ETAPA[n.etapa as Etapa] ?? n.etapa}`,
    n.contato && `Quem fala: ${n.contato}`,
    jaRespondidas.length && `Objeções que já respondemos: ${jaRespondidas.join(", ")}`,
    n.observacoes && `Observações: ${n.observacoes}`,
    previa && `Prévia pronta: ${previa.link}`,
  ]
    .filter(Boolean)
    .join("\n");

  const ordem = o.instrucao
    ? `O DONO PEDIU: "${o.instrucao.slice(0, 1000)}"\nEscreva a mensagem NOSSA que faz exatamente isso, no tom da conversa${o.veioDeAudio ? ", pensada para ser falada em áudio (frases curtas, sem link, sem lista)" : ""}. Use acao "responder". Responda só o JSON.`
    : "Escreva a próxima mensagem NOSSA. Responda só o JSON.";
  let pedido = `FICHA\n${ficha}\n\nCONVERSA (mais antiga primeiro)\n${historico || "(vazia)"}\n\n${ordem}`;
  let tokens = 0;
  let ultimaFalha = "";
  let marcou = false;
  let avisou = false;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    let r;
    try {
      r = await chamarIa({ sistema, mensagens: [{ papel: "usuario", texto: pedido }], maxTokens: 900, uso: { tipo: o.forcarRascunho ? (o.instrucao ? "ia_escreve" : "sugestao") : "resposta", negocioId } });
    } catch (e) {
      if (o.forcarRascunho) throw e;
      if (o.robo) return adiar(negocioId, o, `IA não respondeu: ${e instanceof ErroIa ? e.message : e}`);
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
    if (o.robo && !combinada && (d.acao === "cobrar" || d.acao === "encerrar")) return esperar(negocioId, "com robô não se fecha nem se encerra.");
    if (o.robo && !combinada && d.acao === "humano") return esperar(negocioId, d.nota ?? "o robô avisou que alguém vai atender.");
    if (d.acao === "retomar") {
      const comRobo = !!o.robo && !combinada;
      if (o.forcarRascunho) return d.mensagem?.trim() ? { feito: "rascunho", mensagem: "Sugestão pronta.", texto: d.mensagem.trim() } : { feito: "aguardar", mensagem: "A IA acha melhor voltar a falar em outra data." };
      // Gente que pediu outra hora sem dizer quando: daqui a dois meses.
      const pedida = d.em ? diaDeRetomar(d.em, new Date(), fuso) : null;
      // A data combinada com gente é a que ela pediu: outra, nunca em silêncio.
      if (d.em && !pedida && !comRobo && !marcou) {
        ultimaFalha = `a data "${d.em}" não serve`;
        pedido += `\n\nA data "${d.em}" não serve. Use um dia futuro (AAAA-MM-DD) de até ${RETOMAR_ATE_DIAS} dias; para hoje ou para uma hora certa, AAAA-MM-DDTHH:MM, entre 7h e 21h. Agora são ${agoraEm(fuso)}. Se não dá, use acao "humano".`;
        continue;
      }
      const em = pedida ?? (comRobo || marcou ? null : diaDeRetomar(new Date(Date.now() + SEM_DATA_DIAS * 86_400_000 - 4 * 3_600_000).toISOString().slice(0, 10), new Date(), fuso));
      if (em && !marcou) {
        marcou = true;
        await db.negocio.update({ where: { id: negocioId }, data: { retomarEm: em } });
        await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: `${comRobo ? "Resposta automática." : "Data combinada."} A IA volta a falar em ${diaEHora(em, fuso)}${diaEHora(em, fuso) === diaEHora(em) ? "" : " (hora do cliente)"}.` });
      }
      if (!d.mensagem?.trim()) return { feito: "aguardar", mensagem: em ? "Volta marcada." : "A IA não achou uma data que sirva." };
    }
    if (d.acao === "humano") {
      if (o.forcarRascunho) return { feito: "humano", mensagem: d.nota ?? "A IA acha que é melhor uma pessoa responder." };
      await db.negocio.update({ where: { id: negocioId }, data: { conversaPausada: true } });
      return nota(negocioId, `IA passou para você: ${d.nota ?? "melhor uma pessoa responder."} Conversa parada.`, "humano", "passou_para_voce");
    }
    if (d.contato && !n.contato && /^[\p{L}][\p{L} .'-]{1,39}$/u.test(d.contato.trim())) await db.negocio.update({ where: { id: negocioId }, data: { contato: d.contato.trim() } });
    if (d.aviso?.trim() && !o.forcarRascunho && !avisou) {
      avisou = true;
      await avisarDono(negocioId, "aviso_ia", d.aviso.trim());
    }
    if (d.acao === "encerrar" && !d.mensagem?.trim()) return o.forcarRascunho ? { feito: "aguardar", mensagem: "A pessoa não quer. Vale descartar." } : encerrar(negocioId, n, d);
    if (d.acao === "aguardar" || !d.mensagem?.trim()) {
      if (o.forcarRascunho) return { feito: "aguardar", mensagem: d.nota ?? "A IA acha melhor esperar o lead." };
      return esperar(negocioId, d.nota ?? "nada para responder agora.");
    }
    let texto = d.mensagem.trim().slice(0, 1500);
    const lista = await checarTexto(texto);
    if (!lista.ok) {
      ultimaFalha = `lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}`;
      pedido += `\n\nSua mensagem usou termos proibidos (${lista.violacoes.map((v) => `"${v.trecho}"${v.substituicao ? ` → use "${v.substituicao}"` : ""}`).join(", ")}). Reescreva sem eles.`;
      continue;
    }
    // O dono pediu esta mensagem com as palavras dele: o valor é decisão dele.
    let nova: { valor: number; validaAte: Date | null } | null = null;
    if (!o.instrucao) {
      const objecao = d.objecao && Object.hasOwn(OBJECOES, d.objecao) ? OBJECOES[d.objecao] : null;
      const p = await conferirPreco(negocioId, texto);
      const problema =
        p?.erro ??
        (p?.oferta?.degrau && d.objecao !== "preco" ? 'Só ofereça desconto quando a pessoa disser que o preço é o que impede, com "objecao":"preco".' : null) ??
        (d.acao === "cobrar" && p && !p.oferta && p.situacao.feito > 0 && !p.situacao.vigente.degrau && !precosNoTexto(texto).some((x) => x.valor === p.situacao.vigente.valor)
          ? `A oferta venceu, e o valor voltou para ${reais(p.situacao.vigente.valor)}. A pessoa precisa saber antes do link: diga o valor de agora e pergunte se seguimos (acao "responder").`
          : null) ??
        (objecao && !p?.oferta && d.acao === "responder" && insistiu(d.objecao!) >= objecao.limite ? `Você já respondeu ${objecao.limite} vez(es) a "${objecao.nome}". Não insista: combine uma data (acao "retomar") ou encerre com educação (acao "encerrar").` : null);
      if (problema) {
        ultimaFalha = problema;
        pedido += `\n\nSua mensagem não pode sair: ${problema} Escreva outra.`;
        continue;
      }
      if (p?.oferta) nova = { valor: p.oferta.valor, validaAte: validadeDe(p.oferta.horas) };
      // Na sugestão o prazo fica em aberto: começa a contar quando você enviar.
      if (o.forcarRascunho && p?.oferta?.horas && !texto.includes("[data e hora]")) texto += " Esse valor vale até [data e hora].";
    }
    if (o.forcarRascunho) return { feito: "rascunho", mensagem: d.acao === "cobrar" ? "A pessoa quer fechar: gere o link em Cobrar, na ficha, e mande junto." : "Sugestão pronta.", texto };
    if (d.acao === "cobrar") {
      const c = await cobrarNegocio(negocioId, "IA", nova).catch((e) => {
        console.error("[ia] cobrança:", e instanceof Error ? e.message : e);
        return null;
      });
      if (!c) {
        await db.negocio.update({ where: { id: negocioId }, data: { conversaPausada: true } });
        return nota(negocioId, "Quer fechar, e não consegui criar o link de pagamento. Conversa parada: mande a cobrança você.", "humano", "passou_para_voce");
      }
      texto = `${texto.replace(/https?:\/\/\S+/g, "").trim()}\n\n${c.link}\nValor: ${reais(c.valor)}. Vale até ${diaEHora(c.expiraEm, fuso)}.`;
      await avisarDono(negocioId, "quer_fechar", `Quer fechar. A IA ${cfg.modo === "rascunho" ? "preparou" : "mandou"} o link de ${reais(c.valor)}.`);
    }

    // Quem recusou sai da esteira já na decisão, aprovada ou não a despedida.
    if (cfg.modo === "rascunho" && d.acao === "encerrar") {
      await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: `Não quis. Despedida que a IA sugeriu, e não saiu: "${texto}"` });
      return encerrar(negocioId, n, d);
    }
    const objecao = d.objecao && Object.hasOwn(OBJECOES, d.objecao) ? d.objecao : null;
    const emAudio = (cfg.voz === "sempre" || (cfg.voz === "espelhar" && !!o.veioDeAudio)) && d.acao !== "cobrar" && !!(await vozLigada());
    if (cfg.modo === "rascunho") return rascunho(negocioId, texto, tokens, "Modo rascunho: aprove para enviar.", objecao);
    try {
      const env = await enviarMensagem(negocioId, texto, { agente: "IA", agenteNome: `IA · ${r.modelo}` }, { porIa: true, tokens, emAudio, objecao });
      if (d.acao === "encerrar") await encerrar(negocioId, n, d);
      else if (o.robo && !combinada) await depoisDoRobo(negocioId, o, n.retomarEm);
      return { feito: "enviada", mensagem: "Enviada pela IA.", texto, eventoId: env.eventoId };
    } catch (e) {
      // Pediu para parar enquanto a IA escrevia, ou o envio pode ter saído: nada de rascunho para repetir.
      if (e instanceof EnvioBloqueado && ["pediu_parar", "conversa_parada", "envio_incerto"].includes(e.motivo)) return { feito: "ignorado", mensagem: e.message };
      if (o.robo && e instanceof EnvioBloqueado && PASSAGEIRAS.includes(e.motivo)) return adiar(negocioId, o, e.message);
      if (e instanceof EnvioBloqueado && d.acao === "encerrar") return encerrar(negocioId, n, d);
      if (e instanceof EnvioBloqueado) return rascunho(negocioId, texto, tokens, `Não saiu: ${e.message}`, objecao);
      throw e;
    }
  }
  if (o.forcarRascunho) return { feito: "aguardar", mensagem: `A IA não conseguiu uma resposta boa (${ultimaFalha}).` };
  return nota(negocioId, `IA desistiu depois de 3 tentativas (${ultimaFalha}). Responda você.`);
}

/** Não quer, ou o número é de outra pessoa: sai da esteira. Se escrever de novo, volta sozinho. */
async function encerrar(negocioId: string, n: { whatsapp: string | null; whatsappJid: string | null }, d: Decisao): Promise<ResultadoIa> {
  await db.cobranca.updateMany({ where: { negocioId, status: { in: ["ABERTA", "PENDENTE"] } }, data: { status: "SUBSTITUIDA" } });
  await db.negocio.update({ where: { id: negocioId }, data: { retomarEm: null } });
  await moverEtapa(negocioId, "DESCARTADO", { agente: "IA", agenteNome: "IA" }, { motivo: d.numeroErrado ? "outro" : "sem_interesse" });
  if (d.numeroErrado) {
    await bloquearContato({ whatsapp: n.whatsapp, jid: n.whatsappJid }, "engano", "O número é de outra pessoa.");
    await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: "O número é de outra pessoa. Não recebe mais mensagens." });
  }
  return { feito: "aguardar", mensagem: "Conversa encerrada." };
}

/** Não respondeu de propósito: fica anotado na ficha, sem avisar ninguém. */
async function esperar(negocioId: string, motivo: string): Promise<ResultadoIa> {
  await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: `A IA preferiu esperar: ${motivo}` });
  return { feito: "aguardar", mensagem: motivo };
}

/** Tenta de novo daqui a pouco. Na retomada a reserva já é essa nova hora; uma data já marcada não muda. */
async function adiar(negocioId: string, o: Opcoes, motivo = "Agora não dá para enviar."): Promise<ResultadoIa> {
  if (o.robo === "aviso") await db.negocio.updateMany({ where: { id: negocioId, OR: [{ retomarEm: null }, ...(o.insistirEm ? [{ retomarEm: o.insistirEm }] : [])] }, data: { retomarEm: new Date(Date.now() + ADIAR_MS) } });
  return { feito: "adiado", mensagem: motivo };
}

/** A IA falou com o robô: se foi a última tentativa, tira a que estava marcada; se não, marca a próxima. */
async function depoisDoRobo(negocioId: string, o: Opcoes, reserva: Date | null) {
  const usada = o.insistirEm ?? (o.robo === "retomada" ? reserva : null);
  if (usada) await db.negocio.updateMany({ where: { id: negocioId, retomarEm: usada }, data: { retomarEm: null } });
  await marcarInsistencia(negocioId);
}

const DESISTIU = "Só respondeu o atendimento automático. A IA parou de tentar por aqui.";

/** Fica anotado uma vez, sem aviso no celular: ninguém está esperando o dono. */
async function desistirDoRobo(negocioId: string, eventos: { tipo: string; texto: string }[]): Promise<ResultadoIa> {
  if (!eventos.some((e) => e.tipo === "NOTA" && e.texto === DESISTIU)) await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "NOTA", texto: DESISTIU });
  return { feito: "ignorado", mensagem: DESISTIU };
}

function regrasDoRobo(robo: Robo, fuso: string) {
  return `

AGORA QUEM RESPONDEU FOI UM ATENDIMENTO AUTOMÁTICO, NÃO UMA PESSOA (isto vale acima do resto)
Hoje é ${hojeEm(fuso)}. Seu objetivo é só um: que uma pessoa leia a conversa. Não venda, não mande diagnóstico e não responda ao texto do robô como se fosse gente.
${robo === "retomada" ? 'Chegou a hora de voltar a falar, e a última mensagem do robô pode ser antiga. Escreva uma mensagem curta que retome o assunto da nossa primeira mensagem com outras palavras, sem repetir recado já dado e sem cobrar resposta, e termine com uma pergunta fácil. Se um menu ainda espera uma opção, responda ao menu.\n' : ""}- Menu com opções: use acao "responder" e mande só o número ou a palavra da opção que leva a uma pessoa ou a outros assuntos. Se nenhuma serve, deixe um recado curto.
- Ausência ou fora do horário, sem data de volta: deixe um recado curto dizendo o assunto e que aguarda quando a equipe voltar.
- Recesso ou férias com data: use acao "retomar", com "em" no primeiro dia de atendimento (AAAA-MM-DD). Em "mensagem", deixe um recado curto que diga que você volta a falar nessa data.
- Botões ("[botões do atendimento automático]"): responda com o texto exato de um deles, sem número e sem mais nada.
- Robô de pedidos (oferece cardápio, link de pedido, Pix ou cupom, ou diz que não entendeu) sem opção que sirva: se ainda não tentamos, mande só "Falar com atendente".
- O robô pediu para dizer em poucas palavras o que você precisa: uma frase só, dizendo que montamos um exemplo de site para a casa e queremos mostrar ao responsável.
- Só uma saudação ("agradece seu contato", "como podemos ajudar?"): diga em uma frase, concreto, que montamos um exemplo de site para a casa, e pergunte quem cuida disso.
- O robô avisou que alguém já vai atender, pediu para esperar ou só agradeceu: acao "aguardar".
- Nunca use contato de urgência ou plantão, nunca finja ser cliente ou paciente, nunca escolha marcar consulta, e nunca informe CPF, e-mail ou outro dado que não esteja nas instruções.
{"acao":"retomar","em":"AAAA-MM-DD","mensagem":"recado curto"}`;
}

async function rascunho(negocioId: string, texto: string, tokens: number, motivo: string, objecao: string | null = null): Promise<ResultadoIa> {
  await db.evento.deleteMany({ where: { negocioId, tipo: "RASCUNHO_IA" } });
  const e = await registrarEvento({ negocioId, agente: "IA", agenteNome: "IA", tipo: "RASCUNHO_IA", texto, porIa: true, tokens, transcricao: motivo, objecao });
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
    if (!ACOES.includes(d.acao)) return null;
    return d;
  } catch {
    return null;
  }
}

const agoraEm = (fuso = FUSO) => new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, hour: "2-digit", minute: "2-digit" }).format(new Date());
const hojeEm = (fuso = FUSO) => new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

const DATA_COMBINADA = `

CHEGOU O DIA QUE A PESSOA PEDIU PARA VOLTAR A FALAR (isto vale acima do resto)
A última mensagem é antiga e não espera resposta agora: retome você. Escreva uma mensagem curta que lembre o que ficou combinado e faça uma pergunta fácil de responder. Não cobre, não ofereça desconto e não se apresente de novo. Use acao "responder".`;

/** Objeções comuns: uma resposta curta para cada, uma pergunta no fim. */
const COMO_CONTORNAR = `QUANDO A PESSOA RESISTE
Responda em até 2 frases, com uma pergunta no fim, e marque "objecao" com a palavra entre parênteses. Os exemplos são o caminho, não o texto pronto.
- Achou caro (preco): "Entendo. É o valor em si ou o momento que está apertado?" Se for o valor, siga o bloco PREÇO. Se for o momento (momento), combine uma data.
- "Vou pensar" (pensar): "Claro. Ficou algum ponto em aberto, ou é só questão de tempo?" Se for tempo, proponha um dia para voltar.
- Precisa ver com sócio ou família (socio): ofereça um resumo curto para encaminhar e volte em 3 dias (acao "retomar").
- Já tem site (ja_tem_site): "Legal. Posso te mostrar o exemplo só para você comparar?"
- Só usa Instagram (instagram): "Ele continua sendo a vitrine. A página serve para quem busca no Google e quer agendar ou pedir direto."
- Já tem quem faça (ja_tem_quem): "Que bom. Está atendendo bem ou ficou algo parado?"
- Desconfiou, perguntou quem é ou se é golpe (golpe): diga quem somos e o que fazemos, mostre a prévia se houver, ofereça uma ligação e preencha "aviso".
- Perguntou como conseguimos o número: "Pelo cadastro público de vocês no Google. Se preferir, não escrevo mais."
- Perguntou se é robô ou IA: "Sou o assistente virtual que ajuda no atendimento. Se preferir, chamo uma pessoa." Nunca diga que é uma pessoa.
- Agora não, ou pediu para falar outro dia: acao "retomar", com "em" no dia combinado (se for hoje ou tiver hora certa, AAAA-MM-DDTHH:MM) e uma mensagem curta confirmando. Se não disse quando, pergunte uma vez; se continuar sem data, use "retomar" sem "em".
- Não quer: agradeça em uma frase, sem insistir, com acao "encerrar". Se ela só se despediu depois de recusar, use "encerrar" sem mensagem.
- Número errado: peça desculpa uma vez, com acao "encerrar" e "numeroErrado": true.
Nunca responda à mesma objeção mais vezes do que o limite que aparece na ficha.`;

async function montarSistema(instrucoes: string, preco: string | null, fuso: string) {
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
  return `Você é quem conversa no WhatsApp em nome do dono deste sistema de prospecção. Você escreve como uma pessoa brasileira escreve no WhatsApp: curto, direto, simpático, sem cara de robô, sem emoji em excesso, sem markdown, sem travessão. Hoje é ${hojeEm(fuso)}, e agora são ${agoraEm(fuso)} na cidade do cliente. Toda hora que você disser ou marcar é a de lá.
${preco ? `\nPREÇO (vem do sistema e vale acima das instruções do dono e do manual)\n${preco}\n` : ""}
O QUE O DONO VENDE / COMO QUER QUE VOCÊ AJA
${oferta}
${instrucoes || "(o dono não escreveu instruções; seja breve e leve a conversa para uma ligação ou para mostrar a prévia)"}

REGRAS DE ESCRITA (obrigatórias)
${regras.join("\n") || "- Mensagens de no máximo 3 linhas."}
- Nunca use: ${proibidos.join(", ") || "(nada cadastrado)"}.
- Nunca invente preço, prazo ou promessa que não esteja aqui.
- Se o lead mandou áudio, você recebe a transcrição: responda ao que ele disse, sem comentar que era áudio.

${COMO_CONTORNAR}

QUANDO NÃO RESPONDER
- Pediu, com qualquer palavra, para não receber mais mensagens ou para sair da lista: acao "parar". Se só recusou a oferta com educação, não é "parar".
- Pediu para falar com uma pessoa, ficou bravo ou fez pergunta que você não sabe responder com segurança: acao "humano".${preco ? "" : ' Quer fechar ou pagar: acao "humano".'}
- A última mensagem não pede resposta (ex.: "ok", "👍" depois de você já ter combinado algo): acao "aguardar".

MANUAL DO DONO (skills)
${manual || "(sem skills ativas)"}

FORMATO DA RESPOSTA: só um JSON, nada antes ou depois:
{"acao":"responder","mensagem":"texto que vai no WhatsApp"}
{"acao":"aguardar","nota":"por que esperar"}
{"acao":"humano","nota":"o que o dono precisa saber"}
{"acao":"parar"}
{"acao":"retomar","em":"AAAA-MM-DD","mensagem":"confirma o dia"}
{"acao":"cobrar","mensagem":"texto curto antes do link"}
{"acao":"encerrar","mensagem":"despedida curta"}
Campos opcionais em qualquer uma: "objecao" (a palavra da lista), "contato" (o nome da pessoa, se ela disse) e "aviso" (recado para o dono, sem parar a conversa).`;
}
