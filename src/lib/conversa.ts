import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { avisarDono, despacharAvisos, porTras } from "@/lib/avisos";
import { bloquearContato, importarPedidosAntigos, pediuParar, TEXTO_PARAR } from "@/lib/bloqueios";
import { configConversa, configPrecos, configRegua, salvarConversa, trancarEnvio } from "@/lib/config";
import { db } from "@/lib/db";
import { checarTexto, type Violacao } from "@/lib/lista-negra";
import { avancarEtapa, registrarEvento, type Autor } from "@/lib/negocios";
import { salvarMidia } from "@/lib/midia";
import { anotarPrecoSeu, precoDoNegocio, registrarOferta, textoDaOferta, type Origem } from "@/lib/precos";
import { comPrazo, lerPreco, reais, validadeDe, type LeituraPreco, type SituacaoPreco } from "@/lib/precos-regras";
import { dentroDoHorario, fusoDe, inicioDoDia, pareceAutomatica, pedidoExplicito, respostaAutomatica, robosNaoReconhecidos } from "@/lib/regras";
import { soConfirmou } from "@/lib/regua-regras";
import { temSiteProprio } from "@/lib/site";
import { mesmoNumero, variantes } from "@/lib/telefone";
import { ErroVoz, falar, transcrever } from "@/lib/voz";
import { certezaQueNaoSaiu, whatsapp, type Recebida } from "@/lib/whatsapp";

/**
 * Conversa: o único caminho de envio. Toda mensagem passa pelas travas, na
 * ordem: pediu para parar, pausado, conversa parada, descartado, sem WhatsApp, modo teste,
 * horário, limite diário, espaçamento entre primeiras mensagens, lista negra, preço e conexão.
 * Responder a quem escreveu por último não passa por horário, limite diário nem espaçamento.
 */

export type Bloqueio =
  | "pediu_parar"
  | "envio_em_andamento"
  | "envio_incerto"
  | "nao_encontrado"
  | "pausado"
  | "conversa_parada"
  | "descartado"
  | "sem_whatsapp"
  | "modo_teste"
  | "limite_diario"
  | "limite_novos"
  | "tem_site"
  | "consulta_falhou"
  | "conversa_andou"
  | "preco"
  | "espacamento"
  | "lista_negra"
  | "sem_provedor"
  | "desconectado"
  | "sem_voz"
  | "fora_do_horario";

const MENSAGEM_PEDIU_PARAR = "Este número pediu para não receber mensagens. Só dá para liberar no painel, em Travas → Pediram para parar.";

export class EnvioBloqueado extends Error {
  constructor(
    readonly motivo: Bloqueio,
    mensagem: string,
    readonly extra: { liberaEm?: string | null; violacoes?: Violacao[] } = {},
  ) {
    super(mensagem);
  }
}

type Cliente = Prisma.TransactionClient | typeof db;

/** Contatos novos e retomadas de hoje, mais os reservados que ainda podem ter saído. Resposta a quem escreveu não conta. */
export async function enviosDeHoje(c: Cliente = db, soNovos = false) {
  return c.envio.count({ where: { automatico: true, resposta: false, ...(soNovos ? { primeira: true } : {}), status: { not: "FALHOU" }, criadoEm: { gte: inicioDoDia() } } });
}

/** Depois disso, uma reserva sem resposta é de um envio interrompido (o app reiniciou no meio). */
const RESERVA_VENCE_MS = 3 * 60_000;

const carregar = (id: string, c: Cliente = db) =>
  c.negocio.findUnique({
    where: { id },
    select: { id: true, site: true, cidade: true, whatsapp: true, whatsappJid: true, semWhatsapp: true, conversaPausada: true, etapa: true, _count: { select: { eventos: { where: { tipo: "MENSAGEM_ENVIADA" } } } } },
  });
type Alvo = NonNullable<Awaited<ReturnType<typeof carregar>>>;

const DE_GENTE = { tipo: "RESPOSTA_RECEBIDA", automatica: false };

/** Quem falou por último foi uma pessoa do outro lado? Então o próximo envio é uma resposta. */
async function esperaResposta(negocioId: string, c: Cliente) {
  const u = await c.evento.findFirst({ where: { negocioId, OR: [{ tipo: "MENSAGEM_ENVIADA" }, { tipo: "RESPOSTA_RECEBIDA", automatica: false }] }, orderBy: { criadoEm: "desc" }, select: { tipo: true } });
  return u?.tipo === "RESPOSTA_RECEBIDA";
}

/** Um robô segue a conversa por minutos; e nem ele merece mais do que isto num dia. */
const JANELA_ROBO_MS = 30 * 60_000;
const RESPOSTAS_AO_ROBO_DIA = 5;

/** O atendimento automático acabou de responder à nossa mensagem: seguir por ele é continuar a conversa, não um contato novo. */
async function respondeAoRobo(negocioId: string, c: Cliente) {
  const u = await c.evento.findFirst({ where: { negocioId, tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, orderBy: { criadoEm: "desc" }, select: { tipo: true, automatica: true, criadoEm: true } });
  if (u?.tipo !== "RESPOSTA_RECEBIDA" || !u.automatica || Date.now() - u.criadoEm.getTime() > JANELA_ROBO_MS) return false;
  const nossas = await c.evento.count({ where: { negocioId, tipo: "MENSAGEM_ENVIADA", criadoEm: { gte: new Date(Date.now() - 86_400_000) } } });
  return nossas > 0 && nossas <= RESPOSTAS_AO_ROBO_DIA;
}

async function travas(n: Alvo, primeira: boolean, manual: boolean, c: Cliente = db, retomada = false): Promise<EnvioBloqueado | null> {
  const { lerExtras } = await import("@/lib/travas");
  const cfg = await configConversa(c);
  const t = await lerExtras(c);
  const parou = await pediuParar({ whatsapp: n.whatsapp, jid: n.whatsappJid }, c);
  if (parou) return new EnvioBloqueado("pediu_parar", MENSAGEM_PEDIU_PARAR);
  if (cfg.pausado && !manual) return new EnvioBloqueado("pausado", "A conversa automática está pausada. Ligue em Conversas → Travas.");
  if (n.conversaPausada) return new EnvioBloqueado("conversa_parada", "A conversa com este negócio está parada (pediu uma pessoa, ficou em dúvida ou foi parada à mão).");
  if (n.etapa === "DESCARTADO") return new EnvioBloqueado("descartado", "Negócio descartado. Volte a etapa para conversar.");
  if (!n.whatsapp || n.semWhatsapp) return new EnvioBloqueado("sem_whatsapp", "Este negócio não tem WhatsApp.");
  if (cfg.somenteTeste && !mesmoNumero(n.whatsapp, cfg.numerosTeste)) return new EnvioBloqueado("modo_teste", "Modo teste ligado: só envia para os números de teste.");
  const livre = manual || (!retomada && (await esperaResposta(n.id, c)));
  if (primeira && !livre && temSiteProprio(n.site)) return new EnvioBloqueado("tem_site", `Este negócio já tem site (${n.site}). Se mesmo assim quiser falar com ele, envie pelo painel.`);
  if (!livre && !dentroDoHorario(t.horario, new Date(), fusoDe(n))) return new EnvioBloqueado("fora_do_horario", `Fora do horário de envio (${t.horario.inicio} às ${t.horario.fim} na hora do cliente, sem feriados). Mude em Travas.`);
  if (primeira) {
    const aberto = await c.envio.findFirst({ where: { negocioId: n.id, status: { in: ["PENDENTE", "INCERTO"] } }, orderBy: { criadoEm: "desc" } });
    if (aberto?.status === "PENDENTE" && Date.now() - aberto.criadoEm.getTime() < RESERVA_VENCE_MS) return new EnvioBloqueado("envio_em_andamento", "Já há uma mensagem saindo para este negócio.");
    if (aberto && !manual) return new EnvioBloqueado("envio_incerto", "Um envio anterior ficou sem confirmação e pode ter saído. Confira no celular; se não saiu, envie pelo painel.");
  }
  if (!livre && (t.limiteDia || retomada) && (await enviosDeHoje(c)) >= cfg.limiteDia && (retomada || !(await respondeAoRobo(n.id, c)))) return new EnvioBloqueado("limite_diario", `Limite de ${cfg.limiteDia} envios por dia atingido.`);
  if (primeira && !livre) {
    const r = await configRegua(c);
    const cabem = Math.max(1, Math.floor((cfg.limiteDia * r.novosPct) / 100));
    if (r.ligada && (await enviosDeHoje(c, true)) >= cabem) return new EnvioBloqueado("limite_novos", `Já saíram ${cabem} contatos novos hoje. O resto do limite por dia fica para as retomadas da régua.`);
  }
  if (primeira && !livre && t.espacamento && cfg.proximoEnvioEm && new Date(cfg.proximoEnvioEm) > new Date()) {
    return new EnvioBloqueado("espacamento", "Espaçamento entre primeiras mensagens: aguarde.", { liberaEm: cfg.proximoEnvioEm });
  }
  return null;
}

/** Quem escreveu não foi uma pessoa: só saem o preço em vigor ou o próximo degrau, quando ele cabe. */
export async function conferirPreco(negocioId: string, texto: string, degrau?: number, c: Cliente = db, prazo: Date | null = null): Promise<{ erro: string | null; oferta: LeituraPreco["oferta"]; situacao: SituacaoPreco } | null> {
  const cfg = await configPrecos(c);
  if (!cfg.ligado) return null;
  const situacao = await precoDoNegocio(negocioId, c);
  const abertas = await c.cobranca.findMany({ where: { negocioId, status: { in: ["ABERTA", "PENDENTE"] } }, select: { expiraEm: true } });
  const l = lerPreco(texto, cfg, situacao, degrau, [prazo, ...abertas.map((x) => x.expiraEm)]);
  if (!l.problema) return { erro: null, oferta: l.oferta, situacao };
  if (l.prazo) return { erro: `"${l.problema}" é um prazo que o sistema não deu. O fim da oferta se escreve [data e hora], e o site fica pronto em até ${cfg.prazoDias} dias.`, oferta: null, situacao };
  const podem = [situacao.vigente.valor, ...(degrau === undefined && situacao.proximo && situacao.feito >= 0 ? [situacao.proximo.valor] : [])];
  return { erro: `"${l.problema}" não é um valor que pode sair agora. Em vigor: ${reais(podem[0])}.${podem[1] ? ` Se o preço for o que impede, o próximo é ${reais(podem[1])}.` : ""} Porcentagem e parcela não saem.`, oferta: null, situacao };
}

/** A oferta que vai junto com o envio. undefined: preço livre (uma pessoa no painel). */
type OfertaNoEnvio = { texto: string; degrau?: number; validaAte: Date | null; esperado: number | null; origem: Origem };

/**
 * Confere as travas de novo e já ocupa a vaga, uma reserva por vez: dois envios
 * simultâneos nunca enxergam a mesma vaga livre. O bloqueio volta como valor,
 * sem desfazer a transação: no SQLite a conexão é uma só, e desfazer levaria
 * junto o que outra parte do sistema gravou no mesmo instante.
 */
async function reservar(negocioId: string, manual: boolean, retomada = false, conferir?: OpcoesEnvio["conferir"], preco?: OfertaNoEnvio): Promise<EnvioBloqueado | { id: string; primeira: boolean; lidas: string[]; oferta: { id: string; degrau: number; valor: number; validaAte: Date | null } | null }> {
  return db.$transaction(
    async (tx) => {
      await trancarEnvio(tx);
      const n = await carregar(negocioId, tx);
      if (!n) return new EnvioBloqueado("nao_encontrado", "Negócio não encontrado.");
      const primeira = n._count.eventos === 0;
      const b = await travas(n, primeira, manual, tx, retomada);
      if (b) return b;
      const andou = await conferir?.(tx);
      if (andou) return new EnvioBloqueado("conversa_andou", andou);
      // A escada anda aqui, com a vaga trancada: o mesmo desconto nunca sai duas vezes.
      let oferta: { id: string; degrau: number; valor: number; validaAte: Date | null } | null = null;
      const p = preco && (await conferirPreco(negocioId, preco.texto, preco.degrau, tx, preco.validaAte));
      if (p?.erro) return new EnvioBloqueado("preco", p.erro);
      if (p && (p.oferta?.degrau ?? null) !== preco!.esperado) return new EnvioBloqueado("conversa_andou", "O preço deste negócio mudou antes do envio.");
      const resposta = !retomada && ((await esperaResposta(negocioId, tx)) || (await respondeAoRobo(negocioId, tx)));
      if (primeira && !manual && !resposta) {
        const { lerExtras } = await import("@/lib/travas");
        if ((await lerExtras(tx)).espacamento) {
          const c = await configConversa(tx);
          const min = Math.max(30, c.intervaloMinSeg);
          const max = Math.max(min, c.intervaloMaxSeg);
          await salvarConversa({ proximoEnvioEm: new Date(Date.now() + (min + Math.random() * (max - min)) * 1000).toISOString() }, tx);
        }
      }
      const e = await tx.envio.create({ data: { negocioId, automatico: !manual, primeira, resposta }, select: { id: true } });
      const lidas = await tx.evento.findMany({ where: { negocioId, ...DE_GENTE }, orderBy: { criadoEm: "desc" }, take: 100, select: { id: true } });
      if (p?.oferta) {
        const o = { degrau: p.oferta.degrau, valor: p.oferta.valor, validaAte: preco!.validaAte };
        oferta = { ...o, ...(await registrarOferta({ negocioId, ...o, origem: preco!.origem }, tx)) };
      }
      return { id: e.id, primeira, lidas: lidas.map((x) => x.id), oferta };
    },
    { maxWait: 15_000, timeout: 15_000 },
  );
}

export type SituacaoEnvio = { pode: boolean; primeira: boolean; motivo?: Bloqueio; mensagem?: string; liberaEm?: string | null };

export async function situacaoEnvio(negocioId: string): Promise<SituacaoEnvio> {
  await importarPedidosAntigos();
  const n = await carregar(negocioId);
  if (!n) return { pode: false, primeira: false, motivo: "nao_encontrado", mensagem: "Negócio não encontrado." };
  const primeira = n._count.eventos === 0;
  const b = await travas(n, primeira, false);
  return b ? { pode: false, primeira, motivo: b.motivo, mensagem: b.message, liberaEm: b.extra.liberaEm ?? null } : { pode: true, primeira };
}

/**
 * Envia. `manual` = uma pessoa no painel apertou enviar: ignora pausa, limite
 * diário e espaçamento (as travas de robô), mas nunca a lista negra, o modo
 * teste nem o pedido de parar.
 */
export type OpcoesEnvio = {
  manual?: boolean;
  ignorarListaNegra?: boolean;
  /** Vira nota de voz com a Voz ligada em Conexões (o texto fica como transcrição). */
  emAudio?: boolean;
  /** Escrita pela IA: aparece marcada e conta os tokens. */
  porIa?: boolean;
  tokens?: number | null;
  /** Áudio gravado no navegador (já em ogg/opus): vai como nota de voz, sem gerar voz. */
  audioPronto?: { audio: Buffer; mime: string; ptt?: boolean; transcricao?: string | null } | null;
  /** Retomada da régua: conta no limite por dia mesmo se a pessoa escreveu por último ("ok"). */
  retomada?: boolean;
  /** Desconto que a régua oferece neste passo. */
  degrau?: number;
  /** Objeção que a mensagem da IA responde. */
  objecao?: string | null;
  /** Última conferência, já com a vaga trancada. Devolve por que não enviar, ou null. */
  conferir?: (c: Prisma.TransactionClient) => Promise<string | null>;
};

export async function enviarMensagem(negocioId: string, texto: string, autor: Autor, opcoes: OpcoesEnvio = {}) {
  const manual = !!opcoes.manual;
  await importarPedidosAntigos();
  const n = await carregar(negocioId);
  if (!n) throw new EnvioBloqueado("nao_encontrado", "Negócio não encontrado.");
  // Recusa cedo, sem gastar voz nem consulta. Quem vale é a conferência de reservar().
  const b = await travas(n, n._count.eventos === 0, manual, db, opcoes.retomada);
  if (b) throw b;

  if (!opcoes.ignorarListaNegra) {
    const lista = await checarTexto(texto);
    if (!lista.ok) {
      throw new EnvioBloqueado("lista_negra", `O texto tem ${lista.violacoes.length === 1 ? "um termo" : `${lista.violacoes.length} termos`} da lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}.`, { violacoes: lista.violacoes });
    }
  }

  // Preço: uma pessoa no painel diz o que quiser; o resto segue a escada.
  let preco: OfertaNoEnvio | undefined;
  const lido = await conferirPreco(n.id, texto, opcoes.degrau);
  if (lido) {
    if (lido.erro && !manual) throw new EnvioBloqueado("preco", lido.erro);
    if (opcoes.degrau !== undefined && lido.oferta?.degrau !== opcoes.degrau) throw new EnvioBloqueado("preco", "O texto deste passo precisa dizer o valor do desconto.");
    const daEscada = !lido.erro && lido.oferta && (!manual || opcoes.porIa || texto.includes("[data e hora]")) ? lido.oferta : null;
    const validaAte = daEscada ? validadeDe(daEscada.horas) : null;
    texto = comPrazo(texto, validaAte ?? (daEscada ? null : lido.situacao.vigente.validaAte), !!daEscada?.degrau, lido.situacao.fuso);
    if (!manual || daEscada) preco = { texto, degrau: opcoes.degrau, validaAte, esperado: daEscada?.degrau ?? null, origem: autor.agente === "REGUA" ? "REGUA" : opcoes.porIa ? "IA" : manual ? "VOCE" : "AGENTE" };
  }
  if (texto.includes("[data e hora]")) throw new EnvioBloqueado("preco", "O texto cita um prazo, mas não há oferta com prazo neste negócio.");

  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", "Nenhum WhatsApp ligado. Escolha um em Conexões.");
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", "O WhatsApp não está conectado.");

  let destino = n.whatsappJid;
  if (!destino) {
    try {
      destino = await cliente.verificar(n.whatsapp!);
    } catch (e) {
      // Consulta que falhou não diz nada sobre o número: a ficha fica como está.
      throw new EnvioBloqueado("consulta_falhou", `Não deu para conferir se o número tem WhatsApp. Tente daqui a pouco. (${(e instanceof Error ? e.message : String(e)).slice(0, 200)})`);
    }
    if (!destino) {
      await db.negocio.update({ where: { id: n.id }, data: { semWhatsapp: true } });
      throw new EnvioBloqueado("sem_whatsapp", "Este número não tem WhatsApp.");
    }
    await db.negocio.update({ where: { id: n.id }, data: { whatsappJid: destino } });
  }

  // A voz é gerada antes de reservar a vaga: se a voz falhar, nada foi gasto.
  let fala: { audio: Buffer; mime: string; arquivo: string } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    try {
      const f = await falar(texto, { tipo: "voz", negocioId });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      throw new EnvioBloqueado("sem_voz", e instanceof ErroVoz ? e.message : `Não deu para gerar a voz: ${e instanceof Error ? e.message : e}`);
    }
  }

  const vaga = await reservar(n.id, manual, opcoes.retomada, opcoes.conferir, preco);
  if (vaga instanceof EnvioBloqueado) throw vaga;
  const { primeira } = vaga;

  let r: { id: string; em: Date };
  try {
    r = fala ? await cliente.enviarAudio(destino, fala.audio, fala.mime) : await cliente.enviar(destino, texto, { primeira });
  } catch (e) {
    const erro = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    if (certezaQueNaoSaiu(e)) {
      await db.envio.update({ where: { id: vaga.id }, data: { status: "FALHOU", erro } });
      if (vaga.oferta) await db.oferta.deleteMany({ where: { id: vaga.oferta.id } });
      throw e;
    }
    // Pode ter saído: não repete sozinho, para ninguém receber em dobro.
    await db.envio.update({ where: { id: vaga.id }, data: { status: "INCERTO", erro } });
    await registrarEvento({ negocioId: n.id, ...autor, tipo: "NOTA", texto: `Envio sem confirmação, pode ter saído. Confira no celular antes de repetir: "${texto.slice(0, 500)}"` });
    await avisarDono(n.id, "conferir_envio", "Uma mensagem para este contato ficou sem confirmação. Confira no celular se ela saiu antes de mandar de novo.");
    throw new EnvioBloqueado("envio_incerto", "O WhatsApp não confirmou o envio, e a mensagem pode ter saído. Confira no celular antes de repetir.");
  }
  const evento = await db.$transaction(async (tx) => {
    await tx.envio.update({ where: { id: vaga.id }, data: { status: "ENVIADO" } });
    // O que a pessoa escreveu enquanto a mensagem saía ("digitando…") ainda não foi respondido: fica depois da nossa.
    const nova = manual ? null : await tx.evento.findFirst({ where: { negocioId: n.id, ...DE_GENTE, id: { notIn: vaga.lidas }, criadoEm: { gte: new Date(r.em.getTime() - 10 * 60_000) } }, orderBy: { criadoEm: "asc" }, select: { criadoEm: true } });
    const em = nova && nova.criadoEm <= r.em ? new Date(nova.criadoEm.getTime() - 1) : r.em;
    const e = await registrarEvento(
      {
        negocioId: n.id,
        ...autor,
        tipo: "MENSAGEM_ENVIADA",
        texto: fala ? "[áudio]" : texto,
        externoId: r.id,
        porAgente: !manual,
        criadoEm: em,
        porIa: opcoes.porIa,
        tokens: opcoes.tokens ?? null,
        objecao: vaga.oferta ? null : opcoes.objecao,
        ...(fala ? { midia: "audio", midiaArquivo: fala.arquivo, transcricao: opcoes.audioPronto ? (opcoes.audioPronto.transcricao ?? null) : texto } : {}),
      },
      tx,
    );
    await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: new Date() } });
    // Uma pessoa ou um agente assumiu a conversa: a volta marcada pela IA não vale mais.
    // Passar pelo robô não é assumir: a volta marcada para o fim do recesso (não a de daqui a pouco) continua.
    if (!opcoes.porIa) {
      const gente = manual || (await tx.evento.count({ where: { negocioId: n.id, ...DE_GENTE } })) > 0;
      await tx.negocio.updateMany({ where: { id: n.id, ...(gente ? {} : { retomarEm: { lt: new Date(Date.now() + 86_400_000) } }) }, data: { retomarEm: null } });
    }
    await avancarEtapa(n.id, "CONTATADO", autor, tx);
    if (vaga.oferta) {
      await tx.oferta.updateMany({ where: { id: vaga.oferta.id }, data: { eventoId: e.id, criadoEm: em } });
      await registrarEvento({ negocioId: n.id, ...autor, tipo: "PROPOSTA", texto: textoDaOferta(vaga.oferta) }, tx);
    } else if (manual) await anotarPrecoSeu(n.id, texto, tx);
    return e;
  });
  return { eventoId: evento.id, externoId: r.id, enviadaEm: evento.criadoEm, primeira };
}

/** Áudio que chegou: guarda o arquivo e transcreve (se houver Transcrição ligada). */
async function processarAudio(a: NonNullable<Recebida["audio"]>, negocioId: string | null = null): Promise<{ arquivo: string | null; transcricao: string | null }> {
  let dados: Buffer | null = null;
  try {
    dados = a.base64 ? Buffer.from(a.base64, "base64") : a.buscar ? await a.buscar() : null;
  } catch (e) {
    console.error("[conversa] áudio não baixou:", e instanceof Error ? e.message : e);
  }
  if (!dados?.length) return { arquivo: null, transcricao: null };
  const arquivo = await salvarMidia(dados, a.mime).catch(() => null);
  let transcricao: string | null = null;
  try {
    transcricao = (await transcrever(dados, a.mime, { tipo: "transcricao", negocioId }))?.trim() || null;
  } catch (e) {
    console.error("[conversa] transcrição falhou:", e instanceof Error ? e.message : e);
  }
  return { arquivo, transcricao };
}

/** Transcreve de novo um áudio já guardado (botão "Transcrever" e API). */
export async function retranscrever(eventoId: string) {
  const { lerMidia } = await import("@/lib/midia");
  const e = await db.evento.findUnique({ where: { id: eventoId }, select: { midiaArquivo: true, negocioId: true } });
  const m = e?.midiaArquivo ? await lerMidia(e.midiaArquivo) : null;
  if (!m) throw new Error("Este evento não tem áudio guardado.");
  const t = await transcrever(m.dados, m.mime, { tipo: "transcricao", negocioId: e!.negocioId });
  if (t === null) throw new Error("Nenhuma Transcrição ligada. Conecte uma em Conexões → Transcrição.");
  await db.evento.update({ where: { id: eventoId }, data: { transcricao: t } });
  return t;
}

/** Quem mandou mensagem e não está na esteira: vai para "Todas as conversas". */
async function gravarAvulsa(m: Recebida, conteudo: { texto: string; midia: string | null; arquivo: string | null; transcricao: string | null }, quando: Date) {
  if (await db.mensagemAvulsa.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida" as const;
  const telefone = m.telefone ?? (m.destino.includes("@s.whatsapp.net") || /^\d+$/.test(m.destino) ? m.destino.split("@")[0] : null);
  const conversa = await db.conversaAvulsa.upsert({
    where: { jid: m.destino },
    update: { ultimaEm: quando, ...(m.nome && !m.deMim ? { nome: m.nome } : {}), ...(telefone ? { telefone } : {}), ...(m.deMim ? { naoLidas: 0 } : { naoLidas: { increment: 1 } }) },
    create: { jid: m.destino, telefone, nome: m.deMim ? null : (m.nome ?? null), ultimaEm: quando, naoLidas: m.deMim ? 0 : 1 },
  });
  await db.mensagemAvulsa.create({
    data: {
      conversaId: conversa.id,
      externoId: m.id,
      deMim: m.deMim,
      texto: conteudo.texto.slice(0, 4000),
      midia: conteudo.midia,
      midiaArquivo: conteudo.arquivo,
      transcricao: conteudo.transcricao,
      automatica: !m.deMim && pareceAutomatica(conteudo.texto),
      criadoEm: quando,
    },
  });
  return "avulsa" as const;
}

/** Grava a mensagem que chegou no negócio certo e move a etapa. Número fora da esteira vira conversa avulsa. */
export async function receberMensagem(m: Recebida): Promise<"gravada" | "repetida" | "sem_negocio" | "avulsa"> {
  if (await db.evento.findUnique({ where: { externoId: m.id }, select: { id: true } })) return "repetida";
  await importarPedidosAntigos();
  porTras(despacharAvisos); // o que ficou na fila de antes de um reinício
  const vs = variantes(m.telefone ?? m.destino.split("@")[0]);
  const n = await db.negocio.findFirst({
    where: { OR: [{ whatsappJid: m.destino }, ...(vs.length ? [{ whatsapp: { in: vs } }] : [])] },
    orderBy: { criadoEm: "asc" },
    select: { id: true, whatsapp: true, whatsappJid: true, conversaPausada: true, etapa: true, motivoDescarte: true, retomarEm: true },
  });
  const quando = Number.isFinite(m.em.getTime()) && m.em.getTime() <= Date.now() ? m.em : new Date();

  // Áudio: arquivo + transcrição. As regras (automática, parar, humano) rodam sobre o texto transcrito.
  const audio = m.audio ? await processarAudio(m.audio, n?.id ?? null) : null;
  const midia = audio ? { midia: "audio", midiaArquivo: audio.arquivo, transcricao: audio.transcricao } : {};
  const texto = audio?.transcricao ?? m.texto;

  if (!n && !m.deMim && !pareceAutomatica(texto) && pedidoExplicito(texto) === "parar") await bloquearContato({ whatsapp: m.telefone, jid: m.destino }, "conversa", texto);
  if (!n) return gravarAvulsa(m, { texto: audio ? "[áudio]" : m.texto, midia: audio ? "audio" : null, arquivo: audio?.arquivo ?? null, transcricao: audio?.transcricao ?? null }, quando);
  const jid = n.whatsappJid ? {} : { whatsappJid: m.destino };

  if (m.deMim) {
    await db.$transaction(async (tx) => {
      await registrarEvento({ negocioId: n.id, agente: "VOCE", tipo: "MENSAGEM_ENVIADA", texto: audio ? "[áudio]" : m.texto, externoId: m.id, criadoEm: quando, ...midia }, tx);
      await tx.negocio.update({ where: { id: n.id }, data: { ...jid, retomarEm: null } });
      await tx.negocio.updateMany({ where: { id: n.id, contatadoEm: null }, data: { contatadoEm: quando } });
      await avancarEtapa(n.id, "CONTATADO", { agente: "CONVERSA" }, tx);
      await anotarPrecoSeu(n.id, texto, tx);
    });
    return "gravada";
  }

  const [anteriores, deGente, nossa, antes, repetido] = await Promise.all([
    db.evento.count({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA" } }),
    db.evento.count({ where: { negocioId: n.id, ...DE_GENTE } }),
    db.evento.findFirst({ where: { negocioId: n.id, tipo: "MENSAGEM_ENVIADA" }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true } }),
    db.evento.findFirst({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA" }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true, automatica: true } }),
    // O mesmo aviso, palavra por palavra, continua automático, demore quanto demorar. Texto curto ("oi") não serve de prova.
    m.texto.length >= 40 ? db.evento.findFirst({ where: { negocioId: n.id, tipo: "RESPOSTA_RECEBIDA", automatica: true, texto: m.texto }, select: { id: true } }) : null,
  ]);
  // Vídeo ou imagem sem texto logo depois do aviso automático faz parte dele.
  const anexoDoRobo = !!antes?.automatica && /^\[[^\]]+\]$/.test(m.texto) && quando.getTime() - antes.criadoEm.getTime() < 10_000;
  // Um "sair" digitado rápido continua sendo um pedido, não uma resposta de robô.
  const pedido = pareceAutomatica(texto) ? null : pedidoExplicito(texto);
  const automatica = !audio && !pedido && (anexoDoRobo || !!repetido || respostaAutomatica({ texto, primeiraResposta: anteriores === 0, soRobo: deGente === 0, recebidaEm: quando, nossaUltimaEm: nossa?.criadoEm ?? null }));

  // A data marcada com uma pessoa continua valendo ("ok", "até quinta"), a não ser que ela volte na véspera ou no dia com outro assunto.
  const mantemData = soConfirmou(texto) || (antes?.automatica === false && !!n.retomarEm && n.retomarEm.getTime() - quando.getTime() > 86_400_000);
  const evento = await db.$transaction(async (tx) => {
    // Chegou aqui depois de a IA ou a régua falar (áudio sendo transcrito): não foi respondida, então fica por último.
    const robo = automatica ? null : await tx.evento.findFirst({ where: { negocioId: n.id, tipo: "MENSAGEM_ENVIADA" }, orderBy: { criadoEm: "desc" }, select: { criadoEm: true, agente: true } });
    const quandoFica = robo && robo.agente !== "VOCE" && robo.criadoEm >= quando ? new Date(robo.criadoEm.getTime() + 1) : quando;
    const e = await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "RESPOSTA_RECEBIDA", texto: audio ? (audio.transcricao ?? "[áudio]") : m.texto, externoId: m.id, automatica, criadoEm: quandoFica, ...midia }, tx);
    await tx.negocio.update({
      where: { id: n.id },
      data: { ...jid, ...(automatica ? { respostaAutomatica: true } : mantemData ? {} : { retomarEm: null }), ...(pedido ? { conversaPausada: true } : {}) },
    });
    // Um "ok" à despedida de quem recusou não reabre a conversa.
    if (!automatica && !(n.etapa === "DESCARTADO" && n.motivoDescarte === "sem_interesse" && soConfirmou(texto))) await avancarEtapa(n.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    if (pedido === "parar") await bloquearContato({ whatsapp: n.whatsapp ?? m.telefone, jid: m.destino }, "conversa", texto, tx);
    if (pedido) {
      const nota = { parar: TEXTO_PARAR, humano: "Pediu para falar com uma pessoa. Conversa parada.", duvida: "Talvez tenha pedido para parar. Conversa parada até você decidir." }[pedido];
      await registrarEvento({ negocioId: n.id, agente: "CONVERSA", tipo: "NOTA", texto: nota }, tx);
    }
    return e;
  });

  if (pedido === "humano") await avisarDono(n.id, "passou_para_voce", "Pediu para falar com uma pessoa. A IA parou de responder.");
  else if (pedido === "duvida") await avisarDono(n.id, "duvida", "Talvez tenha pedido para parar. A conversa está parada até você decidir.");
  else if (!automatica && !pedido && (n.conversaPausada || n.etapa === "FECHADO")) await avisarDono(n.id, "escreveu_de_novo", n.conversaPausada ? "Escreveu de novo, e a IA não responde porque a conversa está parada." : "É um negócio fechado, e a IA não responde nesta etapa.");
  // Resposta humana: a IA (se ligada) responde depois de um atraso, sem segurar o webhook.
  else if (!automatica && !pedido) {
    const { agendarResposta } = await import("@/lib/ia/agente");
    agendarResposta(n.id, evento.id, !!audio);
  }
  // Robô respondeu a uma mensagem nossa: a IA tenta chegar a uma pessoa.
  else if (automatica && nossa && !n.conversaPausada) {
    const { agendarResposta } = await import("@/lib/ia/agente");
    agendarResposta(n.id, evento.id, false, true);
  }
  return "gravada";
}

/** Uma vez a cada melhora do detector (mude o número): remarca as respostas de robô gravadas como de gente. */
export async function corrigirRobosAntigos() {
  const chave = "robosAntigosCorrigidos:3";
  if (await db.config.findUnique({ where: { chave }, select: { chave: true } })) return;
  const rs = await db.evento.findMany({ where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, orderBy: { criadoEm: "asc" }, select: { id: true, tipo: true, negocioId: true, texto: true, automatica: true, midia: true, criadoEm: true } });
  const porNegocio = new Map<string, typeof rs>();
  for (const r of rs) porNegocio.set(r.negocioId, [...(porNegocio.get(r.negocioId) ?? []), r]);
  const ids = [...porNegocio.values()].flatMap((x) => robosNaoReconhecidos(x.map((r) => ({ ...r, nossa: r.tipo === "MENSAGEM_ENVIADA", em: r.criadoEm }))));
  await db.$transaction([
    db.evento.updateMany({ where: { id: { in: ids } }, data: { automatica: true } }),
    db.config.upsert({ where: { chave }, update: {}, create: { chave, valor: JSON.stringify(ids) } }),
  ]);
  if (ids.length) console.log(`[conversa] ${ids.length} respostas de robô antigas remarcadas.`);
}

// ------------------------------------------------------------------ conversas avulsas

/** Envio numa conversa avulsa (fora da esteira): só do painel, com lista negra e modo teste. */
export async function enviarAvulsa(conversaId: string, texto: string, opcoes: { ignorarListaNegra?: boolean; emAudio?: boolean; audioPronto?: OpcoesEnvio["audioPronto"] } = {}) {
  const [c, conv] = await Promise.all([configConversa(), db.conversaAvulsa.findUnique({ where: { id: conversaId } })]);
  if (!conv) throw new EnvioBloqueado("nao_encontrado", "Conversa não encontrada.");
  await importarPedidosAntigos();
  if (await pediuParar({ whatsapp: conv.telefone, jid: conv.jid })) throw new EnvioBloqueado("pediu_parar", MENSAGEM_PEDIU_PARAR);
  if (c.somenteTeste && !mesmoNumero(conv.telefone ?? conv.jid.split("@")[0], c.numerosTeste)) throw new EnvioBloqueado("modo_teste", "Modo teste ligado: só envia para os números de teste.");
  if (!opcoes.ignorarListaNegra && texto) {
    const lista = await checarTexto(texto);
    if (!lista.ok) throw new EnvioBloqueado("lista_negra", `O texto tem termo da lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}.`, { violacoes: lista.violacoes });
  }
  const cliente = await whatsapp();
  if (!cliente) throw new EnvioBloqueado("sem_provedor", "Nenhum WhatsApp ligado. Escolha um em Conexões.");
  if ((await cliente.situacao()).estado !== "conectado") throw new EnvioBloqueado("desconectado", "O WhatsApp não está conectado.");
  let fala: { audio: Buffer; mime: string; arquivo: string } | null = null;
  if (opcoes.audioPronto) fala = { ...opcoes.audioPronto, arquivo: await salvarMidia(opcoes.audioPronto.audio, opcoes.audioPronto.mime) };
  else if (opcoes.emAudio) {
    try {
      const f = await falar(texto, { tipo: "voz" });
      fala = { ...f, arquivo: await salvarMidia(f.audio, f.mime) };
    } catch (e) {
      throw new EnvioBloqueado("sem_voz", e instanceof Error ? e.message : String(e));
    }
  }
  const r = fala ? await cliente.enviarAudio(conv.jid, fala.audio, fala.mime) : await cliente.enviar(conv.jid, texto, { primeira: false });
  await db.$transaction([
    db.mensagemAvulsa.create({ data: { conversaId: conv.id, externoId: r.id, deMim: true, texto: fala ? "[áudio]" : texto, ...(fala ? { midia: "audio", midiaArquivo: fala.arquivo, transcricao: opcoes.audioPronto ? (opcoes.audioPronto.transcricao ?? null) : texto } : {}), criadoEm: r.em } }),
    db.conversaAvulsa.update({ where: { id: conv.id }, data: { ultimaEm: r.em, naoLidas: 0 } }),
  ]);
  return { externoId: r.id };
}

/** Põe a conversa avulsa na esteira: cria o negócio e leva as mensagens junto. */
export async function avulsaParaNegocio(conversaId: string, nome: string | null, autor: Autor) {
  const conv = await db.conversaAvulsa.findUnique({ where: { id: conversaId }, include: { mensagens: { orderBy: { criadoEm: "asc" } } } });
  if (!conv) throw new Error("Conversa não encontrada.");
  const { criarNegocio } = await import("@/lib/negocios");
  const numero = conv.telefone?.replace(/^55(?=\d{10,11}$)/, "") ?? null;
  const r = await criarNegocio({ nome: (nome || conv.nome || numero || "Contato do WhatsApp").slice(0, 120), whatsapp: numero, origem: "whatsapp" }, autor);
  await db.$transaction(async (tx) => {
    await tx.negocio.update({ where: { id: r.negocio.id }, data: { whatsappJid: conv.jid, contatadoEm: conv.mensagens.find((x) => x.deMim)?.criadoEm ?? null } });
    for (const x of conv.mensagens) {
      if (x.externoId && (await tx.evento.findUnique({ where: { externoId: x.externoId }, select: { id: true } }))) continue;
      await registrarEvento(
        { negocioId: r.negocio.id, agente: x.deMim ? "VOCE" : "CONVERSA", tipo: x.deMim ? "MENSAGEM_ENVIADA" : "RESPOSTA_RECEBIDA", texto: x.texto, externoId: x.externoId, automatica: x.automatica, criadoEm: x.criadoEm, midia: x.midia, midiaArquivo: x.midiaArquivo, transcricao: x.transcricao, lidaEm: new Date() },
        tx,
      );
    }
    if (conv.mensagens.some((x) => !x.deMim && !x.automatica)) await avancarEtapa(r.negocio.id, "RESPONDEU", { agente: "CONVERSA" }, tx);
    else if (conv.mensagens.some((x) => x.deMim)) await avancarEtapa(r.negocio.id, "CONTATADO", { agente: "CONVERSA" }, tx);
    await tx.conversaAvulsa.delete({ where: { id: conv.id } });
  });
  return r.negocio.id;
}
