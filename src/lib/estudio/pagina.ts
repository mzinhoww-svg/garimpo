/**
 * Estúdio: monta a página de um negócio. O modelo guarda só o ramo; o estilo, a capa,
 * as fotos e o cardápio são escolhidos na hora, pelos dados do negócio (escolha.ts),
 * e cada escolha pode ser trocada nos valores da prévia.
 */
import { FOTOS } from "./acervo.ts";
import { escolher, fotoValida, nomeCurto } from "./escolha.ts";
import { CIDADES, RAMOS_ESTUDIO, type Item } from "./ramos.ts";
import { CAMPOS_ESTUDIO } from "./campos.ts";
import { comCor, contraste, FONTES, TEMAS, type Fonte } from "./temas.ts";
import { CSS } from "./estilo.ts";
import { JS } from "./script.ts";

export type Valores = Record<string, string>;

const RE_ESTUDIO = /<!--\s*garimpo:estudio=([a-z]+)[\s\S]*?-->/;
/** O ramo, se o HTML do modelo é do Estúdio. */
export const ramoDoEstudio = (html: string) => {
  const r = RE_ESTUDIO.exec(html)?.[1];
  return r && Object.hasOwn(RAMOS_ESTUDIO, r) ? r : null;
};
/** O HTML guardado no modelo: as marcações fazem os campos aparecerem no painel e na API. */
export const htmlDoEstudio = (ramo: string) =>
  `<!doctype html>\n<!-- garimpo:estudio=${ramo}\nEsta página é montada pelo Estúdio: estilo, fotos e textos mudam para cada negócio.\n${["nome", "cidade", "endereco", "telefone", "whatsapp_link", "maps_link", "nota", "avaliacoes", ...Object.keys(CAMPOS_ESTUDIO)].map((c) => `{{${c}}}`).join(" ")}\n-->\n<title>{{nome}}</title>`;

export const MODELOS_ESTUDIO = Object.entries(RAMOS_ESTUDIO).map(([id, r]) => ({
  slug: `estudio-${id}`,
  nome: r.nome,
  resumo: r.resumo,
  html: htmlDoEstudio(id),
  exemplo: { cidade: "Itapema", endereco: "Av. Nereu Ramos, 1200 - Meia Praia, Itapema - SC, 88220-000", telefone: "(47) 99999-0000", nota: "4,9", avaliacoes: "312", ...r.exemplo } as Valores,
}));

// ------------------------------------------------------------------ peças

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const seguro = (u: string | undefined, r: RegExp) => (u && r.test(u) ? esc(u) : "");
const PASTA = "/modelos/estudio";

const traco = (d: string, n = 22) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  mais: traco('<path d="M12 5v14M5 12h14"/>'),
  menos: traco('<path d="M5 12h14"/>'),
  fechar: traco('<path d="M6 6l12 12M18 6L6 18"/>'),
  ok: traco('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18),
  lupa: traco('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 20),
  sacola: traco('<path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0"/>'),
  zap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.200-1.200l-.3-.2-3 .8.8-2.900-.2-.3A8.200 8.200 0 1 1 12 20.200zm4.500-6.100c-.2-.1-1.500-.7-1.700-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.500.1a6.700 6.700 0 0 1-3.300-2.900c-.3-.4.2-.4.7-1.300.1-.2 0-.300 0-.400l-.8-1.800c-.2-.500-.4-.400-.6-.400h-.5a1 1 0 0 0-.7.300 2.900 2.900 0 0 0-.9 2.200 5 5 0 0 0 1.100 2.700 11.500 11.500 0 0 0 4.400 3.900c1.600.7 2.300.7 3.100.6a2.600 2.600 0 0 0 1.700-1.200 2.100 2.100 0 0 0 .1-1.200c0-.1-.2-.2-.5-.300z"/></svg>',
};
const estrela = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.500l2.900 6.200 6.800.8-5 4.600 1.300 6.700-6-3.400-6 3.400 1.300-6.700-5-4.600 6.800-.8z"/></svg>';

function img(foto: string, grande: boolean, capa = false, alt?: string) {
  const f = Object.hasOwn(FOTOS, foto) ? FOTOS[foto] : null;
  const ordem = capa ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
  if (!f) return `<img src="${esc(foto)}" alt="${esc(alt ?? "")}" ${ordem}>`;
  const usar = grande && f[3];
  const srcset = usar ? ` srcset="${PASTA}/${foto}-p.webp 640w, ${PASTA}/${foto}.webp ${f[1]}w" sizes="(min-width:900px) 60vw, 100vw"` : "";
  return `<img src="${PASTA}/${foto}${usar ? "" : "-p"}.webp"${srcset} width="${f[1]}" height="${f[2]}" alt="${esc(alt ?? f[0])}" ${ordem}>`;
}

const letra = (f: Fonte) => {
  const [familia, variavel] = FONTES[f];
  return `@font-face{font-family:"${familia}";src:url(${PASTA}/fontes/${f}.woff2) format("woff2");font-weight:${variavel ? "200 900" : "100 900"};font-display:swap}`;
};

/** O tamanho do título cabe no celular e no computador seja qual for o nome. */
function tamanhos(nome: string, tamanho: number, capa: string) {
  const maior = Math.max(...nome.split(/[\s-]+/).map((p) => p.length));
  const n = nome.length;
  const cheio = n <= 10 ? 1 : n <= 16 ? 0.86 : n <= 24 ? 0.72 : n <= 34 ? 0.6 : 0.5;
  const larg = tamanho > 1.2 ? 0.46 : 0.6;
  const max = capa === "mosaico" ? 760 : 500;
  const rem = (px: number) => `${(px / 16).toFixed(3)}rem`;
  return [rem(Math.min(74 * cheio * tamanho, 338 / (maior * larg))), rem(Math.min((capa === "mosaico" ? 136 : 104) * cheio * tamanho, max / (maior * larg)))];
}

const GENERICA = /^(de|da|do|das|dos|e|em|the|o|a|la|un|una|restaurante|petiscaria|choperia|churrascaria|pizzaria|hamburgueria|lanchonete|bar|barbearia|barber|shop|padaria|panificadora|confeitaria|cafeteria|café|mercado|supermercado|minimercado|mini|studio|studío|estúdio|espaço|cantina|italiana|salão|beleza|beléza|cabeleireiros?|cabelos?)$/i;
/** As iniciais do selo: do nome próprio, ou do nome todo quando só sobra uma palavra ("Barbearia VIP" vira BV). */
export function iniciaisDe(nome: string) {
  const palavras = nome.split(/\s+/).filter((x) => /^[\p{L}\d]/u.test(x));
  const proprias = palavras.filter((x) => !GENERICA.test(x));
  const usar = proprias.length > 1 ? proprias : palavras.filter((x) => x.length > 2 || proprias.includes(x));
  return usar.slice(0, 2).map((x) => x[0]).join("").toUpperCase() || nome.slice(0, 1).toUpperCase();
}

/** No topo cabe pouco: "Panificadora e Confeitaria Dom Gabriel" vira "Dom Gabriel". */
export function marcaCurta(nome: string) {
  if (nome.length <= 18) return nome;
  const p = nome.split(/\s+/);
  let [i, f] = [0, p.length];
  while (i < f && GENERICA.test(p[i])) i++;
  if (i > 0 && /^(la|the|o|a|un|una)$/i.test(p[i - 1])) i--;
  while (f > i && GENERICA.test(p[f - 1])) f--;
  const curta = p.slice(i, f).join(" ");
  return curta.length > 3 ? curta : nome;
}

// ------------------------------------------------------------------ página

export function montarPagina(ramoId: string, v: Valores): string {
  const e = escolher(ramoId, v);
  const { ramo, esp, capa } = e;
  const tema = TEMAS[e.temaId];
  const c = comCor(tema.cores, v.cor);
  const cidade = (v.cidade ?? "").split(",")[0].trim();
  const nome = nomeCurto(v.nome || "Seu negócio", cidade, e.bairro);
  const zap = seguro(v.whatsapp_link?.split("?")[0], /^https:\/\/wa\.me\/\d+$/);
  const tel = seguro(v.tel_link, /^tel:\+?\d+$/);
  const mapa = seguro(v.maps_link, /^https:\/\//) || (v.endereco ? esc(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.nome} ${v.endereco}`)}`) : "");
  const logo = fotoValida(v.logo);
  const agenda = ramo.tipo === "agenda";
  const nao = (x?: string) => /^n[aã]o$/i.test(x?.trim() ?? "");
  // Quem atende por ordem de chegada não reserva mesa nem marca hora.
  const chegada = agenda && nao(v.reserva);
  const reserva = ramo.reserva && !nao(v.reserva);
  const modos = (ramo.modos ?? []).filter((m) => !nao(v.entrega) || !/entreg|receber/i.test(m));
  const rotulos = chegada
    ? { ...ramo.rotulos, secao: "Escolha e venha", botao: "Ver os serviços", barra: "Perguntar da fila", mensagem: "Oi! Quero ir aí hoje. Como está a fila?", nota: ramo.rotulos.nota.replace("Serviços e horários", "Serviços") }
    : ramo.rotulos;
  const fraseDoRamo = chegada ? esp.frase.replace("com hora marcada", "por ordem de chegada") : esp.frase;
  const frase = v.frase || (cidade ? fraseDoRamo.replace("{cidade}", cidade) : fraseDoRamo.replace(/ em \{cidade\}/, ""));
  const [h1m, h1] = tamanhos(nome, tema.tamanho, capa);
  const notaNum = Number((v.nota ?? "").replace(",", "."));
  const nota = notaNum.toFixed(1).replace(".", ",");
  const endereco = (v.endereco ?? "").replace(/,?\s*\d{5}-?\d{3}\s*$/, "").replace(/^\d{8} - /, "");
  const comNota = notaNum >= 4 && Number(v.avaliacoes) > 0;
  const quantas = Number(v.avaliacoes || 0).toLocaleString("pt-BR");
  const rotuloZap = zap ? "no WhatsApp" : "por telefone";
  const og = e.og;
  const mensagem = rotulos.mensagem;

  const selo = logo ? `<span class="selo ${tema.selo}">${img(logo, false, false, "")}</span>` : `<span class="selo ${tema.selo}" aria-hidden="true">${esc(iniciaisDe(nome))}</span>`;
  const estrelas = `<span class="estrelas" aria-hidden="true">${estrela.repeat(5)}<span style="width:${Math.min(100, notaNum * 20).toFixed(0)}%">${estrela.repeat(5)}</span></span>`;
  const notaCapa = comNota ? `<a class="nota" href="${mapa || "#onde"}"${mapa ? ' target="_blank" rel="noopener"' : ""}><strong>${nota}</strong><span>${estrelas}${quantas} avaliações no Google</span></a>` : "";
  const acoes = `<div class="acoes"><a class="botao" href="#${agenda ? "agenda" : "pedido"}">${rotulos.botao}</a><a class="botao vazado" href="${reserva ? "#reserva" : "#onde"}">${reserva ? "Reservar mesa" : "Como chegar"}</a></div>`;
  const titulo = `<h1>${esc(nome)}</h1>`;
  const texto = `<p class="frase">${esc(frase)}</p>`;

  const capaHtml =
    capa === "mosaico"
      ? `<section class="capa mosaico"><div class="texto"><div>${titulo}${notaCapa}</div><div>${texto}${acoes}</div></div><div class="fotos">${e.daCapa.map((f, k) => `<div>${img(f, true, k < 2)}</div>`).join("")}</div></section>`
      : `<section class="capa ${capa}${capa === "dividida" ? " forte" : ""}"><div class="foto">${img(e.daCapa[0], true, true)}${capa === "dividida" && e.daCapa[1] ? `<div class="menor">${img(e.daCapa[1], false, true)}</div>` : ""}</div><div class="texto${capa === "cheia" ? " forte" : ""}">${titulo}${texto}${acoes}${notaCapa}</div></section>`;

  const preco = (it: Item) => (it.preco ? `<span class="preco">${esc(/^\d/.test(it.preco) ? `R$ ${it.preco}` : it.preco)}</span>` : "");
  const op = (n: string, valor: string, marcado = false, rotulo = valor) => `<label class="op"><input type="radio" name="${n}" value="${esc(valor)}"${marcado ? " checked" : ""}><span>${esc(rotulo)}</span></label>`;
  const aviso = e.exemplo ? `<p class="aviso">${esc(rotulos.nota)}</p>` : "";
  const ficha = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const cartao = (it: Item) =>
    `<li class="item${it.foto ? "" : " semfoto"}" data-n="${esc(it.nome)}">${it.foto ? `<div class="img">${img(it.foto, false, false, Object.hasOwn(FOTOS, it.foto) ? undefined : it.nome)}</div>` : ""}<div class="dados"><strong>${esc(it.nome)}</strong>${it.texto ? `<p>${esc(it.texto)}</p>` : ""}${preco(it)}</div><div class="conta"><button type="button" class="menos" aria-label="Tirar ${esc(it.nome)}">${I.menos}</button><output>0</output><button type="button" class="mais" aria-label="Adicionar ${esc(it.nome)}">${I.mais}</button></div></li>`;

  const pedidoHtml = () => `<section class="secao" id="pedido"><div class="dentro"><h2>${rotulos.secao}</h2>${aviso}${ramo.livre ? `<div class="busca">${I.lupa}<input class="campo" type="search" aria-label="Buscar produto" placeholder="Buscar produto" autocomplete="off"></div>` : ""}</div>
${e.grupos.length > 1 ? `<nav class="abas" aria-label="${rotulos.secao}"><div class="dentro">${e.grupos.map((g, k) => `<a href="#g-${k}-${ficha(g.nome)}" aria-current="${k === 0}">${esc(g.nome)}</a>`).join("")}</div></nav>` : ""}
<div class="dentro">${e.grupos.map((g, k) => `<section class="grupo" id="g-${k}-${ficha(g.nome)}" data-g="${esc(g.nome)}"><h3 class="t">${esc(g.nome)}</h3><ul class="itens">${g.itens.map(cartao).join("")}</ul></section>`).join("")}
<p class="vazio" hidden>Nada com esse nome. Escreva abaixo que o mercado procura.</p>
${ramo.livre ? '<form class="livre"><label class="rotulo" for="livre" style="margin:0">Falta alguma coisa?</label><div><input class="campo" id="livre" maxlength="60" autocomplete="off" placeholder="Ex.: 2 kg de carvão"><button class="botao" type="submit">Incluir</button></div></form>' : ""}</div></section>`;

  const gaveta = () => `<div class="barra"><button type="button" class="botao"><span class="n">${I.sacola}<span class="q" aria-live="polite"></span></span><span>${rotulos.barra}</span></button></div>
<dialog aria-labelledby="dt"><form><div class="dcab"><h2 id="dt">${rotulos.abrir}</h2><button type="button" class="fechar" aria-label="Fechar">${I.fechar}</button></div><ul class="linhas"></ul>
<fieldset><legend>Como prefere?</legend><div class="modos">${modos.map((m, k) => op("modo", m, k === 0)).join("")}</div></fieldset>
${ramoId === "padaria" ? '<fieldset><legend>Para que dia?</legend><div class="dias" data-n="dia"></div></fieldset>' : ""}
<label><span class="rotulo">Seu nome</span><input class="campo" name="quem" autocomplete="given-name" maxlength="60"></label>
<label><span class="rotulo">Observação</span><textarea class="campo" name="obs" maxlength="300" placeholder="Endereço, ponto da carne, troco"></textarea></label>
<a class="botao" href="${zap || tel}" target="_blank" rel="noopener">${I.zap}Enviar ${rotuloZap}</a></form></dialog>`.replace("Endereço, ponto da carne, troco", ramoId === "padaria" ? "Tema da festa, recheio, tamanho" : ramoId === "mercado" ? "Marca, peso, endereço" : nao(v.entrega) ? "Ponto da carne, troco" : "Endereço, ponto da carne, troco");

  const HORAS = ["09:00", "10:00", "11:00", "13:30", "14:30", "15:30", "16:30", "17:30", "18:30"];
  const agendaHtml = () => `<section class="secao" id="agenda"><div class="dentro"><h2>${rotulos.secao}</h2>${aviso}<form class="agenda"><fieldset><legend>Escolha os serviços</legend><div class="servicos">${e.grupos
    .flatMap((g) => g.itens)
    .map((it, k) => `<label class="servico${it.foto ? "" : " sf"}"><input type="checkbox" name="servico" value="${esc(it.nome)}"${k === 0 ? " checked" : ""}>${it.foto ? `<span class="img">${img(it.foto, false, false, "")}</span>` : ""}<span class="t2"><strong>${esc(it.nome)}</strong><small>${esc(it.texto)}</small>${preco(it)}</span><span class="ok">${I.ok}</span></label>`)
    .join("")}</div></fieldset>
<div class="painel passos">${chegada ? '<p class="aviso">Atendimento por ordem de chegada. Diga o que quer fazer e pergunte como está a fila antes de sair de casa.</p>' : `<fieldset><legend>Dia</legend><div class="dias" data-n="dia"></div></fieldset><fieldset><legend>Horário</legend><div class="horas">${HORAS.map((h) => op("hora", h, h === "14:30")).join("")}</div></fieldset>`}
<label><span class="rotulo">Seu nome</span><input class="campo" name="quem" autocomplete="given-name" maxlength="60"></label><p class="resumo" aria-live="polite"></p><a class="botao" href="${zap || tel}" target="_blank" rel="noopener">${I.zap}Enviar ${rotuloZap}</a></div></form></div></section>
<div class="barra"><a class="botao" href="${zap || tel}" target="_blank" rel="noopener"><span class="n"></span><span>${rotulos.barra}</span></a></div>`;

  const reservaHtml = () => `<section class="secao reserva" id="reserva"><div class="dentro"><div class="img">${img(e.ambiente[0], true)}</div><div><h2>Reserve sua mesa</h2><p class="aviso">Escolha o dia e quantas pessoas vêm. O pedido abre pronto ${zap ? "no WhatsApp" : "para ligar"}, e a casa confirma com você.</p><form class="passos" style="margin-top:32px"><fieldset><legend>Dia</legend><div class="dias" data-n="rdia"></div></fieldset><fieldset><legend>Refeição</legend><div class="horas">${op("rhora", "Almoço")}${op("rhora", "Jantar", true)}</div></fieldset><fieldset><legend>Pessoas</legend><div class="horas">${[1, 2, 3, 4, 5, 6].map((n) => op("gente", n === 1 ? "1 pessoa" : `${n} pessoas`, n === 2, String(n))).join("")}${op("gente", "7 pessoas ou mais", false, "7+")}</div></fieldset><div><a class="botao" href="${zap || tel}" target="_blank" rel="noopener">${I.zap}Pedir a reserva</a></div></form></div></div></section>`;

  const vistas = CIDADES[cidade.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()];
  const vista = vistas?.[Number(quantas.replace(/\D/g, "")) % vistas.length];
  const linhas = [
    v.endereco && `<div><dt>Endereço</dt><dd>${esc(endereco)}</dd></div>`,
    v.horario && `<div><dt>Horário</dt><dd>${esc(v.horario)}</dd></div>`,
    v.telefone && `<div><dt>${zap ? "WhatsApp" : "Telefone"}</dt><dd><a href="${zap || tel}" target="_blank" rel="noopener">${esc(v.telefone)}</a></dd></div>`,
  ].filter(Boolean).join("");

  const css = `${letra(tema.titulo)}${letra(tema.corpo)}
:root{--fundo:${c.fundo};--superficie:${c.superficie};--texto:${c.texto};--suave:${c.suave};--forte:${c.forte};--no-forte:${c.noForte};--acao:${c.acao};--na-acao:${c.naAcao};--realce:${c.realce};--no-realce:${contraste(c.realce, "#ffffff") >= 4.5 ? "#ffffff" : "#14181b"};--titulo:"${FONTES[tema.titulo][0]}",Georgia,serif;--corpo:"${FONTES[tema.corpo][0]}",system-ui,sans-serif;--peso:${tema.peso};--t:${tema.tamanho > 1.2 ? 1.16 : tema.tamanho};--eh:${tema.entrelinha};--h1m:${h1m};--h1:${h1};--r:${tema.raio}px;--rb:${tema.raio ? Math.max(8, tema.raio) : 0}px}${CSS}`;

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(nome)}${cidade ? ` em ${esc(cidade)}` : ""}</title>
<meta name="description" content="${esc(frase)}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="${c.fundo}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(nome)}">
<meta property="og:description" content="${esc(frase)}">
<meta property="og:image" content="${Object.hasOwn(FOTOS, og) ? `${PASTA}/${og}-og.jpg` : esc(og)}">
<meta property="og:locale" content="pt_BR">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="${tema.selo === "quadrado" ? 8 : 32}" fill="${c.forte}"/><text x="32" y="43" font-family="Georgia,serif" font-size="30" font-weight="700" text-anchor="middle" fill="${c.noForte}">${esc(iniciaisDe(nome))}</text></svg>`)}">
<link rel="preload" as="font" type="font/woff2" href="${PASTA}/fontes/${tema.titulo}.woff2" crossorigin>
<style>${css}</style>
</head>
<body data-zap="${zap}" data-tel="${tel}" data-msg="${esc(mensagem)}">
<header class="topo"><div class="dentro"><a class="marca" href="#">${selo}<b>${esc(marcaCurta(nome))}</b></a><nav aria-label="Página"><a href="#${agenda ? "agenda" : "pedido"}">${agenda ? "Serviços" : ramoId === "restaurante" || ramoId === "churrasco" || ramoId === "lanches" ? "Cardápio" : "Produtos"}</a><a href="#ambiente">${agenda ? "Trabalhos" : "O lugar"}</a><a href="#onde">Onde fica</a></nav><a class="botao" href="#${agenda ? "agenda" : reserva ? "reserva" : "pedido"}">${chegada ? "Serviços" : agenda ? "Marcar" : reserva ? "Reservar" : ramoId === "padaria" ? "Encomendar" : ramoId === "mercado" ? "Montar lista" : "Pedir"}</a></div></header>
<main>
${capaHtml}
${agenda ? agendaHtml() : pedidoHtml()}
<section class="secao ambiente" id="ambiente" style="padding-top:0"><div class="dentro"><div class="cab"><h2>${esc(esp.ambiente.titulo)}</h2><p class="aviso">${esc(v.sobre || esp.ambiente.texto)}</p></div><div class="galeria">${e.ambiente.map((f, k) => `<div>${img(f, k === 0 || k === 1)}</div>`).join("")}</div></div></section>
${reserva ? reservaHtml() : ""}
${comNota ? `<section class="avaliacao forte"><div class="dentro"><div class="numero">${nota}</div><div>${estrelas}<p style="margin-top:14px">É a nota de ${esc(nome)} no Google, com ${quantas} avaliações de clientes.</p></div>${mapa ? `<a class="botao" href="${mapa}" target="_blank" rel="noopener">Ler as avaliações</a>` : ""}</div></section>` : ""}
<section class="onde${vista ? "" : " semvista"}" id="onde">${vista ? `<div class="vista">${img(vista, true)}</div>` : ""}<div class="cartao forte"><h2>${e.bairro ? esc(`${e.bairro}, ${cidade}`) : "Onde fica"}</h2><dl>${linhas}</dl>${mapa ? `<div class="acoes"><a class="botao" href="${mapa}" target="_blank" rel="noopener">Traçar a rota</a></div>` : ""}</div>${v.endereco ? `<iframe title="Mapa: ${esc(nome)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=${encodeURIComponent(`${v.nome}, ${v.endereco}`)}&amp;output=embed"></iframe>` : ""}</section>
</main>
<footer><div class="dentro"><p>Prévia de site feita para ${esc(nome)}. ${e.fotosProprias ? "Os textos são ilustrativos." : "Fotos e textos são ilustrativos: os do negócio entram na versão final."}</p></div></footer>
${agenda ? "" : gaveta()}
<script>${JS}</script>
</body>
</html>`;
}
