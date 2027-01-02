import "server-only";

import { integracao } from "@/lib/config";

/** Lugar normalizado retornado por qualquer provedor do Rastro. */
export type Lugar = {
  placeId: string | null;
  nome: string;
  endereco: string | null;
  nota: number | null;
  totalAvaliacoes: number | null;
  site: string | null;
  telefone: string | null;
  linkMaps: string | null;
  categoria: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Fontes que acharam este lugar (rastro, google_places, serper, osm). */
  fontes?: string[];
};

export type ProvedorRastroId = "rastro" | "google_places" | "serper" | "osm";

export class RastroErro extends Error {
  constructor(
    readonly motivo: string,
    mensagem: string,
    readonly status = 502,
  ) {
    super(mensagem);
  }
}

const EXPLICA: Record<string, string> = {
  captcha: "O Google pediu verificação humana. Abra a janela do Chromium do Rastro e resolva o captcha.",
  acao_manual: "O Google Maps pediu uma ação manual na janela do Rastro.",
  limite_por_hora: "Limite de buscas por hora do Rastro atingido. Espere um pouco.",
  timeout: "A busca demorou demais. Tente de novo.",
  nao_autorizado: "Token do Rastro errado. Confira em Conexões → Rastro.",
};

function extrairCoordenadas(linkMaps: string | null | undefined): { latitude: number | null; longitude: number | null } {
  if (!linkMaps) return { latitude: null, longitude: null };
  const m = linkMaps.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || linkMaps.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (!m) return { latitude: null, longitude: null };
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  return Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : { latitude: null, longitude: null };
}

function comCoordenadas(lugares: Lugar[]): Lugar[] {
  return lugares.map((l) => {
    if (typeof l.latitude === "number" && typeof l.longitude === "number") return l;
    return { ...l, ...extrairCoordenadas(l.linkMaps) };
  });
}

// ------------------------------------------------------------ Provedor 1: Rastro (Chromium local/VPS)

async function chamarChromium(caminho: string, corpo: unknown, valores: Record<string, unknown>): Promise<{ lugares: Lugar[]; parcial: boolean }> {
  const base = String(valores.url || process.env.RASTRO_URL || "").replace(/\/+$/, "");
  const token = String(valores.token || process.env.RASTRO_TOKEN || "");
  if (!base) throw new RastroErro("sem_configuracao", "O Rastro não está configurado. Ligue em Conexões → Rastro.", 503);
  let r: Response;
  try {
    r = await fetch(`${base}${caminho}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-rastro-token": token },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(210_000),
      cache: "no-store",
    });
  } catch {
    throw new RastroErro("fora_do_ar", `O Rastro não respondeu em ${base}. Ele está rodando? (npm run tudo, ou npm start em servicos/rastro)`, 503);
  }
  const dados = (await r.json().catch(() => ({}))) as { lugares?: Lugar[]; parcial?: boolean; motivo?: string; detalhe?: string };
  if (!r.ok) {
    const motivo = dados.motivo ?? `http_${r.status}`;
    throw new RastroErro(motivo, EXPLICA[motivo] ?? dados.detalhe ?? `O Rastro respondeu ${r.status}.`, r.status === 429 ? 429 : 502);
  }
  return { lugares: comCoordenadas(dados.lugares ?? []), parcial: !!dados.parcial };
}

// ------------------------------------------------------------ Provedor 2: Google Places API (New)

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  googleMapsUri?: string;
  primaryTypeDisplayName?: { text?: string };
  location?: { latitude?: number; longitude?: number };
};

async function buscarGooglePlaces(consulta: string, limite: number, apiKey: string, excluir: string[] = [], perto?: Perto): Promise<Lugar[]> {
  if (!apiKey) throw new RastroErro("sem_configuracao", "Falta a API key do Google Places em Conexões → Rastro.", 503);
  const excl = new Set(excluir);
  const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey,
      "x-goog-fieldmask":
        "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.websiteUri,places.nationalPhoneNumber,places.internationalPhoneNumber,places.googleMapsUri,places.primaryTypeDisplayName,places.location",
    },
    body: JSON.stringify({
      textQuery: consulta,
      languageCode: "pt-BR",
      regionCode: "BR",
      pageSize: Math.min(20, Math.max(1, limite + excl.size)),
      ...(perto ? { locationBias: { circle: { center: { latitude: perto.lat, longitude: perto.lng }, radius: Math.min(50_000, perto.raioKm * 1000) } } } : {}),
    }),
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  });
  const dados = (await r.json().catch(() => ({}))) as { places?: GooglePlace[]; error?: { message?: string } };
  if (!r.ok) {
    throw new RastroErro("google_places_erro", dados.error?.message ?? `Google Places respondeu ${r.status}.`, r.status === 429 ? 429 : 502);
  }
  const lugares: Lugar[] = (dados.places ?? [])
    .filter((p) => p.displayName?.text)
    .map((p) => ({
      placeId: p.id ?? null,
      nome: p.displayName!.text!,
      endereco: p.formattedAddress ?? null,
      nota: typeof p.rating === "number" ? p.rating : null,
      totalAvaliacoes: typeof p.userRatingCount === "number" ? p.userRatingCount : null,
      site: p.websiteUri ?? null,
      telefone: p.nationalPhoneNumber ?? p.internationalPhoneNumber ?? null,
      linkMaps: p.googleMapsUri ?? null,
      categoria: p.primaryTypeDisplayName?.text ?? null,
      latitude: typeof p.location?.latitude === "number" ? p.location.latitude : null,
      longitude: typeof p.location?.longitude === "number" ? p.location.longitude : null,
    }))
    .filter((l) => !(l.placeId && excl.has(l.placeId)));
  return comCoordenadas(lugares).slice(0, limite);
}

// ------------------------------------------------------------ Provedor 3: Serper (Google Maps API)

type SerperPlace = {
  placeId?: string;
  cid?: string;
  title?: string;
  address?: string;
  rating?: number;
  ratingCount?: number;
  website?: string;
  phoneNumber?: string;
  category?: string;
  latitude?: number;
  longitude?: number;
};

async function buscarSerper(consulta: string, limite: number, apiKey: string, excluir: string[] = [], perto?: Perto): Promise<Lugar[]> {
  if (!apiKey) throw new RastroErro("sem_configuracao", "Falta a API key do Serper em Conexões → Rastro.", 503);
  const excl = new Set(excluir);
  const r = await fetch("https://google.serper.dev/maps", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ q: consulta, gl: "br", hl: "pt-br", num: Math.min(20, Math.max(10, limite + excl.size)), ...(perto ? { ll: `@${perto.lat},${perto.lng},${zoomDoRaio(perto.raioKm)}z` } : {}) }),
    signal: AbortSignal.timeout(25_000),
    cache: "no-store",
  });
  const dados = (await r.json().catch(() => ({}))) as { places?: SerperPlace[]; message?: string };
  if (!r.ok) {
    throw new RastroErro("serper_erro", dados.message ?? `Serper respondeu ${r.status}.`, r.status === 429 ? 429 : 502);
  }
  const lugares: Lugar[] = (dados.places ?? [])
    .filter((p) => p.title)
    .map((p) => {
      const pid = p.placeId ?? p.cid ?? null;
      const linkMaps = p.cid
        ? `https://www.google.com/maps?cid=${encodeURIComponent(p.cid)}`
        : typeof p.latitude === "number" && typeof p.longitude === "number"
          ? `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`
          : null;
      return {
        placeId: pid,
        nome: p.title!,
        endereco: p.address ?? null,
        nota: typeof p.rating === "number" ? p.rating : null,
        totalAvaliacoes: typeof p.ratingCount === "number" ? p.ratingCount : null,
        site: p.website ?? null,
        telefone: p.phoneNumber ?? null,
        linkMaps,
        categoria: p.category ?? null,
        latitude: typeof p.latitude === "number" ? p.latitude : null,
        longitude: typeof p.longitude === "number" ? p.longitude : null,
      };
    })
    .filter((l) => !(l.placeId && excl.has(l.placeId)));
  return comCoordenadas(lugares).slice(0, limite);
}

// ------------------------------------------------------------ Provedor 4: OpenStreetMap (Nominatim + Overpass grátis)

const OSM_TAGS: Array<{ termo: RegExp; filtros: string[] }> = [
  { termo: /barbear|barber/i, filtros: [`["shop"="hairdresser"]`, `["shop"="barber"]`] },
  { termo: /dentist|odonto/i, filtros: [`["amenity"="dentist"]`, `["healthcare"="dentist"]`] },
  { termo: /est[eé]tica|sal[aã]o|beleza|manicur/i, filtros: [`["shop"="beauty"]`, `["shop"="hairdresser"]`] },
  { termo: /pet|veterin/i, filtros: [`["shop"="pet"]`, `["amenity"="veterinary"]`] },
  { termo: /advog|jur[ií]dic/i, filtros: [`["office"="lawyer"]`] },
  { termo: /nutri|cl[ií]nica|m[eé]dic|fisiot|psicol/i, filtros: [`["amenity"="clinic"]`, `["amenity"="doctors"]`, `["healthcare"]`] },
  { termo: /academia|fitness|crossfit|pilates/i, filtros: [`["leisure"="fitness_centre"]`] },
  { termo: /restaurante|pizz|hamburg|lanche|padaria|caf[eé]/i, filtros: [`["amenity"="restaurant"]`, `["amenity"="fast_food"]`, `["amenity"="cafe"]`, `["shop"="bakery"]`] },
  { termo: /oficina|mec[aâ]nic|auto/i, filtros: [`["shop"="car_repair"]`] },
  { termo: /imobili/i, filtros: [`["office"="estate_agent"]`] },
  { termo: /contab/i, filtros: [`["office"="accountant"]`] },
  { termo: /farm[aá]cia|drogaria/i, filtros: [`["amenity"="pharmacy"]`] },
  { termo: /hotel|pousada/i, filtros: [`["tourism"="hotel"]`, `["tourism"="guest_house"]`] },
];

function escaparRegexOverpass(s: string): string {
  return s.replace(/[\\".*+?^${}()|[\]]/g, "\\$&");
}

type OverpassEl = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

async function buscarOsm(termo: string, cidade: string, limite: number, excluir: string[] = [], servidorCustom?: string, perto?: Perto): Promise<Lugar[]> {
  const excl = new Set(excluir);
  // Em volta de um ponto: o quadrado do raio, sem precisar achar a cidade.
  const boxPerto = perto
    ? (() => {
        const dLat = perto.raioKm / 111.32;
        const dLng = perto.raioKm / (111.32 * Math.cos((perto.lat * Math.PI) / 180));
        return [perto.lat - dLat, perto.lat + dLat, perto.lng - dLng, perto.lng + dLng];
      })()
    : null;
  const nom = boxPerto ? null : await fetch(
    `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=br&limit=1&q=${encodeURIComponent(cidade)}`,
    {
      headers: { "user-agent": "Garimpo/0.2 (https://github.com/matheusmongarde/garimpo)", "accept-language": "pt-BR" },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    },
  );
  const cidades = nom ? ((await nom.json().catch(() => [])) as Array<{ boundingbox?: [string, string, string, string] }>) : [];
  const bbox = boxPerto ?? cidades[0]?.boundingbox?.map(Number);
  if (!bbox) throw new RastroErro("cidade_nao_encontrada", `Não achei "${cidade}" no OpenStreetMap. Tente "Cidade, UF".`, 400);

  const [south, north, west, east] = bbox;
  const box = `${south},${west},${north},${east}`;
  const mapa = OSM_TAGS.find((t) => t.termo.test(termo));
  const rx = escaparRegexOverpass(termo);
  const clausulas = mapa
    ? [
        ...mapa.filtros.map((f) => `nwr${f}["name"](${box});`),
        `nwr["name"~"${rx}",i](${box});`,
      ]
    : [`nwr["name"~"${rx}",i](${box});`];

  const query = `[out:json][timeout:25];(${clausulas.join("")});out center ${Math.min(80, Math.max(25, (limite + excl.size) * 2))};`;
  const endpoint = (servidorCustom || "https://overpass-api.de/api/interpreter").trim();

  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded; charset=UTF-8", "user-agent": "Garimpo/0.2" },
    body: `data=${encodeURIComponent(query)}`,
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  if (!r.ok) throw new RastroErro("osm_erro", `OpenStreetMap Overpass respondeu ${r.status}. Tente de novo em alguns segundos.`, r.status === 429 ? 429 : 502);
  const dados = (await r.json().catch(() => ({}))) as { elements?: OverpassEl[] };

  const vistos = new Set<string>();
  const lugares: Lugar[] = [];
  for (const el of dados.elements ?? []) {
    const t = el.tags ?? {};
    const nome = t.name?.trim();
    if (!nome) continue;
    const lat = el.lat ?? el.center?.lat ?? null;
    const lng = el.lon ?? el.center?.lon ?? null;
    const pid = `osm:${el.type}/${el.id}`;
    if (excl.has(pid) || vistos.has(nome.toLowerCase())) continue;
    vistos.add(nome.toLowerCase());

    const rua = [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(", ");
    const bairro = t["addr:suburb"] || t["addr:neighbourhood"];
    const cid = t["addr:city"] || cidade;
    const endereco = [rua, bairro, cid].filter(Boolean).join(" - ") || null;
    const telefone = t["contact:whatsapp"] || t["contact:phone"] || t.phone || null;
    const site = t["contact:website"] || t.website || t["contact:instagram"] || null;
    const categoria = t.shop || t.amenity || t.office || t.healthcare || t.leisure || termo;

    lugares.push({
      placeId: pid,
      nome,
      endereco,
      nota: null,
      totalAvaliacoes: null,
      site,
      telefone,
      linkMaps: lat !== null && lng !== null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null,
      categoria,
      latitude: lat,
      longitude: lng,
    });
    if (lugares.length >= limite) break;
  }
  return lugares;
}

// ------------------------------------------------------------ Todas as fontes juntas

export const FONTES_RASTRO: ProvedorRastroId[] = ["rastro", "google_places", "serper", "osm"];
export const NOME_FONTE: Record<string, string> = { rastro: "Rastro", google_places: "Google Places", serper: "Serper", osm: "OpenStreetMap" };

/** O que cada busca devolve: os lugares já juntados entre as fontes, e o que deu certo ou errado em cada uma. */
export type ResultadoRastro = {
  lugares: Lugar[];
  /** Fontes que responderam. */
  fontes: ProvedorRastroId[];
  /** Fonte que falhou e a mensagem (as outras seguem valendo). */
  erros: Partial<Record<ProvedorRastroId, string>>;
  /** O Rastro (Chromium) estourou o tempo e devolveu só uma parte. */
  parcial: boolean;
};

/** Fontes ligadas em Conexões → Rastro (o Rastro do .env conta). */
export async function fontesLigadas(): Promise<{ id: ProvedorRastroId; valores: Record<string, unknown> }[]> {
  const ligadas = await Promise.all(FONTES_RASTRO.map(async (id) => ({ id, valores: (await integracao("rastro", id)) as Record<string, unknown> | null })));
  const r: { id: ProvedorRastroId; valores: Record<string, unknown> }[] = [];
  for (const x of ligadas) if (x.valores) r.push({ id: x.id, valores: x.valores });
  if (!r.length && process.env.RASTRO_URL) r.push({ id: "rastro", valores: { url: process.env.RASTRO_URL, token: process.env.RASTRO_TOKEN } });
  return r;
}

async function rodarFonte(id: ProvedorRastroId, valores: Record<string, unknown>, q: { modo: "tipo" | "nome"; termo: string; cidade: string; limite: number; excluir: string[]; semSite: boolean; perto?: Perto }) {
  const chave = String(valores.apiKey ?? "");
  // Em volta de um ponto, o termo vai sozinho: quem localiza é a coordenada.
  const consulta = q.perto ? q.termo : q.modo === "nome" ? `${q.termo} ${q.cidade}` : `${q.termo} em ${q.cidade}`;
  if (id === "google_places") return { lugares: await buscarGooglePlaces(consulta, q.limite, chave, q.excluir, q.perto), parcial: false };
  if (id === "serper") return { lugares: await buscarSerper(consulta, q.limite, chave, q.excluir, q.perto), parcial: false };
  if (id === "osm") return { lugares: await buscarOsm(q.termo, q.cidade, q.limite, q.excluir, String(valores.servidor ?? ""), q.perto), parcial: false };
  return q.modo === "nome"
    ? chamarChromium("/buscar", { nome: q.termo, cidade: q.cidade }, valores)
    : chamarChromium("/vizinhos", { tipo: q.termo, cidade: q.cidade.length >= 2 ? q.cidade.slice(0, 150) : "perto do ponto", limite: q.limite, excluir: q.excluir.slice(0, 20), semSite: q.semSite, ...(q.perto ? { perto: q.perto } : {}) }, valores);
}

async function buscarEmTodas(q: { modo: "tipo" | "nome"; termo: string; cidade: string; limite: number; excluir: string[]; semSite: boolean; fontes?: ProvedorRastroId[]; perto?: Perto }): Promise<ResultadoRastro> {
  let ligadas = await fontesLigadas();
  if (q.fontes?.length) ligadas = ligadas.filter((f) => q.fontes!.includes(f.id));
  if (!ligadas.length) throw new RastroErro("sem_configuracao", "Nenhuma fonte do Rastro ligada. Ligue o Rastro, o Google Places ou o OpenStreetMap em Conexões → Rastro.", 503);
  const respostas = await Promise.allSettled(ligadas.map((f) => rodarFonte(f.id, f.valores, q)));
  const fontes: ProvedorRastroId[] = [];
  const erros: ResultadoRastro["erros"] = {};
  const listas: Lugar[][] = [];
  let parcial = false;
  respostas.forEach((r, i) => {
    const id = ligadas[i].id;
    if (r.status === "fulfilled") {
      fontes.push(id);
      parcial ||= r.value.parcial;
      listas.push(r.value.lugares.map((l) => ({ ...l, fontes: [id] })));
    } else {
      erros[id] = r.reason instanceof Error ? r.reason.message : String(r.reason);
    }
  });
  // Todas falharam: a primeira explica (captcha, token errado…) com o status certo.
  if (!fontes.length) {
    const primeira = respostas.find((r): r is PromiseRejectedResult => r.status === "rejected")?.reason;
    if (primeira instanceof RastroErro) throw primeira;
    throw new RastroErro("todas_falharam", Object.entries(erros).map(([f, m]) => `${NOME_FONTE[f]}: ${m}`).join(" · "), 502);
  }
  let lugares = juntarLugares(listas);
  // Em volta de um ponto: fica só quem cai dentro do raio (as fontes às vezes trazem gente de fora).
  if (q.perto) {
    const { lat, lng, raioKm } = q.perto;
    lugares = lugares.filter((l) => l.latitude != null && l.longitude != null && distanciaKm(lat, lng, l.latitude, l.longitude) <= raioKm * 1.05);
  }
  return { lugares, fontes, erros, parcial };
}

// ---- Juntar o mesmo lugar vindo de fontes diferentes

function semAcento(s: string) {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
export function nomeNormalizado(s: string) {
  return semAcento(s).replace(/[^a-z0-9]+/g, " ").trim();
}
export function digitosTelefone(t: string | null | undefined) {
  const d = (t ?? "").replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "").replace(/^0(?=\d{10,11}$)/, "");
  return d.length >= 10 ? d : null;
}
function distanciaM(a: Lugar, b: Lugar) {
  if (a.latitude == null || a.longitude == null || b.latitude == null || b.longitude == null) return null;
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

export function mesmoLugar(a: Lugar, b: Lugar) {
  if (a.placeId && a.placeId === b.placeId) return true;
  const ta = digitosTelefone(a.telefone);
  if (ta && ta === digitosTelefone(b.telefone)) return true;
  const na = nomeNormalizado(a.nome);
  const nb = nomeNormalizado(b.nome);
  const d = distanciaM(a, b);
  if (na === nb) return d === null || d < 400;
  // "Barbearia do Zé" e "Barbearia do Zé - Centro": um nome contém o outro e estão colados no mapa.
  const contem = na.length >= 6 && nb.length >= 6 && (na.includes(nb) || nb.includes(na));
  return contem && d !== null && d < 150;
}

/** Um id do Google (Places/Serper/Rastro) vale mais que o do OSM. */
const idForte = (id: string | null) => !!id && !id.startsWith("osm:");

export function fundirLugar(a: Lugar, b: Lugar): Lugar {
  return {
    placeId: idForte(a.placeId) ? a.placeId : idForte(b.placeId) ? b.placeId : a.placeId ?? b.placeId,
    // O nome da fonte que chegou primeiro (Rastro/Google) vale; o OSM costuma ter variações.
    nome: idForte(a.placeId) || !idForte(b.placeId) ? a.nome : b.nome,
    endereco: a.endereco ?? b.endereco,
    nota: a.nota ?? b.nota,
    totalAvaliacoes: Math.max(a.totalAvaliacoes ?? 0, b.totalAvaliacoes ?? 0) || (a.totalAvaliacoes ?? b.totalAvaliacoes),
    site: a.site ?? b.site,
    telefone: a.telefone ?? b.telefone,
    linkMaps: a.linkMaps?.includes("/maps/place/") ? a.linkMaps : b.linkMaps?.includes("/maps/place/") ? b.linkMaps : a.linkMaps ?? b.linkMaps,
    categoria: a.categoria ?? b.categoria,
    latitude: a.latitude ?? b.latitude,
    longitude: a.longitude ?? b.longitude,
    fontes: [...new Set([...(a.fontes ?? []), ...(b.fontes ?? [])])],
  };
}

/** Intercala as listas pela posição (o 1º de cada fonte, depois o 2º…) e funde os repetidos. */
export function juntarLugares(listas: Lugar[][]): Lugar[] {
  const saida: Lugar[] = [];
  const maior = Math.max(0, ...listas.map((l) => l.length));
  for (let i = 0; i < maior; i++) {
    for (const lista of listas) {
      const l = lista[i];
      if (!l) continue;
      const j = saida.findIndex((x) => mesmoLugar(x, l));
      if (j >= 0) saida[j] = fundirLugar(saida[j], l);
      else saida.push(l);
    }
  }
  // Achado por mais fontes primeiro: é o dado mais confiável.
  return saida.map((l, i) => ({ l, i })).sort((a, b) => (b.l.fontes?.length ?? 1) - (a.l.fontes?.length ?? 1) || a.i - b.i).map((x) => x.l);
}

/** Busca em volta de um ponto (ex.: 20 km de um negócio clicado no mapa). */
export type Perto = { lat: number; lng: number; raioKm: number };
export type OpcoesBusca = { fontes?: ProvedorRastroId[]; semSite?: boolean; perto?: Perto };

/** Zoom do Maps que cobre o raio (o Maps busca no que está na tela). */
export function zoomDoRaio(raioKm: number) {
  return Math.max(8, Math.min(15, Math.round(14.5 - Math.log2(Math.max(1, raioKm) / 1.5))));
}

function distanciaKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = Math.PI / 180;
  const x = (lng2 - lng1) * r * Math.cos(((lat1 + lat2) / 2) * r);
  const y = (lat2 - lat1) * r;
  return Math.sqrt(x * x + y * y) * 6371;
}

/** Um negócio pelo nome (ex.: "Marcenaria Tavares", "Campinas"), em todas as fontes ligadas. */
export function buscarPorNome(nome: string, cidade: string, opcoes: OpcoesBusca = {}): Promise<ResultadoRastro> {
  return buscarEmTodas({ modo: "nome", termo: nome, cidade, limite: 5, excluir: [], semSite: false, fontes: opcoes.fontes });
}

/** Vários negócios de um tipo numa cidade, em todas as fontes ligadas, pulando os que já estão na esteira. */
export function buscarPorTipo(tipo: string, cidade: string, limite: number, excluir: string[] = [], opcoes: OpcoesBusca = {}): Promise<ResultadoRastro> {
  return buscarEmTodas({ modo: "tipo", termo: tipo, cidade, limite, excluir, semSite: !!opcoes.semSite, fontes: opcoes.fontes, perto: opcoes.perto });
}

export async function testarRastro(url: string, token: string) {
  try {
    const saude = await fetch(`${url.replace(/\/+$/, "")}/saude`, { signal: AbortSignal.timeout(4000) });
    if (!saude.ok) return { ok: false, mensagem: `Respondeu ${saude.status}.` };
    const auth = await fetch(`${url.replace(/\/+$/, "")}/nada`, { method: "POST", headers: { "x-rastro-token": token }, signal: AbortSignal.timeout(4000) });
    if (auth.status === 401) return { ok: false, mensagem: "Está no ar, mas o token não confere." };
    return { ok: true, mensagem: "Rastro no ar e token certo." };
  } catch {
    return { ok: false, mensagem: `Nada respondendo em ${url}.` };
  }
}

export async function testarProvedorRastro(provedor: string, valores: Record<string, unknown>): Promise<{ ok: boolean; mensagem: string }> {
  if (provedor === "google_places") {
    const key = String(valores.apiKey ?? "").trim();
    if (!key) return { ok: false, mensagem: "Informe a API key do Google Places." };
    const lugares = await buscarGooglePlaces("padaria em São Paulo", 1, key);
    return { ok: true, mensagem: `Google Places conectado (${lugares.length} teste encontrado).` };
  }
  if (provedor === "serper") {
    const key = String(valores.apiKey ?? "").trim();
    if (!key) return { ok: false, mensagem: "Informe a API key do Serper." };
    const lugares = await buscarSerper("padaria em São Paulo", 1, key);
    return { ok: true, mensagem: `Serper conectado (${lugares.length} teste encontrado).` };
  }
  if (provedor === "osm") {
    const endpoint = String(valores.servidor ?? "").trim() || "https://overpass-api.de/api/interpreter";
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "data=[out:json][timeout:5];node(1);out;",
      signal: AbortSignal.timeout(8_000),
    });
    return r.ok ? { ok: true, mensagem: "OpenStreetMap (Overpass) acessível e pronto." } : { ok: false, mensagem: `Overpass respondeu ${r.status}.` };
  }
  return testarRastro(String(valores.url ?? ""), String(valores.token ?? ""));
}
