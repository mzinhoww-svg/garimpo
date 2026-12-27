/**
 * Regras puras da régua de comunicação: dado o que aconteceu com um negócio, qual é a
 * próxima mensagem, quando ela sai e por que não sai. Não lê banco nem envia nada.
 * A agenda é sempre recalculada da conversa: nada fica para trás quando a pessoa responde.
 */
import { dentroDoHorario, feriadoNacional, FUSO, type Horario, inicioDoDia, normalizar } from "./regras.ts";

export type Sequencia = "SEM_RESPOSTA" | "VIU_PREVIA" | "SUMIU";

/** Dias (de calendário) depois do começo da sequência; a ordem é a prioridade na fila. */
export const SEQUENCIAS: Record<Sequencia, { nome: string; dias: number[]; passos: string[]; prioridade: number }> = {
  SUMIU: { nome: "Conversou e sumiu", dias: [2, 5, 12], passos: ["Última dúvida", "Exemplo", "Encerramento"], prioridade: 0 },
  VIU_PREVIA: { nome: "Viu a prévia", dias: [1, 5, 10], passos: ["Pergunta", "Ajuste", "Encerramento"], prioridade: 1 },
  SEM_RESPOSTA: { nome: "Sem resposta", dias: [3, 8], passos: ["Ideia nova", "Encerramento"], prioridade: 2 },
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

// ------------------------------------------------------------------ ramos

export type Ramo = "dentista" | "psicologo" | "nutricionista" | "comida" | "outros";
export const RAMOS: Record<Ramo, { nome: string; destaque: string; de: number; ate: number }> = {
  dentista: { nome: "Dentistas", destaque: "com os tratamentos e botão para agendar pelo WhatsApp", de: 9, ate: 11 },
  psicologo: { nome: "Psicólogos", destaque: "com as formas de atendimento e botão para marcar conversa", de: 11, ate: 14 },
  nutricionista: { nome: "Nutricionistas", destaque: "com os tipos de consulta e botão para agendar", de: 9, ate: 11 },
  comida: { nome: "Hamburguerias e pizzarias", destaque: "com o cardápio e pedido direto no WhatsApp", de: 14, ate: 17 },
  outros: { nome: "Outros", destaque: "com os serviços e botão direto para o WhatsApp", de: 9, ate: 17 },
};

export function ramoDe(categoria: string | null | undefined, nome = ""): Ramo {
  const t = normalizar(`${categoria ?? ""} ${nome}`);
  if (/dentist|odonto|ortodont/.test(t)) return "dentista";
  if (/psicolog|psicotera|terapeuta/.test(t)) return "psicologo";
  if (/nutri/.test(t)) return "nutricionista";
  if (/hambur|burg|pizz|lanch|restauran|food|acai|delivery/.test(t)) return "comida";
  return "outros";
}

// ------------------------------------------------------------------ calendário

const diaLocal = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d);
export const horaLocal = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hourCycle: "h23" }).format(d));
const minutos = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));

/** `dias` depois de `base`, no primeiro dia de envio, dentro da faixa do ramo. O minuto é fixo por negócio. */
export function vaga(base: Date, dias: number, ramo: Ramo, h: Horario, semente: string): Date {
  let dia = new Date(`${diaLocal(base)}T12:00:00Z`).getTime() + dias * 86_400_000;
  const texto = () => new Date(dia).toISOString().slice(0, 10);
  for (let i = 0; i < 30 && (!h.dias.includes(new Date(dia).getUTCDay()) || feriadoNacional(texto())); i++) dia += 86_400_000;
  const [abre, fecha] = [minutos(h.inicio), minutos(h.fim)];
  let [de, ate] = [Math.max(abre, RAMOS[ramo].de * 60), Math.min(fecha, RAMOS[ramo].ate * 60)];
  if (de >= ate) [de, ate] = [abre, Math.max(abre + 1, fecha)];
  let x = 0;
  for (const c of semente) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0;
  // Meio-dia UTC cai no mesmo dia em todo o Brasil.
  return new Date(inicioDoDia(new Date(dia)).getTime() + (de + (x % (ate - de))) * 60_000);
}

/** A régua não tem "a qualquer hora": com a trava de horário desligada, vale a janela salva nela. */
export const janelaAberta = (h: Horario, agora: Date) => dentroDoHorario({ ...h, ligado: true }, agora);

// ------------------------------------------------------------------ plano de um negócio

export type FalaRegua = { em: Date; nossa: boolean; automatica: boolean; quem: "VOCE" | "AGENTE" | "IA" | "REGUA" | "LEAD"; texto: string };
export type Fatos = {
  id: string;
  etapa: string;
  ramo: Ramo;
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
};

export type Plano =
  | { estado: "AGENDADA"; sequencia: Sequencia; passo: number; ciclo: string; quando: Date; motivo: string }
  /** VOCE: está com o dono. ESPERA: volta sozinha. FIM: terminou. DESCARTAR: acabou sem resposta. FORA: a régua não cuida. */
  | { estado: "VOCE" | "ESPERA" | "FIM" | "DESCARTAR" | "FORA" | "PAUSADA"; motivo: string };

/** "ok", 👍 ou figurinha: respondeu, mas não abriu assunto. */
export function soConfirmou(texto: string): boolean {
  const t = normalizar(texto).trim();
  if (/^\[(?:figurinha|sticker|reacao)[^\]]*\]$/.test(t)) return true;
  if (t && !/[\p{L}\p{N}?]/u.test(t)) return true;
  return /^(?:ok(?:ay|k*)?|blz|beleza|certo|ta(?: bom| certo)?|tudo bem|entendi|obrigad[oa]|obg|vlw|valeu|show|legal)[\s!.,]*$/.test(t);
}

export const chaveDe = (p: { sequencia: string; passo: number; ciclo: string }) => `${p.sequencia}/${p.passo}/${p.ciclo}`;

export function planejar(f: Fatos, h: Horario, agora = new Date()): Plano {
  if (f.etapa !== "CONTATADO" && f.etapa !== "RESPONDEU") return { estado: "FORA", motivo: "Fora das etapas da régua." };
  if (f.conversaParada) return { estado: "VOCE", motivo: "Conversa parada: está com você." };
  if (f.pausada) return { estado: "PAUSADA", motivo: f.motivoPausa || "Pausada por você." };
  const primeira = f.falas.find((x) => x.nossa);
  if (!primeira) return { estado: "FORA", motivo: "Ainda não recebeu a abertura." };
  // Data que passou há mais de um dia ficou esquecida (a IA foi desligada, por exemplo): não segura mais.
  if (f.retomarEm && agora.getTime() - f.retomarEm.getTime() < 86_400_000) return { estado: "ESPERA", motivo: `Volta marcada para ${f.retomarEm.toLocaleDateString("pt-BR", { timeZone: FUSO })}.` };

  const depois = (em: Date) => !f.devolvidaEm || em > f.devolvidaEm;
  const respondeuAntes = (x: FalaRegua) => f.falas.some((y) => !y.nossa && y.em < x.em);
  if (f.falas.some((x) => depois(x.em) && (x.quem === "VOCE" || (x.quem === "AGENTE" && respondeuAntes(x))))) return { estado: "VOCE", motivo: "Você ou outro agente assumiu esta conversa." };

  const gente = f.falas.findLast((x) => !x.nossa && !x.automatica);
  const nossa = f.falas.findLast((x) => x.nossa)!;
  const foraDaRegua = f.falas.findLast((x) => x.nossa && x.quem !== "REGUA") ?? primeira;
  const confirmou = !!gente && gente.em > nossa.em && soConfirmou(gente.texto);
  if (gente && gente.em > nossa.em && !confirmou) return { estado: "VOCE", motivo: "A pessoa escreveu por último: falta a nossa resposta." };

  // Um "ok" não abre ciclo: senão cada "ok" recomeçaria a sequência.
  const assunto = f.falas.findLast((x) => !x.nossa && !x.automatica && !soConfirmou(x.texto));
  const ciclo = assunto ? assunto.em.toISOString() : gente ? "ok" : "0";
  const encerrou = f.toques.filter((t) => t.passo === SEQUENCIAS[t.sequencia as Sequencia]?.dias.length && depois(t.em)).sort((a, b) => b.em.getTime() - a.em.getTime())[0];
  if (encerrou && gente && gente.em > encerrou.em && !(assunto && assunto.em > encerrou.em)) return { estado: "FIM", motivo: "Só confirmou a despedida." };
  const visita = f.visitas.filter((v) => v > primeira.em).sort((a, b) => a.getTime() - b.getTime())[0];
  const sequencia: Sequencia = gente ? "SUMIU" : visita ? "VIU_PREVIA" : "SEM_RESPOSTA";
  const base = confirmou ? gente.em : sequencia === "VIU_PREVIA" ? visita : foraDaRegua.em;
  if (sequencia === "SEM_RESPOSTA" && f.temSite) return { estado: "FIM", motivo: "O negócio já tem site próprio." };

  if (sequencia === "VIU_PREVIA" && encerrou?.sequencia === "SEM_RESPOSTA") return { estado: "VOCE", motivo: "Abriu a prévia depois da despedida. Vale você chamar, ou devolver para a régua." };

  const { dias } = SEQUENCIAS[sequencia];
  const feitos = f.toques.filter((t) => t.sequencia === sequencia && t.ciclo === ciclo);
  let passo = Math.max(0, ...feitos.map((t) => t.passo)) + 1;
  // Já recebeu uma retomada antes de abrir a prévia: um passo a menos, para não passar de três mensagens sem resposta.
  if (sequencia === "VIU_PREVIA" && passo === 2 && f.toques.some((t) => t.sequencia === "SEM_RESPOSTA")) passo = 3;
  if (passo > dias.length) {
    if (sequencia !== "SEM_RESPOSTA") return { estado: "FIM", motivo: "Sequência completa, sem resposta." };
    if (!encerrou) return { estado: "FIM", motivo: "Sequência completa. Devolvida por você: não é descartada sozinha." };
    const fim = Math.max(...feitos.map((t) => t.em.getTime())) + DESCARTE_DIAS * 86_400_000;
    return fim <= agora.getTime() ? { estado: "DESCARTAR", motivo: "Não respondeu a nenhuma mensagem." } : { estado: "FIM", motivo: "Sequência completa. Aguardando resposta até o descarte." };
  }
  // Pelos dias da sequência e nunca colado na nossa última mensagem.
  const minimos = [vaga(nossa.em, FOLGA_DIAS, f.ramo, h, f.id), ...[f.devolvidaEm, f.retomarEm].flatMap((x) => (x ? [vaga(x, 1, f.ramo, h, f.id)] : []))];
  const quandoSai = (p: number) => new Date(Math.max(vaga(base, dias[p - 1], f.ramo, h, f.id).getTime(), ...minimos.map((m) => m.getTime())));
  while (passo < dias.length && agora.getTime() - quandoSai(passo).getTime() > ATRASO_MS) passo++;
  let quando = quandoSai(passo);
  // Conversa antiga (de antes de ligar a régua, por exemplo) não recebe uma despedida do nada.
  if (agora.getTime() - quando.getTime() > PARADA_MS) return { estado: "VOCE", motivo: "Parada há tempo demais para a régua retomar sozinha. Devolva se quiser que ela retome." };
  if (f.adiadaAte && f.adiadaAte > quando) quando = f.adiadaAte;
  return { estado: "AGENDADA", sequencia, passo, ciclo, quando, motivo: `${SEQUENCIAS[sequencia].nome}: ${SEQUENCIAS[sequencia].passos[passo - 1].toLowerCase()}` };
}

// ------------------------------------------------------------------ textos

export const LACUNAS = ["negócio", "destaque do ramo", "link", "validade", "último assunto"] as const;
export type Lacunas = Partial<Record<(typeof LACUNAS)[number], string | null>>;

/** Lacunas do texto que não existem ("[nome]"). */
export const lacunasEstranhas = (texto: string) => [...texto.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]).filter((l) => !(LACUNAS as readonly string[]).includes(l));

/** "da Clínica", "do Studio" ou, sem pista no nome, "de João Silva". */
function artigo(nome: string): "a" | "o" | "" {
  const t = normalizar(nome);
  if (/^(?:dra\b|a |as |clinica|casa|hamburgueria|pizzaria|lanchonete|padaria|academia|loja|odonto|policlinica|cantina|confeitaria|marcenaria|farmacia|oficina|barbearia)/.test(t) || /\bpsicologa\b/.test(t)) return "a";
  if (/^(?:dr\b|o |os |consultorio|studio|estudio|instituto|espaco|restaurante|centro|atelie|cafe\b|bar\b|salao|laboratorio|emporio|hospital|grupo)/.test(t) || /\bpsicologo\b/.test(t)) return "o";
  return "";
}

/** Preenche o texto; null se faltar algum valor (a mensagem nunca sai com buraco). */
export function preencherTexto(texto: string, valores: Lacunas): string | null {
  let falta = false;
  const g = artigo(valores["negócio"] ?? "");
  const comArtigo = texto.replace(/\b(da|a) (?=\[negócio\])/g, (_, p: string) => (p === "da" ? `d${g || "e"} ` : g && `${g} `));
  const t = comArtigo.replace(/\[([^\]]*)\]/g, (_, l: string) => {
    const v = valores[l as keyof Lacunas]?.trim();
    if (!v) falta = true;
    return v ?? "";
  });
  return falta || !t.trim() ? null : t.trim();
}

export const TEXTOS: Record<Sequencia, { A: string; B: string }[]> = {
  SEM_RESPOSTA: [
    { A: "Oi! Deixei pronto um exemplo de página da [negócio], [destaque do ramo]. Posso mandar o link?", B: "Oi! Este é o exemplo de página que montei para a [negócio]: [link]. Ficou com a cara de vocês?" },
    { A: "Vou encerrar por aqui para não encher seu WhatsApp. Se quiser ver o exemplo da [negócio] depois, é só me chamar.", B: "Posso arquivar o exemplo da [negócio] ou você ainda quer dar uma olhada?" },
  ],
  VIU_PREVIA: [
    { A: "Oi! O que você mudaria primeiro naquele exemplo da [negócio]?", B: "Oi! O exemplo ficou com a cara da [negócio] ou faltou alguma coisa?" },
    { A: "Dá para trocar fotos, cores e textos do exemplo. Quer me mandar uma foto da [negócio] para eu ajustar?", B: "Se você me disser os 3 serviços mais procurados, coloco no topo do exemplo da [negócio]. Quais são?" },
    { A: "Vou deixar o exemplo no ar até [validade]. Se fizer sentido, é só me chamar.", B: "Esse assunto ficou para depois ou posso arquivar o exemplo?" },
  ],
  SUMIU: [
    { A: "Sobre [último assunto], ficou alguma dúvida que eu possa resolver?", B: "Fiquei pensando em [último assunto]. Hoje, como vocês resolvem isso aí?" },
    { A: "Para ficar mais fácil de visualizar: [link]. É esse caminho que você imaginava?", B: "Quer que eu grave um áudio curto explicando como funcionaria na [negócio]?" },
    { A: "Imagino que a correria esteja grande. Prefere que eu volte a falar em outro mês?", B: "Vou parar por aqui para não incomodar. Quando quiser retomar, o exemplo da [negócio] está guardado." },
  ],
};

/** Freio: gente demais pedindo para parar nos últimos 7 dias. */
export const passouDoLimiteDeParadas = (contatados: number, pediram: number) => contatados >= 20 && pediram / contatados > 0.05;
