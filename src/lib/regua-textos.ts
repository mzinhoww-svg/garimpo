import "server-only";

import { mesmoPublico, partes, placarDe, resultadosDe, saemDoAr, type Placar, type Resultado } from "@/lib/aprendizado-regras";
import type { Prisma } from "@/generated/prisma/client";
import { avisarSistema, porTras } from "@/lib/avisos";
import { NOTA_PARAR } from "@/lib/bloqueios";
import { configGeral, trancarEnvio } from "@/lib/config";
import { db } from "@/lib/db";
import { chamarIa, iaLigada } from "@/lib/ia/modelo";
import { checarTexto } from "@/lib/lista-negra";
import { LACUNA_DA_HORA, LACUNAS, lacunasEstranhas, preencherTexto, problemaDoPasso, SEQUENCIAS, TEXTOS, TEXTOS_CORRIGIDOS, type Ramo, type Sequencia } from "@/lib/regua-regras";

/**
 * Textos da régua e o que se aprende com eles: quanto cada versão trouxe, qual sai mais,
 * qual sai do ar e a versão nova que a IA propõe. Nada novo é enviado sem o sim do dono.
 */

type Versao = "A" | "B";
export const VERSOES: Versao[] = ["A", "B"];
export const ehVersao = (v: unknown): v is Versao => v === "A" || v === "B";

/** Os textos em uso, criando os de fábrica na primeira vez. O que saiu do ar não volta sozinho. */
export async function textosDaRegua() {
  const todos = await db.mensagemRegua.findMany();
  for (const t of todos) {
    const novo = t.ativa && TEXTOS_CORRIGIDOS[t.texto];
    // Só o que ninguém recebeu: resultado de texto antigo não passa para o novo.
    if (!novo) continue;
    await db.$transaction(async (tx) => {
      await trancarEnvio(tx);
      if (!(await tx.mensagemRegua.updateMany({ where: { id: t.id, texto: t.texto, toques: { none: {} } }, data: { texto: novo } })).count) return;
      await devolverRevisoes(t.id, tx);
      t.texto = novo;
    });
  }
  const faltam = Object.entries(TEXTOS).flatMap(([sequencia, passos]) => passos.flatMap((t, i) => VERSOES.map((versao) => ({ sequencia, passo: i + 1, versao, texto: t[versao] })))).filter((t) => !todos.some((a) => a.sequencia === t.sequencia && a.passo === t.passo && a.versao === t.versao));
  for (const t of faltam) await db.mensagemRegua.upsert({ where: { sequencia_passo_versao_edicao: { sequencia: t.sequencia, passo: t.passo, versao: t.versao, edicao: 1 } }, update: {}, create: t });
  return faltam.length ? db.mensagemRegua.findMany({ where: { ativa: true } }) : todos.filter((t) => t.ativa);
}

// ------------------------------------------------------------------ resultados

export type EnvioComResultado = Resultado & { negocioId: string; mensagemId: string | null; sequencia: string; passo: number; versao: string | null; ramo: string; hora: number; em: Date };

/** O resultado de cada mensagem da régua que saiu. Sempre refeito a partir do que aconteceu: nada fica velho. */
export async function enviosComResultado(filtro: { sequencia?: string; passo?: number } = {}, agora = new Date()): Promise<EnvioComResultado[]> {
  const ids = await db.toque.findMany({ where: { ...filtro, status: "ENVIADO" }, distinct: ["negocioId"], select: { negocioId: true } });
  if (!ids.length) return [];
  const negocioId = { in: ids.map((i) => i.negocioId) };
  // Todos os toques destes negócios: o seguinte fecha o prazo do anterior.
  const [toques, eventos, visitas, ofertas, pagas] = await Promise.all([
    db.toque.findMany({ where: { negocioId, status: "ENVIADO" } }),
    db.evento.findMany({ where: { negocioId, OR: [{ tipo: "MENSAGEM_ENVIADA" }, { tipo: "RESPOSTA_RECEBIDA", automatica: false }, { tipo: "NOTA", texto: { startsWith: NOTA_PARAR } }] }, select: { id: true, negocioId: true, tipo: true, agente: true, criadoEm: true } }),
    db.eventoPrevia.findMany({ where: { AND: [VIU, { previa: { negocioId } }] }, select: { criadoEm: true, previa: { select: { negocioId: true } } } }),
    // A oferta que a própria régua fez não é resultado dela.
    db.oferta.findMany({ where: { negocioId, origem: { not: "REGUA" } }, select: { negocioId: true, criadoEm: true } }),
    db.cobranca.findMany({ where: { negocioId, status: "PAGA", pagaEm: { not: null } }, select: { negocioId: true, pagaEm: true } }),
  ]);
  const por = <T,>(xs: T[], chave: (x: T) => string) => {
    const m = new Map<string, T[]>();
    for (const x of xs) m.set(chave(x), [...(m.get(chave(x)) ?? []), x]);
    return m;
  };
  const [ev, vi, of, pa] = [por(eventos, (e) => e.negocioId), por(visitas, (v) => v.previa.negocioId), por(ofertas, (o) => o.negocioId), por(pagas, (p) => p.negocioId!)];
  return [...por(toques, (t) => t.negocioId)].flatMap(([id, ts]) => {
    const es = ev.get(id) ?? [];
    const datas = (tipo: string) => es.filter((e) => e.tipo === tipo).map((e) => e.criadoEm);
    const rs = resultadosDe(
      ts.map((t) => ({ id: t.id, em: t.criadoEm, eventoId: t.eventoId })),
      { respostas: datas("RESPOSTA_RECEBIDA"), paradas: datas("NOTA"), nossas: es.filter((e) => e.tipo === "MENSAGEM_ENVIADA" && e.agente !== "REGUA").map((e) => ({ id: e.id, em: e.criadoEm })), visitas: (vi.get(id) ?? []).map((v) => v.criadoEm), propostas: (of.get(id) ?? []).map((o) => o.criadoEm), vendas: (pa.get(id) ?? []).map((p) => p.pagaEm!) },
      agora,
    );
    return ts
      .filter((t) => (!filtro.sequencia || t.sequencia === filtro.sequencia) && (!filtro.passo || t.passo === filtro.passo))
      .map((t) => ({ ...rs.find((r) => r.id === t.id)!, negocioId: id, mensagemId: t.mensagemId, sequencia: t.sequencia, passo: t.passo, versao: t.versao, ramo: t.ramo, hora: t.hora, em: t.criadoEm }));
  });
}

/** Visita que vale: 10 s ou mais, metade da página ou um clique. Quem está no painel não é rastreado. */
export const VIU = { OR: [{ tipo: "CLIQUE" }, { tipo: "ROLAGEM", valor: { gte: 50 } }, { tipo: "SAIU", valor: { gte: 10 } }] };

/** Placar de cada edição de texto (pelo id). */
export async function placares(filtro: { sequencia?: string; passo?: number } = {}): Promise<(mensagemId: string) => Placar> {
  const envios = await enviosComResultado(filtro);
  return (id) => placarDe(envios.filter((e) => e.mensagemId === id));
}

// ------------------------------------------------------------------ escolha e saída do ar

/** As versões do passo, a que deve sair agora primeiro. */
export async function emOrdem(sequencia: Sequencia, passo: number, ramo: Ramo) {
  const [a, b, ...mais] = (await textosDaRegua()).filter((t) => t.sequencia === sequencia && t.passo === passo).sort((x, y) => x.versao.localeCompare(y.versao));
  if (!a || !b) return [a, b, ...mais].filter((t) => !!t);
  const placar = await placares({ sequencia, passo });
  const p = mesmoPublico(a.texto, b.texto) ? partes(placar(a.id), placar(b.id)) : null;
  if (p) return Math.random() < p[0] ? [a, b] : [b, a];
  // Ainda não dá para comparar: revezam dentro do ramo, contando desde que as duas estão no ar.
  const desde = new Date(Math.max(a.criadoEm.getTime(), b.criadoEm.getTime()));
  const usos = await db.toque.findMany({ where: { mensagemId: { in: [a.id, b.id] }, status: { not: "PULADO" }, criadoEm: { gte: desde } }, select: { mensagemId: true, ramo: true } });
  const quantos = (id: string, r?: string) => usos.filter((u) => u.mensagemId === id && (!r || u.ramo === r)).length;
  const dif = quantos(a.id, ramo) - quantos(b.id, ramo) || quantos(a.id) - quantos(b.id) || Math.random() - 0.5;
  return dif < 0 ? [a, b] : [b, a];
}

const nomeDoPasso = (sequencia: string, passo: number) => `${SEQUENCIAS[sequencia as Sequencia].nome}, ${SEQUENCIAS[sequencia as Sequencia].passos[passo - 1].toLowerCase()}`;
const pct = (x: number, de: number) => `${de ? Math.round((100 * x) / de) : 0}%`;

/** Tira do ar o que perdeu ou incomodou, pede outra versão à IA e avisa o dono. true: algo saiu. */
export async function revisarPasso(sequencia: Sequencia, passo: number): Promise<boolean> {
  const ativos = (await textosDaRegua()).filter((t) => t.sequencia === sequencia && t.passo === passo);
  const placar = await placares({ sequencia, passo });
  const versoes = ativos.map((t) => ({ ...t, placar: placar(t.id) }));
  let saiu = false;
  for (const { versao: v, situacao } of saemDoAr(versoes)) {
    const outra = versoes.find((x) => x.id !== v.id);
    const motivo =
      situacao === "SUSPENSA"
        ? `${v.placar.paradas} de ${v.placar.enviados} pessoas pediram para parar depois dela.`
        : `Teve ${pct(v.placar.respostas, v.placar.maduros)} de respostas em ${v.placar.maduros} envios, contra ${pct(outra!.placar.respostas, outra!.placar.maduros)} da versão ${outra!.versao} em ${outra!.placar.maduros}.`;
    const r = await db.mensagemRegua.updateMany({ where: { id: v.id, ativa: true }, data: { ativa: false, situacao, motivo, saiuEm: new Date() } });
    if (!r.count) continue;
    saiu = true;
    // O que já tinha o sim do dono só cai se o texto incomodou.
    await db.regua.updateMany({ where: { mensagemId: v.id, estado: { in: situacao === "SUSPENSA" ? ["REVISAO", "APROVADA"] : ["REVISAO"] } }, data: { estado: "ATIVA", chave: null, texto: null, mensagemId: null } });
    const sobrou = (await db.mensagemRegua.count({ where: { sequencia, passo, ativa: true } })) > 0;
    const base = ((await configGeral()).appUrl || process.env.APP_URL || "").replace(/\/+$/, "");
    await avisarSistema(
      "regua_texto",
      [
        "*Garimpo: um texto da régua saiu do ar*",
        `${nomeDoPasso(sequencia, passo)}, versão ${v.versao}. ${motivo}`,
        sobrou ? "A outra versão continua saindo." : "Este passo fica parado até você aprovar um texto novo.",
        (await iaLigada()) ? "A IA vai sugerir outra versão na página Régua. Ela só entra com o seu sim." : "Escreva outra versão quando puder.",
        base && `Ver os textos: ${base}/regua#textos`,
      ].filter(Boolean).join("\n\n"),
      0,
    );
    // Por trás: a IA pode demorar, e o relógio cuida de mais gente.
    porTras(async () => {
      const falha = await pedirVersao(sequencia, passo, v.versao as Versao);
      if (falha) console.error("[regua] sugestão:", falha);
    });
  }
  return saiu;
}

// ------------------------------------------------------------------ textos novos

/** Devolve o que está errado no texto, ou null. */
async function conferir(sequencia: string, passo: number, texto: string): Promise<string | null> {
  if (!texto) return "O texto não pode ficar vazio.";
  if (texto.length > 600) return "Texto longo demais: use até 600 letras.";
  const estranhas = lacunasEstranhas(texto);
  if (estranhas.length) return `Não conheço [${estranhas.join("], [")}]. Veja as lacunas que existem no alto da lista.`;
  const lista = await checarTexto(texto);
  if (!lista.ok) return `Tem termo da lista negra: ${lista.violacoes.map((v) => `"${v.trecho}"`).join(", ")}.`;
  return problemaDoPasso(sequencia, passo, texto);
}

/** O que esperava revisão com um texto que mudou é escrito de novo. */
const devolverRevisoes = (mensagemId: string, c: Tx) => c.regua.updateMany({ where: { mensagemId, estado: { in: ["REVISAO", "APROVADA"] } }, data: { estado: "ATIVA", chave: null, texto: null, mensagemId: null } });
const proximaEdicao = async (l: Onde, c: Tx) => ((await c.mensagemRegua.aggregate({ where: l, _max: { edicao: true } }))._max.edicao ?? 0) + 1;
const temAtiva = async (l: Onde, c: Tx | typeof db = db) => (await c.mensagemRegua.count({ where: { ...l, ativa: true } })) > 0;
const recusarPendentes = (l: Onde, c: Tx, menos?: string) => c.mensagemRegua.updateMany({ where: { ...l, situacao: "SUGERIDA", ...(menos ? { id: { not: menos } } : {}) }, data: { situacao: "RECUSADA" } });

type Tx = Prisma.TransactionClient;
type Onde = { sequencia: string; passo: number; versao: string };
/** Muda os textos com a fila trancada: duas janelas ao mesmo tempo não deixam dois no ar. */
const trancado = <T,>(f: (tx: Tx) => Promise<T>) => db.$transaction(async (tx) => { await trancarEnvio(tx); return f(tx); });
const MUDOU = "Este texto já mudou ou saiu do ar. Recarregue a página.";
const OCUPADO = "Já há um texto no ar nesta versão. Recarregue a página.";
const RESPONDIDA = "Esta sugestão não espera mais resposta. Recarregue a página.";

/** Salva como edição nova: a contagem dela começa do zero. Devolve o que está errado, ou null. */
export async function salvarTexto(id: string, bruto: string): Promise<string | null> {
  const texto = bruto.trim();
  const m = await db.mensagemRegua.findUnique({ where: { id } });
  if (!m) return "Este texto não existe mais.";
  if (!m.ativa) return MUDOU;
  if (m.texto === texto) return null;
  const problema = await conferir(m.sequencia, m.passo, texto);
  if (problema) return problema;
  const l = { sequencia: m.sequencia, passo: m.passo, versao: m.versao };
  return trancado(async (tx) => {
    const r = await tx.mensagemRegua.updateMany({ where: { id, ativa: true }, data: { ativa: false, situacao: "EDITADA", saiuEm: new Date() } });
    if (!r.count) return MUDOU;
    await recusarPendentes(l, tx);
    await tx.mensagemRegua.create({ data: { ...l, edicao: await proximaEdicao(l, tx), texto } });
    await devolverRevisoes(id, tx);
    return null;
  });
}

/** Põe no ar um texto do dono no lugar vago. */
export async function escreverVersao(sequencia: string, passo: number, versao: Versao, bruto: string): Promise<string | null> {
  const texto = bruto.trim();
  const problema = await conferir(sequencia, passo, texto);
  if (problema) return problema;
  const l = { sequencia, passo, versao };
  return trancado(async (tx) => {
    if (await temAtiva(l, tx)) return OCUPADO;
    await recusarPendentes(l, tx);
    await tx.mensagemRegua.create({ data: { ...l, edicao: await proximaEdicao(l, tx), texto } });
    return null;
  });
}

/** O sim do dono à versão da IA, com ou sem mudanças. Só aqui ela entra no ar. */
export async function aprovarSugestao(id: string, bruto: string): Promise<string | null> {
  const texto = bruto.trim();
  const m = await db.mensagemRegua.findUnique({ where: { id } });
  if (m?.situacao !== "SUGERIDA") return RESPONDIDA;
  const problema = await conferir(m.sequencia, m.passo, texto);
  if (problema) return problema;
  const l = { sequencia: m.sequencia, passo: m.passo, versao: m.versao };
  return trancado(async (tx) => {
    if (await temAtiva(l, tx)) return OCUPADO;
    // criadoEm marca quando entrou no ar: é de onde o revezamento conta.
    const r = await tx.mensagemRegua.updateMany({ where: { id, situacao: "SUGERIDA" }, data: { ativa: true, situacao: "ATIVA", texto, criadoEm: new Date() } });
    if (!r.count) return RESPONDIDA;
    await recusarPendentes(l, tx, id);
    return null;
  });
}

export const recusarSugestao = (id: string) => db.mensagemRegua.updateMany({ where: { id, situacao: "SUGERIDA" }, data: { situacao: "RECUSADA" } });

const AJUDA_LACUNAS: Record<(typeof LACUNAS)[number], string> = {
  "negócio": "nome do negócio",
  "destaque do ramo": 'o que a página tem, ex.: "com o cardápio e pedido direto no WhatsApp"',
  link: "endereço do exemplo de página",
  validade: "até quando o exemplo fica no ar",
  "último assunto": 'do que se falava, ex.: "o agendamento pelo site"',
  "preço": "valor da oferta",
  "data e hora": "até quando a oferta ou o Pix vale",
  "link atualizado": "endereço do exemplo, só se ele mudou depois da conversa",
};

/** A IA escreve uma concorrente para o lugar vago. Fica como sugestão. Devolve o que deu errado, ou null. */
export async function pedirVersao(sequencia: Sequencia, passo: number, versao: Versao): Promise<string | null> {
  const l = { sequencia, passo, versao };
  if (await temAtiva(l)) return OCUPADO;
  if (await db.mensagemRegua.count({ where: { sequencia, passo, versao, situacao: "SUGERIDA" } })) return null;
  if (!(await iaLigada())) return "Nenhuma IA ligada em Conexões. Você pode escrever o texto.";
  const antigos = await db.mensagemRegua.findMany({ where: { sequencia, passo }, orderBy: { criadoEm: "desc" }, take: 12 });
  const placar = await placares({ sequencia, passo });
  const oferta = sequencia === "PROPOSTA" && (passo === 2 || passo === 3);
  const lacunas = LACUNAS.filter((l) => oferta || (l !== "preço" && (l !== "data e hora" || sequencia === "PIX")));
  const historico = antigos.map((t) => {
    const p = placar(t.id);
    const como = t.ativa ? "no ar" : { RETIRADA: "saiu: teve menos respostas", SUSPENSA: "saiu: pessoas pediram para parar", RECUSADA: "o dono recusou" }[t.situacao] ?? "antiga";
    return `- (${como}${p.maduros ? `; ${p.respostas} respostas em ${p.maduros} envios` : ""}) ${t.texto}`;
  });
  const sistema = [
    "Você escreve mensagens curtas de WhatsApp em português do Brasil para quem vende sites a pequenos negócios. Escreva UMA mensagem nova para o passo indicado, com uma ideia diferente das que já existem.",
    "Regras: até 220 letras; tom de conversa, educado, sem pressão; no máximo uma pergunta; sem emoji, sem travessão, sem título. Não invente fatos, resultados, clientes nem prazos. Não escreva preço, desconto, porcentagem nem endereço de site: use as lacunas.",
    `Lacunas que o sistema preenche (use só se servirem, escritas exatamente assim): ${lacunas.map((l) => `[${l}] = ${AJUDA_LACUNAS[l]}`).join("; ")}.`,
    oferta ? "Este passo é uma oferta: a mensagem precisa ter [preço] e [data e hora]." : "",
    "Responda só com o texto da mensagem, sem aspas.",
  ].filter(Boolean).join("\n\n");
  const pedido = `Passo: ${nomeDoPasso(sequencia, passo)} (${SEQUENCIAS[sequencia].dias[passo - 1]} dias depois).\n\nTextos que já existem neste passo:\n${historico.join("\n")}`;
  let falha = "";
  for (let vez = 0; vez < 2; vez++) {
    let texto: string;
    try {
      const r = await chamarIa({ sistema, mensagens: [{ papel: "usuario", texto: falha ? `${pedido}\n\nSua tentativa anterior não serviu: ${falha} Escreva outra.` : pedido }], maxTokens: 1500, uso: { tipo: "ia_escreve" } });
      texto = r.texto.trim().replace(/^["“']+|["”']+$/g, "").trim();
    } catch (e) {
      return `A IA não respondeu: ${(e instanceof Error ? e.message : String(e)).slice(0, 200)}`;
    }
    const igual = (x: string) => x.toLowerCase().replace(/\s+/g, " ");
    const seco = preencherTexto(texto, Object.fromEntries(LACUNAS.map((l) => [l, "x"])));
    falha =
      (await conferir(sequencia, passo, texto)) ??
      (/[{}<>\n]/.test(texto) ? "Veio com marcação ou mais de uma linha." : null) ??
      (texto.length > 300 ? "Ficou longa demais." : null) ??
      (/R\$|\d\s*%|\breais\b|https?:|www\./i.test(texto) ? "Tem preço, porcentagem ou endereço escrito à mão." : null) ??
      (oferta && !texto.includes(LACUNA_DA_HORA) ? "Faltou [data e hora]." : null) ??
      (!seco || antigos.some((t) => igual(t.texto) === igual(texto)) ? "É igual a um texto que já existe." : null) ??
      "";
    if (falha) continue;
    // Enquanto ela escrevia, o dono pode ter posto um texto ou outro pedido pode ter chegado antes.
    await trancado(async (tx) => {
      if ((await temAtiva(l, tx)) || (await tx.mensagemRegua.count({ where: { ...l, situacao: "SUGERIDA" } }))) return;
      await tx.mensagemRegua.create({ data: { ...l, edicao: await proximaEdicao(l, tx), texto, ativa: false, situacao: "SUGERIDA" } });
    });
    return null;
  }
  return `A IA não escreveu um texto que sirva: ${falha}`;
}

// ------------------------------------------------------------------ painel

export type LugarDeTexto = { versao: Versao; noAr: { id: string; texto: string; placar: Placar } | null; sugestao: { id: string; texto: string } | null; /** O último que saiu do ar daqui. */ saiu: { texto: string; situacao: string; motivo: string | null; em: Date | null } | null };

/** Cada passo com o que está no ar, o resultado e o que espera o dono. */
export async function quadroDeTextos(): Promise<{ sequencia: Sequencia; passo: number; lugares: LugarDeTexto[] }[]> {
  await textosDaRegua();
  const [todos, placar] = await Promise.all([db.mensagemRegua.findMany({ orderBy: { edicao: "desc" } }), placares()]);
  return (Object.keys(SEQUENCIAS) as Sequencia[]).flatMap((sequencia) =>
    SEQUENCIAS[sequencia].passos.map((_, k) => {
      const lugares = VERSOES.map((versao): LugarDeTexto => {
        const daqui = todos.filter((t) => t.sequencia === sequencia && t.passo === k + 1 && t.versao === versao);
        const [ativo, sugestao, saiu] = [daqui.find((t) => t.ativa), daqui.find((t) => t.situacao === "SUGERIDA"), daqui.find((t) => t.situacao === "RETIRADA" || t.situacao === "SUSPENSA")];
        return {
          versao,
          noAr: ativo ? { id: ativo.id, texto: ativo.texto, placar: placar(ativo.id) } : null,
          sugestao: !ativo && sugestao ? { id: sugestao.id, texto: sugestao.texto } : null,
          saiu: !ativo && saiu ? { texto: saiu.texto, situacao: saiu.situacao, motivo: saiu.motivo, em: saiu.saiuEm } : null,
        };
      });
      return { sequencia, passo: k + 1, lugares };
    }),
  );
}
