/**
 * Regras puras da conversa: reconhecer resposta automática (menu, ausência,
 * boas-vindas) e pedido explícito (parar / falar com uma pessoa).
 */

/** Fuso dos horários de envio, do "hoje" dos limites e das datas na tela. */
export const FUSO = process.env.TZ_NEGOCIO || "America/Cuiaba";

const DDDS = "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 93 94 96 98 99";
const FUSO_DO_DDD: Record<string, string> = {
  ...Object.fromEntries(DDDS.split(" ").map((d) => [d, "America/Sao_Paulo"])),
  65: "America/Cuiaba", 66: "America/Cuiaba", 67: "America/Campo_Grande", 68: "America/Rio_Branco", 69: "America/Porto_Velho", 92: "America/Manaus", 95: "America/Boa_Vista", 97: "America/Manaus",
};
/** Todos os fusos em que pode haver um cliente. */
export const FUSOS = [...new Set([FUSO, ...Object.values(FUSO_DO_DDD)])];

const FUSO_DA_UF: Record<string, string> = { MT: "America/Cuiaba", MS: "America/Campo_Grande", AC: "America/Rio_Branco", RO: "America/Porto_Velho", AM: "America/Manaus", RR: "America/Boa_Vista" };

/** O fuso do cliente: pelo estado escrito na cidade ("Cuiabá, MT") ou, sem ele, pelo DDD. Sem nenhum dos dois, o do negócio. */
export function fusoDe(n: { whatsapp?: string | null; cidade?: string | null } | null | undefined): string {
  const uf = (n?.cidade ?? "").match(/[\s,/(-](A[CLMP]|BA|CE|DF|ES|GO|M[AGST]|P[ABEIR]|R[JNORS]|S[CEP]|TO)\)?\s*$/)?.[1];
  if (uf) return FUSO_DA_UF[uf] ?? "America/Sao_Paulo";
  const ddd = (n?.whatsapp ?? "").replace(/\D/g, "").match(/^55(\d{2})\d{8,9}$/)?.[1];
  return (ddd && FUSO_DO_DDD[ddd]) || FUSO;
}

export const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Aviso de recesso ou férias coletivas: longo, com as datas e o tom de comunicado. Pede as três
 * coisas porque uma pessoa também escreve "estamos em recesso, mas me manda" e isso é resposta.
 */
function avisoDeRecesso(t: string): boolean {
  const data = String.raw`\d{1,2}(?:/\d{1,2}(?:/\d{2,4})?|º? de [a-z]{4,9}(?: de \d{4})?)`;
  return (
    t.length > 120 &&
    !t.includes("?") &&
    /\b(?:recesso|ferias coletivas)\b/.test(t) &&
    new RegExp(`\\b(?:de |do dia |entre )${data} (?:a|ate|e) (?:o dia )?${data}`).test(t) &&
    /\b(?:prezad[oa]s?|informamos|agradece(?:mos)?|desejamos|(?:nesse|neste|durante (?:esse|este|o)) periodo|retorna(?:remos|ndo) (?:ao|aos|as))\b/.test(t) &&
    !/\b(?:me (?:manda|mande|envia|envie|liga|ligue)|pode (?:mandar|enviar|ligar)|tenho interesse|gostei|quero|queria)\b/.test(t) &&
    pedidoExplicito(t) === null
  );
}

export function pareceAutomatica(corpo: string): boolean {
  const t = normalizar(corpo);
  // Botões e listas só saem de um atendimento automático (servicos/whatsapp/src/texto.ts).
  if (t.includes("[botoes do atendimento automatico]")) return true;
  const linkAgenda = /(?:https?:\/\/|www\.)\S*(?:topagenda|booksy|trinks|vagaro|agenda(?:click|pro)?|salao99|avec)\S*/i.test(corpo);
  const horario =
    /\b(?:seg(?:unda)?(?:\s*(?:a|ate|-)\s*sex(?:ta)?)?|sab(?:ado)?|dom(?:ingo)?)\b[^\n]{0,45}\b\d{1,2}(?::\d{2})?\s*(?:h|:|-|as)\s*\d{0,2}/.test(t) &&
    /(?:\n|;|\|).{0,20}\b(?:sab(?:ado)?|dom(?:ingo)?|seg(?:unda)?)\b/.test(t);
  const menu = /(?:^|\n)\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,}(?:\n\s*(?:opcao\s*)?[1-9][.)\-:]?\s+.{2,})+/i.test(t);
  // Robô de atendimento: "Você gostaria de *ver o cardápio* ou *falar com atendente*?"
  const opcoes = /\*[^*\n]{3,60}\*,?\s+ou\s+\*[^*\n]{3,60}\*/.test(t);
  return (
    /\b(mensagem automatica|resposta automatica|atendimento (automatico|virtual)|assistente virtual|seja (muito )?bem-vind[oa]|bem-vind[oa] (ao|a|a nossa|em)|como (posso|podemos) ajudar|agradece (o )?seu contato|obrigad[oa] por (entrar em contato|sua mensagem)|recebemos (sua|a sua) mensagem|sua mensagem (foi )?recebida|responderemos (em breve|assim que possivel)|retornaremos (em breve|assim que possivel)|logo (responderemos|retornaremos)|aguarde (um momento|nosso atendimento)|horario de (atendimento|funcionamento)|fora do horario|digite|escolha uma opcao|menu de opcoes|em breve (um|nosso) atendente|link para agendar|baixe? o app)\b/.test(t) ||
    avisoDeRecesso(t.replace(/\s+/g, " ")) ||
    linkAgenda ||
    horario ||
    menu ||
    opcoes
  );
}

/**
 * Automática pelo texto, ou pela pressa: em menos de 10 s não foi digitada. Vale para a 1ª resposta e,
 * enquanto só o robô falou (`soRobo`), para as longas: uma pessoa que chega manda um "oi" nesse tempo.
 * Em até 6 s, bastam 16 letras: ler a nossa mensagem e digitar "Olá, boa noite Fulano" leva mais do que isso.
 */
export function respostaAutomatica(e: { texto: string; primeiraResposta: boolean; soRobo: boolean; recebidaEm: Date; nossaUltimaEm: Date | null }): boolean {
  if (pareceAutomatica(e.texto)) return true;
  if (!e.nossaUltimaEm) return false;
  const ms = e.recebidaEm.getTime() - e.nossaUltimaEm.getTime();
  if (ms < 0 || ms >= 10_000) return false;
  return e.primeiraResposta || (e.soRobo && (e.texto.length >= 40 || (ms <= 6_000 && e.texto.trim().length >= 16)));
}

/**
 * Respostas de robô que ficaram gravadas como de gente, pelas mesmas regras de quando a mensagem chega.
 * `falas`: a conversa com um contato, nossa e dele, da mais antiga para a mais nova.
 */
export function robosNaoReconhecidos(falas: { id: string; nossa: boolean; texto: string; automatica: boolean; midia: string | null; em: Date }[]): string[] {
  const achados: string[] = [];
  const textos = new Set<string>();
  let nossaUltimaEm: Date | null = null;
  let anterior = null as { robo: boolean; em: Date } | null;
  let soRobo = true;
  for (const f of falas) {
    if (f.nossa) {
      nossaUltimaEm = f.em;
      continue;
    }
    const anexo: boolean = !!anterior?.robo && /^\[[^\]]+\]$/.test(f.texto) && f.em.getTime() - anterior.em.getTime() < 10_000;
    const robo: boolean =
      f.automatica ||
      (f.midia !== "audio" &&
        (pareceAutomatica(f.texto) || textos.has(f.texto) || anexo || (pedidoExplicito(f.texto) === null && respostaAutomatica({ texto: f.texto, primeiraResposta: !anterior, soRobo, recebidaEm: f.em, nossaUltimaEm }))));
    if (robo && !f.automatica) achados.push(f.id);
    if (robo && f.texto.length >= 40) textos.add(f.texto);
    if (!robo) soRobo = false;
    anterior = { robo, em: f.em };
  }
  return achados;
}

/** Quantas vezes a IA tenta passar do robô antes de desistir (conta desde a última resposta de gente). */
export const TENTATIVAS_ROBO = 3;

/** Sem ninguém do outro lado, a IA insiste sozinha uma vez, no dia seguinte. Depois disso, é com a régua. */
export const INSISTIR_ATE = 2;

/** regua: saiu pela régua de comunicação, então não é alguém assumindo a conversa. dono: ele mesmo escreveu, no painel ou no celular. */
type Fala = { nossa: boolean; automatica: boolean; porIa: boolean; texto: string; regua?: boolean; dono?: boolean };

/** Falta insistir? Só com robô do outro lado, e enquanto a IA falou menos de INSISTIR_ATE vezes com ele. `falas` vem da mais nova para a mais antiga. */
export const faltaInsistir = (falas: Fala[]) => falas.some((f) => !f.nossa) && falas.every((f) => f.nossa || f.automatica) && falas.filter((f) => f.nossa && f.porIa).length < INSISTIR_ATE;

/**
 * A conversa com o robô ainda tem saída? `falas` vem da mais nova para a mais antiga.
 * `retomada`: chegou o dia marcado, então o aviso repetido de antes não conta.
 * Fica de fora se o dono já respondeu nesta conversa, ou um agente depois de uma pessoa: quem assumiu continua.
 * Um agente que só passou pelo robô não assumiu nada: a IA segue de onde ele parou.
 * Para no limite de tentativas, ou quando o robô repete, depois de uma mensagem nossa, o que já tinha dito.
 */
export function podeContornar(falas: Fala[], retomada = false): boolean {
  const limpo = (t: string) => normalizar(t).replace(/\d+/g, "").replace(/\s+/g, " ").trim().slice(0, 300);
  const desdeGente = falas.findIndex((f) => !f.nossa && !f.automatica);
  const trecho = desdeGente < 0 ? falas : falas.slice(0, desdeGente);
  if (trecho.filter((f) => f.nossa && f.porIa).length >= TENTATIVAS_ROBO) return false;
  if (retomada) return true;
  if (falas.some((f, i) => f.nossa && !f.porIa && !f.regua && falas.slice(i + 1).some((x) => !x.nossa && (f.dono || !x.automatica)))) return false;
  const ultima = falas.find((f) => !f.nossa);
  const nossa = falas.findIndex((f) => f.nossa);
  if (!ultima || nossa < 0 || falas.indexOf(ultima) > nossa) return true;
  return !falas.slice(nossa + 1).some((f) => !f.nossa && limpo(f.texto) === limpo(ultima.texto));
}

/** Até onde se marca uma volta. */
export const RETOMAR_ATE_DIAS = 180;

/**
 * "2027-01-05" → esse dia entre 10h e 11h30 (sábado e domingo vão para segunda).
 * "2027-01-05T16:00" → esse dia, nessa hora, mesmo que seja hoje. null = data que não serve.
 */
export function diaDeRetomar(quando: string, agora = new Date(), fuso = FUSO): Date | null {
  const m = quando.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::00)?)?$/);
  if (!m) return null;
  const d = new Date(`${m[1]}T15:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== m[1]) return null;
  const teto = agora.getTime() + RETOMAR_ATE_DIAS * 86_400_000;
  if (m[2]) {
    const hora = Number(m[2]) + Number(m[3]) / 60;
    const em = inicioDoDia(d, fuso).getTime() + hora * 3_600_000;
    return hora >= 7 && hora < 21 && Number(m[3]) < 60 && em > agora.getTime() && em <= teto ? new Date(em) : null;
  }
  if (inicioDoDia(d, fuso).getTime() <= agora.getTime()) return null;
  const semana = d.getUTCDay();
  if (semana === 0 || semana === 6) d.setUTCDate(d.getUTCDate() + (semana === 6 ? 2 : 1));
  const inicio = inicioDoDia(d, fuso).getTime();
  if (inicio > teto) return null;
  return new Date(inicio + (10 + Math.random() * 1.5) * 3_600_000);
}

/** A mensagem inteira é só o pedido ("sair", "stop, por favor"). */
const SO_PARAR = /^(?:por favor,?\s*)?(?:sair|stop|parar?|parem|cancelar?|cancele|descadastrar?|remover?|remova|unsubscribe|chega|basta|nao quero(?: nao| mais)?)(?:[\s,]+(?:por favor|pf|pfv|obrigad[oa]|obg|ja))*$/;

const PARAR = [
  /\b(?:nao (?:tenho|temos|ha)(?: \w+)? interesse|sem interesse|nao (?:estou|estamos|to) interessad[oa]s?|nao me interessa)\b/,
  /\b(?:pare|para|parem|parar|pode parar|chega) (?:ja )?(?:de|com) (?:me |nos )?(?:mandar|enviar|escrever|chamar|ligar|incomodar|perturbar|encher|mensage(?:m|ns)|msgs?|spam|essas?|isso)\b/,
  /\bnao (?:me |nos )?(?:mande|mandem|envie|enviem|manda|mandar|envia|enviar|chame|chama|escreva|escreve|ligue|liga|procure|procura|perturbe|perturba|incomode|incomoda)\b.{0,25}\b(?:mais|mensage(?:m|ns)|msgs?|nada)\b/,
  /\bnao (?:quero|queremos|desejo|desejamos|gostaria(?: de)?|autorizo|autorizei|aceito)\b.{0,20}\b(?:receber|mensage(?:m|ns)|msgs?|contato|ser (?:contatad|incomodad|perturbad)[oa]|propaganda|spam)\b/,
  /\b(?:tir[ae]|tirar|remov[ae]|remover|retir[ae]|retirar|exclui|exclua|excluir|apag(?:a|ue|ar)|delet[ae]|deletar)\b.{0,20}\b(?:meu (?:numero|contato|telefone|cadastro|nome|whats\w*|zap)|(?:me|eu|nos)\b.{0,20}\b(?:lista|cadastro|contatos)|(?:dessa|desta|da|sua) (?:sua )?lista)\b/,
  /\bme (?:tir[ae]|remov[ae]|retir[ae]|exclu[ai]|descadastr[ae])\b(?!.{0,20}\b(?:duvidas?|fotos?)\b)/,
  /\b(?:quero|gostaria de|como faco (?:para|pra)) (?:sair (?:da|dessa|desta) lista|me descadastrar)\b/,
  /\bme (?:deixa|deixe|deixem) em paz\b/,
  /\bvou (?:te |lhe |voces? )?(?:bloquear|denunciar|processar)\b/,
  /\b(?:isso e|que) spam\b/,
];

/** Sinal de que a conversa continua: junto de um pedido de parar, quem decide é uma pessoa. */
const CONTINUA = /\?|\b(?:mas|porem|so que)\b.{0,60}\b(?:manda|mande|mandar|envia|envie|quero|queria|pode|preciso|gostei|explica|liga|ligue)\b|\b(?:me explica|quanto custa|qual o valor|tenho interesse sim)\b/;

/**
 * parar: não escrever nunca mais. humano: quer falar com gente.
 * duvida: talvez seja um pedido de parar; a conversa para e uma pessoa decide.
 */
export function pedidoExplicito(corpo: string): "humano" | "parar" | "duvida" | null {
  const t = normalizar(corpo).replace(/\s+/g, " ").trim();
  // "Você gostaria de falar com um atendente?" é o robô oferecendo, não a pessoa pedindo.
  if (/(?<!\b(?:voces?|vc) )\b(quero|preciso|posso|gostaria de)\b.{0,35}\b(falar|conversar)\b.{0,25}\b(humano|pessoa|atendente)\b|\b(atendimento humano|falar com humano)\b/.test(t)) return "humano";
  const limpo = t.replace(/[^\p{L}\p{N}\s,]+/gu, " ").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
  if (SO_PARAR.test(limpo)) return "parar";
  if (PARAR.some((r) => r.test(t))) return CONTINUA.test(t) ? "duvida" : "parar";
  return null;
}

/** Meia-noite de hoje no fuso escolhido (padrão: Cuiabá). */
export function inicioDoDia(agora = new Date(), fuso = FUSO): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(agora);
  const off = new Intl.DateTimeFormat("en-US", { timeZone: fuso, timeZoneName: "longOffset" }).formatToParts(agora).find((p) => p.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${dia}T00:00:00${off === "" ? "+00:00" : off}`);
}

/** Feriados nacionais ("AAAA-MM-DD"): os fixos e a Sexta-feira Santa. */
export function feriadoNacional(dia: string): boolean {
  if (["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"].includes(dia.slice(5))) return true;
  // Páscoa pelo cálculo gregoriano (Meeus); a Sexta-feira Santa é dois dias antes.
  const a = Number(dia.slice(0, 4));
  const [b, c, d] = [a % 19, Math.floor(a / 100), a % 100];
  const h = (19 * b + c - Math.floor(c / 4) - Math.floor((c - Math.floor((c + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (c % 4) + 2 * Math.floor(d / 4) - h - (d % 4)) % 7;
  const m = Math.floor((b + 11 * h + 22 * l) / 451);
  const pascoa = Date.UTC(a, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
  return new Date(pascoa - 2 * 86_400_000).toISOString().slice(0, 10) === dia;
}

export type Horario = { ligado: boolean; inicio: string; fim: string; dias: number[] };

/** Agora está dentro do horário de envio? Feriado nacional conta como fechado. */
export function dentroDoHorario(h: Horario, agora = new Date(), fuso = FUSO) {
  if (!h.ligado) return true;
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: fuso }).format(agora);
  if (!h.dias.includes(new Date(`${dia}T12:00:00Z`).getUTCDay()) || feriadoNacional(dia)) return false;
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: fuso, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(agora);
  return h.inicio <= h.fim ? hm >= h.inicio && hm < h.fim : hm >= h.inicio || hm < h.fim;
}
