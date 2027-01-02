/**
 * Regras puras da régua de comunicação: dado o que aconteceu com um negócio, qual é a
 * próxima mensagem, quando ela sai e por que não sai. Não lê banco nem envia nada.
 * A agenda é sempre recalculada da conversa: nada fica para trás quando a pessoa responde.
 */
import type { OfertaFeita } from "./precos-regras.ts";
import { dentroDoHorario, feriadoNacional, FUSO, type Horario, inicioDoDia, normalizar } from "./regras.ts";

export type Sequencia = "SEM_RESPOSTA" | "VIU_PREVIA" | "SUMIU" | "PROPOSTA" | "PIX" | "RECONQUISTA";

/** Dias (de calendário) depois do começo da sequência; a ordem é a prioridade na fila. */
export const SEQUENCIAS: Record<Sequencia, { nome: string; dias: number[]; passos: string[]; prioridade: number }> = {
  PIX: { nome: "Pix em aberto", dias: [1, 3], passos: ["Ajuda", "Vencimento"], prioridade: 0 },
  PROPOSTA: { nome: "Recebeu o preço", dias: [1, 3, 7, 14], passos: ["Dúvidas", "Primeira oferta", "Segunda oferta", "Encerramento"], prioridade: 1 },
  SUMIU: { nome: "Conversou e sumiu", dias: [2, 5, 12], passos: ["Última dúvida", "Exemplo", "Encerramento"], prioridade: 2 },
  VIU_PREVIA: { nome: "Viu a prévia", dias: [1, 5, 10], passos: ["Pergunta", "Ajuste", "Encerramento"], prioridade: 3 },
  SEM_RESPOSTA: { nome: "Sem resposta", dias: [3, 8], passos: ["Ideia nova", "Encerramento"], prioridade: 4 },
  RECONQUISTA: { nome: "Reconquista", dias: [60], passos: ["Uma última conversa"], prioridade: 5 },
};
export const ehSequencia = (v: unknown): v is Sequencia => typeof v === "string" && Object.hasOwn(SEQUENCIAS, v);

/** Entre duas mensagens nossas sem resposta. */
const FOLGA_DIAS = 2;
/** Passou disso, o passo perdeu a hora: segue para o próximo. */
const ATRASO_MS = 3 * 86_400_000;
/** Passou disso no último passo: só volta se o dono devolver. */
const PARADA_MS = 7 * 86_400_000;
/** Sem resposta depois do encerramento. */
const DESCARTE_DIAS = 7;
/** A reconquista não é urgente: aceita um atraso maior antes de precisar do dono. */
const PARADA_RECONQUISTA_MS = 30 * 86_400_000;
/** O lembrete do Pix sai este tempo antes do vencimento quando ele vence antes do dia 3. */
const ANTES_DO_VENCIMENTO_MS = 6 * 3_600_000;
/** O que você escreve até uma hora depois de um robô é para passar por ele. */
const PASSAR_DO_ROBO_MS = 3_600_000;
const FOLGA_PIX_MS = 12 * 3_600_000;

// ------------------------------------------------------------------ ramos

export type Ramo = "dentista" | "psicologo" | "nutricionista" | "comida" | "restaurante" | "padaria" | "mercado" | "beleza" | "advogado" | "outros";
export const RAMOS: Record<Ramo, { nome: string; destaque: string; de: number; ate: number }> = {
  dentista: { nome: "Dentistas", destaque: "com os tratamentos e botão para agendar pelo WhatsApp", de: 9, ate: 11 },
  psicologo: { nome: "Psicólogos", destaque: "com as formas de atendimento e botão para marcar conversa", de: 11, ate: 14 },
  nutricionista: { nome: "Nutricionistas", destaque: "com os tipos de consulta e botão para agendar", de: 9, ate: 11 },
  comida: { nome: "Hamburguerias e pizzarias", destaque: "com o cardápio e pedido direto no WhatsApp", de: 14, ate: 17 },
  restaurante: { nome: "Restaurantes", destaque: "com o cardápio e reserva de mesa pelo WhatsApp", de: 14, ate: 17 },
  padaria: { nome: "Padarias e cafés", destaque: "com os produtos e encomendas pelo WhatsApp", de: 14, ate: 16 },
  mercado: { nome: "Mercados", destaque: "com os setores e lista de compras pelo WhatsApp", de: 14, ate: 16 },
  beleza: { nome: "Salões e barbearias", destaque: "com os serviços e pedido de horário pelo WhatsApp", de: 10, ate: 12 },
  advogado: { nome: "Advogados", destaque: "com os serviços e botão direto para o WhatsApp", de: 9, ate: 17 },
  outros: { nome: "Outros", destaque: "com os serviços e botão direto para o WhatsApp", de: 9, ate: 17 },
};

const COMIDA = /hambur|\bburg|pizz|\bacai\b|fast.?food/;
/** A categoria diz mais que o nome. */
const POR_PALAVRA: [Ramo, RegExp][] = [
  ["comida", COMIDA],
  ["beleza", /cabel[ei]|barbear|barber|barbeir|hairdress|manicure|pedicure|esmalter|sobrancelh|\bnails?\b|\bbeauty\b|(?:salao|studio|estudio|espaco|centro|instituto) d[ea] beleza|\bbeleza\b|\bsalao\b(?! (?:de |paroquial|comunit))/],
  ["padaria", /padaria|panific|confeitar|cafeteria|doceria|\bbolos\b|\bbakery\b|\bcafe\b/],
  ["mercado", /mercad(?:o|inho)\b(?! livre)|supermarket|mercearia|hortifruti|greengrocer|\bconvenience\b/],
  ["comida", /lanch|delivery|\bfood\b/],
];

export function ramoDe(categoria: string | null | undefined, nome = ""): Ramo {
  const t = normalizar(`${categoria ?? ""} ${nome}`);
  if (/advogad|advocacia|juridic/.test(t)) return "advogado";
  if (/dentist|odonto|ortodont/.test(t)) return "dentista";
  if (/psicolog|psicotera|terapeuta/.test(t)) return "psicologo";
  if (/nutri/.test(t)) return "nutricionista";
  const [c, n] = [normalizar(categoria ?? ""), normalizar(nome)];
  if (/churrascaria/.test(c)) return "restaurante";
  // No Google, pizzaria e hamburgueria também aparecem só como "Restaurante".
  if (/restauran/.test(c)) return COMIDA.test(`${c} ${n}`) ? "comida" : "restaurante";
  for (const x of [c, n]) for (const [ramo, r] of POR_PALAVRA) if (r.test(x)) return ramo;
  if (/restauran|churrasc|sushi|marmit|\bbistro\b|\bcantina\b/.test(n)) return "restaurante";
  if (/burg|food|acai/.test(t)) return "comida";
  return "outros";
}

// ------------------------------------------------------------------ calendário

const diaLocal = (d: Date, fuso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(d);
export const horaLocal = (d: Date, fuso = FUSO) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: fuso, hour: "2-digit", hourCycle: "h23" }).format(d));
const minutos = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));

/** Feriado nacional e as vésperas de Natal e Ano Novo: ninguém quer uma retomada nesses dias. */
const semRetomada = (dia: string) => feriadoNacional(dia) || /-12-(?:24|31)$/.test(dia);

/** `dias` depois de `base`, no primeiro dia de envio, dentro da faixa do ramo, no fuso do cliente. O minuto é fixo por negócio. */
export function vaga(base: Date, dias: number, ramo: Ramo, h: Horario, semente: string, fuso = FUSO): Date {
  let dia = new Date(`${diaLocal(base, fuso)}T12:00:00Z`).getTime() + dias * 86_400_000;
  const texto = () => new Date(dia).toISOString().slice(0, 10);
  for (let i = 0; i < 30 && (!h.dias.includes(new Date(dia).getUTCDay()) || semRetomada(texto())); i++) dia += 86_400_000;
  const [abre, fecha] = [minutos(h.inicio), minutos(h.fim)];
  let [de, ate] = [Math.max(abre, RAMOS[ramo].de * 60), Math.min(fecha, RAMOS[ramo].ate * 60)];
  if (de >= ate) [de, ate] = [abre, Math.max(abre + 1, fecha)];
  let x = 0;
  for (const c of semente) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0;
  // Meio-dia UTC cai no mesmo dia em todo o Brasil.
  return new Date(inicioDoDia(new Date(dia), fuso).getTime() + (de + (x % (ate - de))) * 60_000);
}

/** A régua não tem "a qualquer hora": com a trava de horário desligada, vale a janela salva nela. */
export const janelaAberta = (h: Horario, agora: Date, fuso = FUSO) => !semRetomada(diaLocal(agora, fuso)) && dentroDoHorario({ ...h, ligado: true }, agora, fuso);

// ------------------------------------------------------------------ plano de um negócio

export type FalaRegua = { em: Date; nossa: boolean; automatica: boolean; quem: "VOCE" | "AGENTE" | "IA" | "REGUA" | "LEAD"; texto: string };
export type Fatos = {
  id: string;
  etapa: string;
  ramo: Ramo;
  /** Fuso do cliente (padrão: o do negócio). */
  fuso?: string;
  conversaParada: boolean;
  /** Volta marcada (recesso ou data combinada). */
  retomarEm: Date | null;
  temSite: boolean;
  /** Da mais antiga para a mais nova. */
  falas: FalaRegua[];
  /** Momentos em que alguém viu a prévia de verdade (visita curta não entra). */
  visitas: Date[];
  toques: { sequencia: string; passo: number; ciclo: string; em: Date }[];
  pausada: boolean;
  motivoPausa?: string | null;
  devolvidaEm: Date | null;
  adiadaAte?: Date | null;
  /** Preços já ditos a este negócio. */
  ofertas: OfertaFeita[];
  /** A última cobrança, se está em aberto ou venceu. confirmar: só o dono sabe se o Pix caiu. */
  cobranca: { id: string; criadaEm: Date; expiraEm: Date; confirmar: boolean; naoCaiuEm: Date | null } | null;
};

export type Plano =
  | { estado: "AGENDADA"; sequencia: Sequencia; passo: number; ciclo: string; quando: Date; motivo: string; /** Desconto que este passo oferece. */ degrau?: number }
  /** VOCE: está com o dono. ESPERA: volta sozinha. FIM: terminou. DESCARTAR: acabou sem resposta. FORA: a régua não cuida. */
  | { estado: "VOCE" | "ESPERA" | "FIM" | "DESCARTAR" | "FORA" | "PAUSADA"; motivo: string };

const CONFIRMA = new RegExp(
  `^(?:(?:${[
    "ok(?:ay|k*)", "ok", "blz", "beleza", "certo", "certinho", "ta(?: bom| certo| otimo)?", "esta bom", "tudo (?:bem|certo)", "entendi", "combinado", "perfeito", "otimo", "maravilha", "joia", "show(?: de bola)?", "legal", "entao", "igualmente",
    "muito", "obrigad[oa]", "obg", "vlw", "valeu", "agradeco", "(?:muito )?sucesso(?: (?:para|pra) (?:voce|voces|ti))?", "abracos?", "bo[am] (?:dia|tarde|noite|semana|fim de semana|trabalho)",
    "ate (?:mais|logo|breve|la|depois|amanha|segunda|terca|quarta|quinta|sexta)(?: feira)?",
  ].join("|")}) ?)+$`,
);

/** "ok", 👍 ou figurinha: respondeu, mas não abriu assunto. */
export function soConfirmou(texto: string): boolean {
  const t = normalizar(texto).trim();
  if (/^\[(?:figurinha|sticker|reacao)[^\]]*\]$/.test(t)) return true;
  if (t && !/[\p{L}\p{N}?]/u.test(t)) return true;
  return CONFIRMA.test(t.replace(/[^\p{L}\p{N}?]+/gu, " ").trim());
}

export const chaveDe = (p: { sequencia: string; passo: number; ciclo: string }) => `${p.sequencia}/${p.passo}/${p.ciclo}`;

type Agendar = (sequencia: Sequencia, passo: number, ciclo: string, quando: Date, degrau?: number) => Plano;

/** Pix em aberto: ajuda e lembrete do vencimento. Só com um "Não caiu" do dono depois da última mensagem. */
function planejarPix(c: NonNullable<Fatos["cobranca"]>, f: Fatos, nossa: Date, h: Horario, agora: Date, agendar: Agendar): Plano {
  if (c.expiraEm <= agora) return { estado: "VOCE", motivo: "O Pix venceu sem pagamento. Decida se renova, oferece outra coisa ou devolve para a régua." };
  const feitos = f.toques.filter((t) => t.sequencia === "PIX" && t.ciclo === c.id);
  const lembrete = new Date(Math.max(Math.min(vaga(c.criadaEm, 3, f.ramo, h, f.id, f.fuso).getTime(), c.expiraEm.getTime() - ANTES_DO_VENCIMENTO_MS), nossa.getTime() + FOLGA_PIX_MS));
  const ajuda = new Date(Math.max(vaga(c.criadaEm, 1, f.ramo, h, f.id, f.fuso).getTime(), nossa.getTime() + FOLGA_PIX_MS));
  const passo = feitos.some((t) => t.passo === 2) ? 3 : feitos.length || agora >= lembrete || ajuda >= lembrete ? 2 : 1;
  const quando = passo === 1 ? ajuda : lembrete;
  if (passo === 3 || quando >= c.expiraEm) return { estado: "ESPERA", motivo: "Aguardando o pagamento até o vencimento." };
  // Quem escreveu depois do "Não caiu" pode ter pago: precisa de outro.
  const gente = f.falas.findLast((x) => !x.nossa && !x.automatica);
  const desde = Math.max(c.criadaEm.getTime(), gente?.em.getTime() ?? 0, ...feitos.map((t) => t.em.getTime()));
  if (c.confirmar && !(c.naoCaiuEm && c.naoCaiuEm.getTime() > desde)) return { estado: "ESPERA", motivo: "Falta você dizer, em Cobranças, se o Pix caiu." };
  return agendar("PIX", passo, c.id, quando);
}

export function planejar(f: Fatos, h: Horario, agora = new Date()): Plano {
  if (f.etapa !== "CONTATADO" && f.etapa !== "RESPONDEU") return { estado: "FORA", motivo: "Fora das etapas da régua." };
  if (f.conversaParada) return { estado: "VOCE", motivo: "Conversa parada: está com você." };
  if (f.pausada) return { estado: "PAUSADA", motivo: f.motivoPausa || "Pausada por você." };
  const primeira = f.falas.find((x) => x.nossa);
  if (!primeira) return { estado: "FORA", motivo: "Ainda não recebeu a abertura." };
  // Data que passou há mais de um dia ficou esquecida (a IA foi desligada, por exemplo): não segura mais.
  if (f.retomarEm && agora.getTime() - f.retomarEm.getTime() < 86_400_000) return { estado: "ESPERA", motivo: `Volta marcada para ${f.retomarEm.toLocaleDateString("pt-BR", { timeZone: f.fuso ?? FUSO })}.` };

  const depois = (em: Date) => !f.devolvidaEm || em > f.devolvidaEm;
  // Passar por um robô de atendimento não é assumir a conversa: ninguém respondeu ainda.
  const assumiu = (x: FalaRegua) => {
    if (x.quem !== "VOCE" && x.quem !== "AGENTE") return false;
    const antes = f.falas.filter((y) => !y.nossa && y.em < x.em);
    if (antes.some((y) => !y.automatica)) return true;
    return x.quem === "VOCE" && !(antes.length && x.em.getTime() - antes.at(-1)!.em.getTime() < PASSAR_DO_ROBO_MS);
  };
  if (f.falas.some((x) => depois(x.em) && assumiu(x))) return { estado: "VOCE", motivo: "Você ou outro agente assumiu esta conversa." };

  const gente = f.falas.findLast((x) => !x.nossa && !x.automatica);
  const nossa = f.falas.findLast((x) => x.nossa)!;
  const foraDaRegua = f.falas.findLast((x) => x.nossa && x.quem !== "REGUA") ?? primeira;
  const confirmou = !!gente && gente.em > nossa.em && soConfirmou(gente.texto);
  if (gente && gente.em > nossa.em && !confirmou) return { estado: "VOCE", motivo: "A pessoa escreveu por último: falta a nossa resposta." };

  const agendar: Agendar = (sequencia, passo, ciclo, quando, degrau) => ({
    estado: "AGENDADA", sequencia, passo, ciclo, degrau,
    quando: f.adiadaAte && f.adiadaAte > quando ? f.adiadaAte : quando,
    motivo: `${SEQUENCIAS[sequencia].nome}: ${SEQUENCIAS[sequencia].passos[passo - 1].toLowerCase()}`,
  });
  // Devolver depois do vencimento é seguir sem aquele Pix.
  if (f.cobranca && !(f.cobranca.expiraEm <= agora && f.devolvidaEm && f.devolvidaEm > f.cobranca.expiraEm)) return planejarPix(f.cobranca, f, nossa.em, h, agora, agendar);

  // Um "ok" não abre ciclo: senão cada "ok" recomeçaria a sequência.
  const assunto = f.falas.findLast((x) => !x.nossa && !x.automatica && !soConfirmou(x.texto));
  const ciclo = assunto ? assunto.em.toISOString() : gente ? "ok" : "0";
  const encerrou = f.toques.filter((t) => t.sequencia !== "PIX" && t.passo === SEQUENCIAS[t.sequencia as Sequencia]?.dias.length && depois(t.em)).sort((a, b) => b.em.getTime() - a.em.getTime())[0];

  // Conversou de verdade e acabou: uma última tentativa, 60 dias depois, uma vez só.
  const reconquista = f.toques.filter((t) => t.sequencia === "RECONQUISTA").sort((a, b) => b.em.getTime() - a.em.getTime())[0];
  const acabou = (motivo: string): Plano => {
    if (!assunto) return { estado: "FIM", motivo };
    if (reconquista) {
      if (assunto.em > reconquista.em || !depois(reconquista.em) || (gente && gente.em > reconquista.em)) return { estado: "FIM", motivo: "A reconquista já foi feita." };
      return reconquista.em.getTime() + DESCARTE_DIAS * 86_400_000 <= agora.getTime() ? { estado: "DESCARTAR", motivo: "Não respondeu à reconquista." } : { estado: "FIM", motivo: "Reconquista enviada. Aguardando resposta até o descarte." };
    }
    const ultima = Math.max(nossa.em.getTime(), gente!.em.getTime(), f.devolvidaEm?.getTime() ?? 0);
    const quando = vaga(new Date(ultima), SEQUENCIAS.RECONQUISTA.dias[0], f.ramo, h, f.id, f.fuso);
    if (agora.getTime() - quando.getTime() > PARADA_RECONQUISTA_MS) return { estado: "VOCE", motivo: "Parada há tempo demais para a régua retomar sozinha. Devolva se quiser que ela retome." };
    return agendar("RECONQUISTA", 1, "0", quando);
  };
  if (encerrou && gente && gente.em > encerrou.em && !(assunto && assunto.em > encerrou.em)) return acabou("Só confirmou a despedida.");
  if (reconquista && assunto && assunto.em < reconquista.em) return acabou("Reconquista enviada.");
  const visita = f.visitas.filter((v) => v > primeira.em).sort((a, b) => a.getTime() - b.getTime())[0];
  const sequencia: Sequencia = gente ? (f.ofertas.length ? "PROPOSTA" : "SUMIU") : visita ? "VIU_PREVIA" : "SEM_RESPOSTA";
  const base = confirmou ? gente.em : sequencia === "VIU_PREVIA" ? visita : foraDaRegua.em;
  if (sequencia === "SEM_RESPOSTA" && f.temSite) return { estado: "FIM", motivo: "O negócio já tem site próprio." };

  if (sequencia === "VIU_PREVIA" && encerrou?.sequencia === "SEM_RESPOSTA") return { estado: "VOCE", motivo: "Abriu a prévia depois da despedida. Vale você chamar, ou devolver para a régua." };

  const { dias } = SEQUENCIAS[sequencia];
  const feitos = f.toques.filter((t) => t.sequencia === sequencia && t.ciclo === ciclo);
  let passo = Math.max(0, ...feitos.map((t) => t.passo)) + 1;
  // Já recebeu uma retomada antes de abrir a prévia: um passo a menos, para não passar de três mensagens sem resposta.
  if (sequencia === "VIU_PREVIA" && passo === 2 && f.toques.some((t) => t.sequencia === "SEM_RESPOSTA")) passo = 3;
  if (passo > dias.length) {
    if (sequencia !== "SEM_RESPOSTA") return acabou("Sequência completa, sem resposta.");
    if (!encerrou) return { estado: "FIM", motivo: "Sequência completa. Devolvida por você: não é descartada sozinha." };
    const fim = Math.max(...feitos.map((t) => t.em.getTime())) + DESCARTE_DIAS * 86_400_000;
    return fim <= agora.getTime() ? { estado: "DESCARTAR", motivo: "Não respondeu a nenhuma mensagem." } : { estado: "FIM", motivo: "Sequência completa. Aguardando resposta até o descarte." };
  }
  // Pelos dias da sequência e nunca colado na nossa última mensagem.
  const minimos = [vaga(nossa.em, sequencia === "PROPOSTA" && passo === 1 ? 1 : FOLGA_DIAS, f.ramo, h, f.id, f.fuso), ...[f.devolvidaEm, f.retomarEm].flatMap((x) => (x ? [vaga(x, 1, f.ramo, h, f.id, f.fuso)] : []))];
  const quandoSai = (p: number) => new Date(Math.max(vaga(base, dias[p - 1], f.ramo, h, f.id, f.fuso).getTime(), ...minimos.map((m) => m.getTime())));
  let quando = quandoSai(passo);
  const ultima = f.ofertas.reduce<OfertaFeita | null>((a, o) => (!a || o.degrau > a.degrau ? o : a), null);
  /** O desconto do passo só sai se for o próximo da escada e a oferta anterior já venceu. */
  const vez = (p: number) => {
    if (sequencia !== "PROPOSTA" || (p !== 2 && p !== 3)) return true;
    return ultima?.degrau === p - 2 && (p === 2 || !!ultima.validaAte);
  };
  // Oferta atrasada não é pulada: senão a escada perderia um degrau.
  while (passo < dias.length && (!vez(passo) || (agora.getTime() - quando.getTime() > ATRASO_MS && !(sequencia === "PROPOSTA" && passo > 1)))) quando = quandoSai(++passo);
  if (sequencia === "PROPOSTA" && passo === 3 && ultima!.validaAte! > quando) quando = vaga(ultima!.validaAte!, 1, f.ramo, h, f.id, f.fuso);
  if (sequencia === "PROPOSTA" && passo === 4 && ultima?.validaAte && ultima.validaAte > quando) quando = vaga(ultima.validaAte, 1, f.ramo, h, f.id, f.fuso);
  // Conversa antiga (de antes de ligar a régua, por exemplo) não recebe uma despedida do nada.
  if (agora.getTime() - quando.getTime() > PARADA_MS) return assunto ? acabou("") : { estado: "VOCE", motivo: "Parada há tempo demais para a régua retomar sozinha. Devolva se quiser que ela retome." };
  return agendar(sequencia, passo, ciclo, quando, sequencia === "PROPOSTA" && (passo === 2 || passo === 3) ? passo - 1 : undefined);
}

// ------------------------------------------------------------------ textos

export const LACUNAS = ["negócio", "destaque do ramo", "link", "validade", "último assunto", "preço", "data e hora", "link atualizado"] as const;
export type Lacunas = Partial<Record<(typeof LACUNAS)[number], string | null>>;

/** Só se sabe na hora do envio: fica por preencher enquanto o texto espera a sua aprovação. */
export const LACUNA_DA_HORA = "[data e hora]";

/** Lacunas do texto que não existem ("[nome]"). */
export const lacunasEstranhas = (texto: string) => [...texto.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]).filter((l) => !(LACUNAS as readonly string[]).includes(l));

/** Lacunas que só fazem sentido em alguns passos: preço nas ofertas, prazo nas ofertas e no Pix. Devolve o problema, ou null. */
export function problemaDoPasso(sequencia: string, passo: number, texto: string): string | null {
  const oferta = sequencia === "PROPOSTA" && (passo === 2 || passo === 3);
  if (oferta && !texto.includes("[preço]")) return "Este passo é uma oferta: use [preço] onde entra o valor.";
  if (!oferta && texto.includes("[preço]")) return "[preço] só funciona nos passos de oferta.";
  if (!oferta && sequencia !== "PIX" && texto.includes(LACUNA_DA_HORA)) return "[data e hora] só funciona nas ofertas e no Pix.";
  return null;
}

/** "da Clínica", "do Studio" ou, sem pista no nome, "de João Silva". */
function artigo(nome: string): "a" | "o" | "" {
  const t = normalizar(nome);
  if (/^(?:dra\b|a |as |clinica|casa|hamburgueria|pizzaria|lanchonete|padaria|panificadora|mercearia|cafeteria|churrascaria|peixaria|esmalteria|academia|loja|odonto|policlinica|cantina|confeitaria|marcenaria|farmacia|oficina|barbearia)/.test(t) || /\bpsicologa\b/.test(t)) return "a";
  if (/^(?:dr\b|o |os |consultorio|studio|estudio|instituto|espaco|restaurante|mercado|supermercado|mini ?mercado|bistro|centro|atelie|cafe\b|bar\b|salao|laboratorio|emporio|hospital|grupo)/.test(t) || /\bpsicologo\b/.test(t)) return "o";
  return "";
}

/** O nome como se fala dele: o da página de exemplo ou, sem ele, o do Google até o primeiro separador. */
export function nomeCurto(nome: string, naPagina?: string | null): string {
  const inteiro = nome.trim();
  const cortado = inteiro.split(/\s+[-–—|•·]\s+|\s*[|(]/)[0].trim();
  const curto = naPagina?.trim() || (cortado.length >= 5 ? cortado : inteiro);
  // Número fora do começo do nome cadastrado seria lido como preço na hora de enviar.
  const comeco = `${normalizar(inteiro)} `.startsWith(`${normalizar(curto)} `) && /\s/.test(curto);
  return /[[\]\n]/.test(curto) || curto.length > 60 || (/\d/.test(curto) && !comeco) ? inteiro : curto;
}

/** Preenche o texto; null se faltar algum valor (a mensagem nunca sai com buraco). */
export function preencherTexto(texto: string, valores: Lacunas, guardarHora = false): string | null {
  let falta = false;
  const g = artigo(valores["negócio"] ?? "");
  const comArtigo = texto.replace(/\b(da|a) (?=\[negócio\])/g, (_, p: string) => (p === "da" ? `d${g || "e"} ` : g && `${g} `));
  const t = comArtigo.replace(/\[([^\]]*)\]/g, (_, l: string) => {
    if (guardarHora && `[${l}]` === LACUNA_DA_HORA) return LACUNA_DA_HORA;
    const v = valores[l as keyof Lacunas]?.trim();
    if (!v) falta = true;
    return v ?? "";
  });
  return falta || !t.trim() ? null : t.trim();
}

export const TEXTOS: Record<Sequencia, { A: string; B: string }[]> = {
  PIX: [
    { A: "Conseguiu abrir o Pix ou prefere que eu mande o código de novo?", B: "Ficou alguma dúvida antes de começarmos?" },
    { A: "O Pix da [negócio] vale até [data e hora]. Quer que eu mantenha ou prefere deixar para depois?", B: "Seu Pix vence em [data e hora]. Posso ajudar com alguma coisa?" },
  ],
  PROPOSTA: [
    { A: "Ficou alguma dúvida sobre o que está incluído?", B: "Da proposta, o que pesa mais para vocês: prazo, valor ou o que vai na página?" },
    { A: "Consigo fazer por [preço] no Pix à vista até [data e hora]. Assim fica melhor?", B: "Se fechar até [data e hora], o site da [negócio] sai por [preço] no Pix. Quer seguir?" },
    { A: "Para começar ainda nesta semana, faço por [preço] no Pix até [data e hora]. Topa?", B: "Consigo chegar a [preço] à vista até [data e hora], com a mesma entrega. Fechamos?" },
    { A: "Vou encerrar a proposta da [negócio] por aqui. Se voltar a fazer sentido, é só me chamar.", B: "Esse projeto ficou para outro momento? Se sim, eu arquivo e não te incomodo mais." },
  ],
  RECONQUISTA: [
    { A: "Oi! Faz um tempo que falamos sobre a página da [negócio]. Atualizei o exemplo: [link atualizado]. Ainda faz sentido?", B: "Oi! Vocês chegaram a resolver a página da [negócio] ou isso ainda está na lista?" },
  ],
  SEM_RESPOSTA: [
    { A: "Oi! O exemplo de página da [negócio] está no ar, [destaque do ramo]: [link]. O que você achou?", B: "Oi! Este é o exemplo de página que montei para a [negócio]: [link]. Ficou com a cara de vocês?" },
    { A: "Vou encerrar por aqui para não encher seu WhatsApp. Se quiser ver o exemplo da [negócio] depois, é só me chamar.", B: "Posso arquivar o exemplo da [negócio] ou você ainda quer dar uma olhada?" },
  ],
  VIU_PREVIA: [
    { A: "Oi! O que você mudaria primeiro naquele exemplo da [negócio]?", B: "Oi! O exemplo ficou com a cara da [negócio] ou faltou alguma coisa?" },
    { A: "Dá para trocar fotos, cores e textos do exemplo. Quer me mandar uma foto da [negócio] para eu ajustar?", B: "Se você me disser os 3 serviços mais procurados, coloco no topo do exemplo da [negócio]. Quais são?" },
    { A: "Vou deixar o exemplo no ar até [validade]. Se fizer sentido, é só me chamar.", B: "Esse assunto ficou para depois ou posso arquivar o exemplo?" },
  ],
  SUMIU: [
    { A: "Sobre [último assunto], ficou alguma dúvida que eu possa resolver?", B: "Fiquei pensando em [último assunto]. Hoje, como vocês resolvem isso aí?" },
    { A: "Para ficar mais fácil de visualizar: [link]. É esse caminho que você imaginava?", B: "Posso te explicar em poucas linhas como funcionaria na [negócio]?" },
    { A: "Imagino que a correria esteja grande. Prefere que eu volte a falar em outro mês?", B: "Vou parar por aqui para não incomodar. Quando quiser retomar, o exemplo da [negócio] está guardado." },
  ],
};

/** Textos de fábrica corrigidos: ofereciam um link que já tinha ido e um áudio que ninguém gravaria. */
export const TEXTOS_CORRIGIDOS: Record<string, string> = {
  "Oi! Deixei pronto um exemplo de página da [negócio], [destaque do ramo]. Posso mandar o link?": TEXTOS.SEM_RESPOSTA[0].A,
  "Quer que eu grave um áudio curto explicando como funcionaria na [negócio]?": TEXTOS.SUMIU[1].B,
};

/** No lugar do primeiro toque de quem já recebeu o link: não repete o mesmo exemplo dias depois. */
export const TEXTOS_JA_TEM_LINK = [
  "Oi! Conseguiu ver o exemplo de página da [negócio]? Se quiser, troco as fotos e os textos pelos de vocês.",
  "Oi! Deu para abrir o exemplo de página da [negócio]? Me conta o que você mudaria nele.",
];

/** O link desta prévia (ou o endereço dela no sistema) já foi em alguma mensagem nossa. */
export function jaMandouLink(falas: string[], link: string, slug: string): boolean {
  const alvos = [link.replace(/\/+$/, ""), `/p/${slug}`];
  return falas.some((f) => alvos.some((a) => f.split(a).slice(1).some((resto) => !/^[\w-]/.test(resto))));
}

/** Freio: gente demais pedindo para parar nos últimos 7 dias. */
export const passouDoLimiteDeParadas = (contatados: number, pediram: number) => contatados >= 20 && pediram / contatados > 0.05;
