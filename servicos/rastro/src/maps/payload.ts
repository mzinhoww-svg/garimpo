/**
 * Lê os lugares direto do JSON que o próprio Maps baixa (`/search?tbm=map`) ao
 * abrir e rolar a lista: cada lote traz ~20 lugares com nome, telefone, site,
 * nota, avaliações, endereço e coordenadas. Assim o Rastro não precisa abrir a
 * página de cada lugar (era ~7 s por lugar).
 *
 * As posições dos campos vêm do estudo do VEX Maps Extractor (MIT,
 * github.com/pomoudoro/vex-maps-extractor). O formato é interno do Google e
 * pode mudar: tudo aqui é defensivo, e quem chama cai no jeito antigo (abrir o
 * lugar) quando um campo some.
 */
import type { MapsLead } from "./types";

const HEX_ID = /^0x[0-9a-f]+:0x[0-9a-f]+$/i;

type Node = unknown;

/** Aceita `)]}'` + JSON e o formato embrulhado `{"c":0,"d":")]}'[...]"}/*""*\/`. */
export function decodePayload(text: string): Node {
  let t = text.replace(/^﻿/, "").trimStart();
  if (t.startsWith(")]}'")) t = t.slice(4).trimStart();
  if (!t) return null;
  // Lixo depois do JSON (o /*""*/ do fim) quebra o JSON.parse: corta no último ] ou }.
  const fim = Math.max(t.lastIndexOf("]"), t.lastIndexOf("}"));
  let dado: Node;
  try { dado = JSON.parse(t.slice(0, fim + 1)); } catch { return null; }
  if (dado && typeof dado === "object" && !Array.isArray(dado) && typeof (dado as { d?: unknown }).d === "string") return decodePayload((dado as { d: string }).d);
  return dado;
}

function at(node: Node, ...path: number[]): Node {
  let cur = node;
  for (const i of path) {
    if (!Array.isArray(cur) || i >= cur.length) return undefined;
    cur = cur[i];
  }
  return cur;
}
const str = (v: Node) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: Node) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function isSeed(n: Node): n is unknown[] {
  return Array.isArray(n) && n.length > 90 && typeof n[10] === "string" && HEX_ID.test(n[10]) && !!str(n[11]);
}

/** Procura as "sementes" de lugar em qualquer profundidade (o índice da lista muda entre versões do Maps). */
function findSeeds(root: Node, limit = 400): unknown[][] {
  const out: unknown[][] = [];
  const seen = new Set<string>();
  const stack: { n: Node; d: number }[] = [{ n: root, d: 0 }];
  while (stack.length && out.length < limit) {
    const { n, d } = stack.pop()!;
    if (!Array.isArray(n) || d > 12) continue;
    if (isSeed(n)) {
      const id = n[10] as string;
      if (!seen.has(id)) { seen.add(id); out.push(n); }
      continue;
    }
    for (let i = n.length - 1; i >= 0; i--) if (Array.isArray(n[i])) stack.push({ n: n[i], d: d + 1 });
  }
  return out;
}

export type SeedPlace = MapsLead & { hexId: string };

function placeFromSeed(seed: unknown[], base: { segment: string; locality: string; country: string }): SeedPlace | null {
  const hexId = seed[10] as string;
  const companyName = str(seed[11]);
  if (!companyName) return null;
  const categories = (Array.isArray(seed[13]) ? seed[13] : []).filter((c): c is string => typeof c === "string");
  let address = str(seed[39]);
  if (!address) {
    const partes = (Array.isArray(seed[2]) ? seed[2] : []).filter((p): p is string => typeof p === "string" && !!p.trim());
    address = partes.length ? partes.join(", ") : undefined;
  }
  const latitude = num(at(seed, 9, 2));
  const longitude = num(at(seed, 9, 3));
  const rating = num(at(seed, 4, 7));
  const reviews = num(at(seed, 4, 8));
  const phone = str(at(seed, 178, 0, 0));
  const site = str(at(seed, 7, 0));
  const website = site?.startsWith("http") ? site : undefined;
  const chij = [str(seed[78]), str(at(seed, 227, 0, 4))].find((x) => x?.startsWith("ChIJ"));
  const nome = encodeURIComponent(companyName);
  const mapsUrl = chij
    ? `https://www.google.com/maps/search/?api=1&query=${nome}&query_place_id=${chij}`
    : `https://www.google.com/maps/place/${nome}/data=!4m2!3m1!1s${hexId}`;
  const fechado = (Array.isArray(seed[88]) ? JSON.stringify(seed[88]) : "").match(/Fechado permanentemente|Permanently closed/i);
  return {
    hexId,
    companyName,
    segment: base.segment,
    locality: base.locality,
    country: base.country,
    phone,
    website,
    address,
    rating,
    reviewsCount: typeof reviews === "number" ? Math.round(reviews) : undefined,
    externalSource: "google-maps-browser",
    // O mesmo id que o parser tira do link do lugar (!1s0x…:0x…): a esteira continua reconhecendo quem já tem.
    externalId: hexId,
    mapsUrl,
    latitude,
    longitude,
    category: categories[0],
    operational: !fechado,
  };
}

/** Lugares de um lote, na ordem em que o Maps mostra. */
export function placesFromPayload(payload: Node, base: { segment: string; locality: string; country: string }): SeedPlace[] {
  return findSeeds(payload).map((s) => placeFromSeed(s, base)).filter((p): p is SeedPlace => !!p);
}

/** Corpo cru de uma resposta tbm=map → lugares. Nunca lança. */
export function placesFromBody(body: string, base: { segment: string; locality: string; country: string }): SeedPlace[] {
  try { return placesFromPayload(decodePayload(body), base); } catch { return []; }
}
