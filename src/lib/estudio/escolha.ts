/** As escolhas do Estúdio para um negócio: nome limpo, bairro, especialidade, estilo e fotos. Puro, para os testes. */
import { FOTOS } from "./acervo.ts";
import { RAMOS_ESTUDIO, type Especialidade, type Grupo, type Ramo } from "./ramos.ts";
import { TEMAS, type TemaId } from "./temas.ts";

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Número fixo por texto: a mesma prévia sai sempre igual, e vizinhos do mesmo ramo saem diferentes. */
export function semente(s: string): number {
  let x = 2166136261;
  for (const c of s) x = Math.imul(x ^ c.codePointAt(0)!, 16777619) >>> 0;
  return (x ^ (x >>> 15)) >>> 0;
}

/** "Barbearia Bender - Meia Praia - 2ª Avenida" → "Barbearia Bender"; "Santa Cuca Itapema" → "Santa Cuca". */
export function nomeCurto(nome: string, cidade = "", bairro = ""): string {
  const inteiro = nome.replace(/\s+/g, " ").trim();
  let n = inteiro.split(/\s+[-–|•·l]\s+|\s*\|\s*|\.\s+|\s*\(/)[0].trim();
  for (const lugar of [cidade.split(",")[0].trim(), bairro]) {
    if (lugar.length < 3) continue;
    const semLugar = n.replace(new RegExp(`(?:\\s*,)?(?:\\s+(?:em|de))?\\s+${literal(lugar)}(?:\\s+[A-Z]{2})?\\s*$`, "i"), "").trim();
    // "Mercado Itapema" sem a cidade viraria só "Mercado".
    if (semLugar.split(" ").length > 1) n = semLugar;
  }
  // Tudo em maiúsculas vira nome próprio; siglas curtas ficam.
  if (n.length > 6 && n === n.toUpperCase()) n = n.toLowerCase().replace(/(^|\s)(\p{L})(\p{L}*)/gu, (_, e, a, b) => (/^(de|da|do|das|dos|e)$/.test(a + b) && e ? e + a + b : e + a.toUpperCase() + b));
  return n || inteiro;
}

/** O bairro no endereço do Google: "R. 246, 1010 - Meia Praia, Itapema - SC" → "Meia Praia". */
export function bairroDe(endereco: string, cidade: string): string {
  const c = cidade.split(",")[0].trim();
  if (!c) return "";
  const antes = new RegExp(`^(.*),\\s*${literal(c)}\\s*(?:-|,|$)`, "i").exec(endereco)?.[1];
  const b = antes?.includes(" - ") ? antes.slice(antes.lastIndexOf(" - ") + 3).trim() : "";
  return b.length > 2 && b.length < 32 && !/\d/.test(b) ? b : "";
}

export function especialidadeDe(ramo: Ramo, nome: string, categoria = ""): Especialidade {
  // O nome diz mais: no Google, uma cantina aparece só como "Restaurante".
  for (const texto of [semAcento(nome), semAcento(categoria)]) {
    const e = texto && ramo.especialidades.find((x) => x.quando?.test(texto));
    if (e) return e;
  }
  return ramo.especialidades.at(-1)!;
}

/** "## Pizzas" abre um grupo; cada linha é "Item | descrição | preço | foto". */
export function lerCardapio(texto: string | undefined): Grupo[] {
  const grupos: Grupo[] = [];
  for (const linha of (texto ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const titulo = /^#+\s*(.+)$/.exec(linha)?.[1];
    if (titulo) {
      grupos.push({ nome: titulo, itens: [] });
      continue;
    }
    const [nome, desc = "", preco = "", foto = ""] = linha.split("|").map((x) => x.trim());
    if (!nome) continue;
    if (!grupos.length) grupos.push({ nome: "Cardápio", itens: [] });
    grupos.at(-1)!.itens.push({ nome, texto: desc, preco: preco || undefined, foto: fotoValida(foto) || undefined });
  }
  return grupos.filter((g) => g.itens.length);
}

/** Uma foto é o nome de uma do acervo ou um endereço https. */
export const fotoValida = (f: string | undefined): string => {
  const s = f?.trim() ?? "";
  return Object.hasOwn(FOTOS, s) || /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
};
export const listaDeFotos = (t: string | undefined) => (t ?? "").split(/[\s,]+/).map(fotoValida).filter(Boolean);

export const CAPAS = ["cheia", "dividida", "mosaico"] as const;
export type Capa = (typeof CAPAS)[number];

export function escolher(ramoId: string, v: Record<string, string>) {
  const ramo = RAMOS_ESTUDIO[ramoId];
  if (!ramo) throw new Error(`Ramo desconhecido no Estúdio: ${ramoId}`);
  const bairro = bairroDe(v.endereco ?? "", v.cidade ?? "");
  const esp = ramo.especialidades.find((e) => e.id === v.especialidade) ?? especialidadeDe(ramo, v.nome ?? "", v.categoria);
  const s = semente(`${v.nome}|${v.telefone}`);
  const temas = esp.temas ?? ramo.temas;
  const temaId = (Object.hasOwn(TEMAS, v.estilo ?? "") ? v.estilo : temas[s % temas.length]) as TemaId;
  const capa = CAPAS.find((c) => c === v.capa) ?? CAPAS[(s >>> 5) % CAPAS.length];
  const proprias = listaDeFotos(v.fotos);
  const foto = fotoValida(v.foto);
  const capas = girar(esp.capas, s >>> 9);
  const doNegocio = [...new Set([foto, ...proprias].filter(Boolean))];
  const usar = (lista: string[], quantas: number) => [...new Set(lista)].slice(0, quantas);
  const daCapa = usar([...doNegocio, capas[0], ...girar(esp.apoio, s >>> 12), ...capas], 4);
  // As fotos do negócio vêm primeiro no ambiente; o que já está na capa só se repete se faltar.
  const ambiente = usar([...doNegocio.slice(4), ...esp.ambiente.fotos.filter((f) => !daCapa.includes(f)), ...esp.apoio.filter((f) => !daCapa.includes(f)), ...esp.ambiente.fotos], 4);
  const proprio = lerCardapio(v.cardapio);
  // Só as capas do acervo têm a imagem do link (-og.jpg).
  const og = doNegocio.find((f) => f.startsWith("https:")) ?? capas[0];
  return { ramo, esp, og, bairro, temaId, capa, daCapa, ambiente, grupos: proprio.length ? proprio : esp.grupos, exemplo: !proprio.length, fotosProprias: doNegocio.length > 0 };
}
const girar = <T,>(l: T[], n: number) => l.map((_, i) => l[(i + n) % l.length]);

/** O ramo do Estúdio para um negócio, pela categoria e pelo nome. Null = o Estúdio ainda não atende. */
export function ramoEstudioDe(categoria: string | null | undefined, nome = ""): string | null {
  const [c, n] = [semAcento(categoria ?? ""), semAcento(nome)];
  const REGRAS: [string, RegExp][] = [
    ["churrasco", /churrasc|\bbbq\b|barbecue|smoke|steak|parrilla|grill|embrazza|na brasa/],
    ["lanches", /pizz|burg|lanch|hot ?dog|pastel|sandu|acai|sorvet|fast food/],
    ["padaria", /padaria|panific|confeit|cafeteria|\bcafe\b|bakery|\bbolos?\b|doceria|doces|\bcake|\bcuca\b/],
    ["barbearia", /barbear|barber/],
    ["mercado", /mercad|mercearia|hortifrut|quitanda|acougue|emporio|conveniencia/],
    ["salao", /salao|cabele|\bhair\b|beleza|beauty|manicure|unhas|estetica|sobrancelh|\bnails?\b/],
    ["restaurante", /restaur|petiscaria|cantina|bistro|gourmet|sushi|frutos do mar|peixaria|marmit|\bbar\b/],
  ];
  // "Restaurante" é a categoria genérica do Google: aí o nome decide primeiro. Nos outros casos, a categoria.
  for (const t of /^(restaurante|bar|)$/.test(c.trim()) ? [n, c] : [c, n]) {
    if (/restaur/.test(t) && !REGRAS[0][1].test(t) && !REGRAS[1][1].test(t)) return "restaurante";
    const r = REGRAS.find(([, re]) => re.test(t));
    if (r) return r[0];
  }
  return null;
}
