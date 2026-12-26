"use client";

import {
  Box,
  Check,
  Crosshair,
  ExternalLink,
  Globe,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  CircleDashed,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as maplibregl from "maplibre-gl";

import { IconeNegocio } from "@/components/icone-negocio";
import { temaAtual, useTema } from "@/components/tema";
import { svgImagemDoIcone, tipoDoNegocio } from "@/lib/icones-negocio";
import { criarEstiloMapa, type TemaMapa } from "@/lib/mapa-estilos";
import type { Lugar } from "@/lib/rastro";
import { classificarSite, temSiteProprio } from "@/lib/site";

export type EtapaMapa = "ENCONTRADO" | "PREVIA_PRONTA" | "CONTATADO" | "RESPONDEU" | "FECHADO" | "DESCARTADO";

export type LugarBusca = Lugar & {
  /** Id estável (o da memória de Oportunidades), quando houver. */
  id?: string;
  jaTem: boolean;
  negocioId?: string;
  etapa?: string | null;
  contatadoEm?: string | null;
  etapaEm?: string | null;
};

export type StatusOverride = {
  negocioId?: string;
  etapa: string;
  contatadoEm?: string | null;
  etapaEm?: string | null;
};

export type StatusTerritorial = "virgem" | "esteira" | "abordado" | "respondeu" | "cliente" | "descartado";
/** A partir deste zoom os lugares viram ícones; abaixo, só o calor. */
const ZOOM_ICONES = 14;

type ModoCalor = "inteligente" | "oportunidade" | "abordados" | "off";
type FiltroHud = "todos" | "virgem" | "abordado" | "cliente";

export function idLugar(l: Lugar & { id?: string }): string {
  return l.id || l.placeId || l.linkMaps || `${l.nome}-${l.endereco ?? ""}`;
}

export function temCelular(telefone: string | null): boolean {
  return !!telefone && /9\d{4}[-\s]?\d{4}/.test(telefone);
}

export function ehQuente(l: Lugar): boolean {
  return !temSiteProprio(l.site) && (l.nota ?? 0) >= 4.5 && temCelular(l.telefone);
}

/** Calcula score de oportunidade (0 a 100) para priorizar ataque no território. */
/**
 * Chance de virar cliente (0–100). O peso do site depende do que você vende (Conta e sistema → O que você vende):
 * para quem vende site, não ter site é o sinal mais forte; para os outros, conta mais movimento e contato direto.
 */
export function scoreOportunidade(l: Lugar, pesoSite: "forte" | "medio" | "neutro" = "forte"): number {
  let pts = 0;
  const siteInfo = classificarSite(l.site);
  if (pesoSite === "forte") pts += siteInfo.tipo === "nenhum" ? 40 : siteInfo.tipo === "social" ? 34 : 8;
  else if (pesoSite === "medio") pts += siteInfo.tipo === "social" ? 30 : siteInfo.tipo === "nenhum" ? 22 : 16;
  else pts += 20;

  if (temCelular(l.telefone)) pts += 25;
  else if (l.telefone) pts += 8;

  if ((l.nota ?? 0) >= 4.5) pts += 20;
  else if ((l.nota ?? 0) >= 4.0) pts += 12;
  else if ((l.nota ?? 0) > 0) pts += 5;

  if ((l.totalAvaliacoes ?? 0) >= 50) pts += 15;
  else if ((l.totalAvaliacoes ?? 0) >= 15) pts += 9;
  else if ((l.totalAvaliacoes ?? 0) > 0) pts += 4;

  return Math.min(100, pts);
}

export function resolverEtapa(l: LugarBusca, override?: StatusOverride, adicionadoId?: string): string | null {
  if (override?.etapa) return override.etapa;
  if (l.etapa) return l.etapa;
  if (l.jaTem || adicionadoId) return "ENCONTRADO";
  return null;
}

export function statusTerritorial(etapa: string | null): StatusTerritorial {
  if (etapa === "FECHADO") return "cliente";
  if (etapa === "RESPONDEU") return "respondeu";
  if (etapa === "CONTATADO") return "abordado";
  if (etapa === "ENCONTRADO" || etapa === "PREVIA_PRONTA") return "esteira";
  if (etapa === "DESCARTADO") return "descartado";
  return "virgem";
}

function linkWhatsapp(telefone: string | null): string | null {
  if (!telefone) return null;
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length < 10) return null;
  const comPais = digitos.startsWith("55") ? digitos : `55${digitos}`;
  return `https://wa.me/${comPais}`;
}

type Props = {
  lugares: LugarBusca[];
  selecionadoId: string | null;
  destacadoId: string | null;
  adicionados: Record<string, string>;
  statusOverrides?: Record<string, StatusOverride>;
  adicionandoId: string | null;
  marcandoId?: string | null;
  aoSelecionar: (id: string | null) => void;
  aoDestacar: (id: string | null) => void;
  aoAdicionar: (lugar: LugarBusca) => void;
  aoMarcarStatus?: (lugar: LugarBusca, etapa: "ENCONTRADO" | "CONTATADO" | "RESPONDEU" | "FECHADO" | "DESCARTADO") => void;
  alturaClass?: string;
  /** Área varrida por cada busca (anéis de cobertura). */
  areas?: AreaBusca[];
  /** Conteúdo a mais no dossiê do lugar selecionado (ex.: histórico de buscas em Oportunidades). */
  dossieExtra?: (lugar: LugarBusca) => React.ReactNode;
  /** Quanto "não ter site" pesa na chance (depende do que o dono vende). */
  pesoSite?: "forte" | "medio" | "neutro";
  /** Alvo do "Garimpar ao redor": o círculo do raio que vai ser varrido. */
  mira?: { centro: [number, number]; raioKm: number } | null;
};

const SRC_MIRA = "garimpo-mira";
const LYR_MIRA_FILL = "garimpo-mira-fill";
const LYR_MIRA_LINHA = "garimpo-mira-linha";
const LYR_MIRA_CENTRO = "garimpo-mira-centro";
const COR_MIRA = "#f97316";

const ROTULO_STATUS: Record<StatusTerritorial, { label: string; cor: string; bg: string }> = {
  virgem: { label: "Virgem · não abordado", cor: "#16a34a", bg: "rgba(34, 197, 94, 0.16)" },
  esteira: { label: "Na esteira", cor: "#0284c7", bg: "rgba(56, 189, 248, 0.16)" },
  abordado: { label: "Já abordado", cor: "#d97706", bg: "rgba(245, 158, 11, 0.18)" },
  respondeu: { label: "Respondeu!", cor: "#059669", bg: "rgba(16, 185, 129, 0.2)" },
  cliente: { label: "Cliente fechado", cor: "#b45309", bg: "rgba(251, 191, 36, 0.22)" },
  descartado: { label: "Descartado", cor: "#64748b", bg: "rgba(148, 163, 184, 0.16)" },
};

/** Cor do anel de cada lugar no mapa: diz em que pé está a conversa. */
const COR_STATUS: Record<StatusTerritorial, string> = {
  virgem: "#94a3b8",
  esteira: "#38bdf8",
  abordado: "#f59e0b",
  respondeu: "#10b981",
  cliente: "#fbbf24",
  descartado: "#475569",
};
const COR_QUENTE = "#22c55e";

/** Nome da imagem do ícone no mapa ("ic|ícone|cor"); a imagem é desenhada na hora em que o mapa pede. */
function imagemDoPonto(l: Lugar, status: StatusTerritorial): string {
  if (status === "cliente") return "ic|trophy|#fbbf24";
  if (status === "respondeu") return "ic|message-circle|#34d399";
  const t = tipoDoNegocio(l.categoria, l.nome);
  return `ic|${t.icone}|${t.id === "outro" ? "#cbd5e1" : t.cor}`;
}

const imagensProntas = new Map<string, Promise<HTMLImageElement>>();
function desenharImagem(nome: string) {
  if (!imagensProntas.has(nome)) {
    const [, icone, cor] = nome.split("|");
    const img = new Image(40, 40);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgImagemDoIcone(icone, cor, 40))}`;
    imagensProntas.set(nome, img.decode().then(() => img));
  }
  return imagensProntas.get(nome)!;
}

/** Garante no mapa todos os ícones que os pontos vão pedir (antes de desenhar, para não piscar). */
async function prepararImagens(map: maplibregl.Map, d: DadosMapa) {
  const nomes = new Set(d.pontos.features.map((f) => String(f.properties?.img)));
  await Promise.all(
    [...nomes].map(async (nome) => {
      const img = await desenharImagem(nome).catch(() => null);
      if (!img) return;
      if (map.hasImage(nome)) map.updateImage(nome, img);
      else map.addImage(nome, img, { pixelRatio: 2 });
    }),
  );
}

/** Pedido de ícone que ainda não chegou: responde já com um vazio (o mapa exige na hora) e troca pelo real quando ficar pronto. */
function imagemQueFalta(map: maplibregl.Map, nome: string) {
  if (!nome.startsWith("ic|") || map.hasImage(nome)) return;
  map.addImage(nome, { width: 1, height: 1, data: new Uint8Array(4) });
  void desenharImagem(nome).then((img) => map.hasImage(nome) && map.updateImage(nome, img)).catch(() => undefined);
}

/** Círculo (polígono de 64 lados) em volta de um centro, raio em metros. */
function circulo(centro: [number, number], raioM: number): GeoJSON.Polygon {
  const [lng, lat] = centro;
  const dLat = raioM / 111_320;
  const dLng = raioM / (111_320 * Math.cos((lat * Math.PI) / 180));
  const anel: [number, number][] = [];
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    anel.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return { type: "Polygon", coordinates: [anel] };
}

export type AreaBusca = { id: string; rotulo: string; centro: [number, number]; raioM: number };

const SRC_PONTOS = "garimpo-pontos";
const SRC_HEAT_OPORT = "garimpo-heat-oport";
const SRC_HEAT_ABORD = "garimpo-heat-abord";
const SRC_AREAS = "garimpo-areas";
const SRC_AREAS_ROT = "garimpo-areas-rot";
const LYR_HEAT_OPORT = "garimpo-heat-oport-lyr";
const LYR_HEAT_ABORD = "garimpo-heat-abord-lyr";
const LYR_AREA_FILL = "garimpo-area-fill";
const LYR_AREA_LINHA = "garimpo-area-linha";
const LYR_AREA_ROT = "garimpo-area-rot";
const LYR_GRUPO_HALO = "garimpo-grupo-halo";
const LYR_GRUPO = "garimpo-grupo";
const LYR_GRUPO_NUM = "garimpo-grupo-num";
const LYR_PT_HALO = "garimpo-pt-halo";
const LYR_PT = "garimpo-pt";
const LYR_PT_ICONE = "garimpo-pt-icone";
const LYR_PT_DEST = "garimpo-pt-dest";
const LYR_PT_SEL = "garimpo-pt-sel";

type DadosMapa = {
  pontos: GeoJSON.FeatureCollection;
  oportunidades: GeoJSON.FeatureCollection;
  abordados: GeoJSON.FeatureCollection;
  areas: GeoJSON.FeatureCollection;
  areasRotulo: GeoJSON.FeatureCollection;
  mira: GeoJSON.FeatureCollection;
};
type OpcoesMapa = { modoCalor: ModoCalor; cobertura: boolean; tema: TemaMapa; selId: string | null; destId: string | null };

function fonte(map: maplibregl.Map, id: string, data: GeoJSON.FeatureCollection, extra: Record<string, unknown> = {}) {
  const src = map.getSource(id) as maplibregl.GeoJSONSource | undefined;
  if (src) src.setData(data);
  else map.addSource(id, { type: "geojson", data, ...extra } as maplibregl.GeoJSONSourceSpecification);
}
function camada(map: maplibregl.Map, spec: maplibregl.LayerSpecification, visivel: boolean) {
  if (!map.getLayer(spec.id)) map.addLayer({ ...spec, layout: { ...(("layout" in spec && spec.layout) || {}), visibility: visivel ? "visible" : "none" } } as maplibregl.LayerSpecification);
  else map.setLayoutProperty(spec.id, "visibility", visivel ? "visible" : "none");
}

/**
 * Raio-X do território, em camadas do próprio mapa (presas ao endereço em qualquer zoom):
 * 1. área de cada busca (anel), 2. calor de média distância, 3. grupos com contagem, cor = quanto ainda vale abordar,
 * 4. de perto, cada lugar com o ícone do tipo de negócio e o anel da situação.
 */
function aplicarCamadas(map: maplibregl.Map, d: DadosMapa, o: OpcoesMapa) {
  const escuro = o.tema === "noturno";
  fonte(map, SRC_AREAS, d.areas);
  fonte(map, SRC_AREAS_ROT, d.areasRotulo);
  fonte(map, SRC_HEAT_OPORT, d.oportunidades);
  fonte(map, SRC_HEAT_ABORD, d.abordados);
  fonte(map, SRC_PONTOS, d.pontos, {
    cluster: true,
    clusterMaxZoom: ZOOM_ICONES - 1,
    clusterRadius: 46,
    clusterProperties: { quentes: ["+", ["get", "quente"]], virgens: ["+", ["get", "virgem"]] },
  });

  // 1. Área de cada busca
  camada(map, { id: LYR_AREA_FILL, type: "fill", source: SRC_AREAS, paint: { "fill-color": "#38bdf8", "fill-opacity": 0.05 } }, o.cobertura);
  camada(map, { id: LYR_AREA_LINHA, type: "line", source: SRC_AREAS, paint: { "line-color": "#38bdf8", "line-width": 1.5, "line-opacity": 0.75, "line-dasharray": [3, 2] } }, o.cobertura);
  camada(
    map,
    {
      id: LYR_AREA_ROT,
      type: "symbol",
      source: SRC_AREAS_ROT,
      minzoom: 8,
      layout: { "text-field": ["get", "rotulo"], "text-font": ["Noto Sans Regular"], "text-size": 11, "text-anchor": "bottom", "text-offset": [0, -0.3] },
      paint: { "text-color": escuro ? "#7dd3fc" : "#0369a1", "text-halo-color": escuro ? "#0b0d10" : "#ffffff", "text-halo-width": 1.4 },
    },
    o.cobertura,
  );
  if (map.getLayer(LYR_AREA_ROT)) {
    map.setPaintProperty(LYR_AREA_ROT, "text-color", escuro ? "#7dd3fc" : "#0369a1");
    map.setPaintProperty(LYR_AREA_ROT, "text-halo-color", escuro ? "#0b0d10" : "#ffffff");
  }

  // 1b. Mira do "Garimpar ao redor": o raio que vai ser varrido
  fonte(map, SRC_MIRA, d.mira);
  const temMira = d.mira.features.length > 0;
  camada(map, { id: LYR_MIRA_FILL, type: "fill", source: SRC_MIRA, filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": COR_MIRA, "fill-opacity": 0.07 } }, temMira);
  camada(map, { id: LYR_MIRA_LINHA, type: "line", source: SRC_MIRA, filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": COR_MIRA, "line-width": 2, "line-opacity": 0.9 } }, temMira);
  camada(
    map,
    { id: LYR_MIRA_CENTRO, type: "circle", source: SRC_MIRA, filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 5, "circle-color": COR_MIRA, "circle-stroke-width": 2, "circle-stroke-color": "#ffffff" } },
    temMira,
  );

  // 2. Calor: só na média distância (de longe vira mancha gigante; de perto quem fala é o ícone)
  const opacidadeCalor: maplibregl.DataDrivenPropertyValueSpecification<number> = ["interpolate", ["linear"], ["zoom"], 7, 0, 9, 0.7, 13, 0.55, 15, 0];
  const raioCalor: maplibregl.DataDrivenPropertyValueSpecification<number> = ["interpolate", ["exponential", 1.5], ["zoom"], 8, 8, 11, 18, 14, 36];
  camada(
    map,
    {
      id: LYR_HEAT_OPORT,
      type: "heatmap",
      source: SRC_HEAT_OPORT,
      paint: {
        "heatmap-weight": ["coalesce", ["get", "peso"], 0.6],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 14, 1.4],
        "heatmap-radius": raioCalor,
        "heatmap-opacity": opacidadeCalor,
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.25, "rgba(74,222,128,0.4)", 0.55, "rgba(250,204,21,0.65)", 0.8, "rgba(249,115,22,0.8)", 1, "rgba(239,68,68,0.9)"],
      },
    },
    o.modoCalor === "inteligente" || o.modoCalor === "oportunidade",
  );
  camada(
    map,
    {
      id: LYR_HEAT_ABORD,
      type: "heatmap",
      source: SRC_HEAT_ABORD,
      paint: {
        "heatmap-weight": ["coalesce", ["get", "peso"], 0.8],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 8, 0.9, 14, 1.5],
        "heatmap-radius": raioCalor,
        "heatmap-opacity": opacidadeCalor,
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.25, "rgba(56,189,248,0.45)", 0.6, "rgba(99,102,241,0.7)", 1, "rgba(168,85,247,0.85)"],
      },
    },
    o.modoCalor === "inteligente" || o.modoCalor === "abordados",
  );

  // 3. Grupos: tamanho = quantos lugares; cor = parcela de virgens quentes (cinza = já trabalhado, verde = vale ir)
  const corGrupo: maplibregl.DataDrivenPropertyValueSpecification<string> = [
    "interpolate",
    ["linear"],
    ["/", ["get", "quentes"], ["get", "point_count"]],
    0, "#64748b",
    0.12, "#eab308",
    0.3, COR_QUENTE,
  ];
  const ehGrupo: maplibregl.FilterSpecification = ["has", "point_count"];
  const raioGrupo: maplibregl.DataDrivenPropertyValueSpecification<number> = ["step", ["get", "point_count"], 14, 10, 18, 50, 23, 200, 29];
  camada(map, { id: LYR_GRUPO_HALO, type: "circle", source: SRC_PONTOS, filter: ehGrupo, paint: { "circle-color": corGrupo, "circle-radius": ["+", raioGrupo, 9], "circle-opacity": 0.22, "circle-blur": 0.4 } }, true);
  camada(map, { id: LYR_GRUPO, type: "circle", source: SRC_PONTOS, filter: ehGrupo, paint: { "circle-color": corGrupo, "circle-radius": raioGrupo, "circle-opacity": 0.95, "circle-stroke-color": escuro ? "rgba(255,255,255,0.9)" : "#ffffff", "circle-stroke-width": 2 } }, true);
  camada(
    map,
    {
      id: LYR_GRUPO_NUM,
      type: "symbol",
      source: SRC_PONTOS,
      filter: ehGrupo,
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true, "text-ignore-placement": true },
      paint: { "text-color": "#ffffff", "text-halo-color": "rgba(0,0,0,0.55)", "text-halo-width": 1.2 },
    },
    true,
  );
  map.setPaintProperty(LYR_GRUPO, "circle-stroke-color", escuro ? "rgba(255,255,255,0.9)" : "#ffffff");

  // 4. Lugar a lugar (de perto)
  const solto: maplibregl.FilterSpecification = ["!", ["has", "point_count"]];
  const apagado: maplibregl.DataDrivenPropertyValueSpecification<number> = ["case", ["==", ["get", "status"], "descartado"], 0.45, 1];
  camada(map, { id: LYR_PT_HALO, type: "circle", source: SRC_PONTOS, filter: ["all", solto, ["==", ["get", "quente"], 1]], paint: { "circle-color": COR_QUENTE, "circle-radius": 21, "circle-opacity": 0.28, "circle-blur": 0.5 } }, true);
  camada(
    map,
    {
      id: LYR_PT,
      type: "circle",
      source: SRC_PONTOS,
      filter: solto,
      paint: {
        "circle-color": escuro ? "#111317" : "#ffffff",
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 12, 16, 15],
        "circle-stroke-color": ["get", "anel"],
        "circle-stroke-width": 2.5,
        "circle-opacity": apagado,
        "circle-stroke-opacity": apagado,
      },
    },
    true,
  );
  map.setPaintProperty(LYR_PT, "circle-color", escuro ? "#111317" : "#ffffff");
  camada(
    map,
    {
      id: LYR_PT_ICONE,
      type: "symbol",
      source: SRC_PONTOS,
      filter: solto,
      layout: { "icon-image": ["get", "img"], "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 16, 1], "icon-allow-overlap": true, "icon-ignore-placement": true },
      paint: { "icon-opacity": apagado },
    },
    true,
  );
  camada(map, { id: LYR_PT_DEST, type: "circle", source: SRC_PONTOS, filter: ["all", solto, ["==", ["get", "id"], o.destId ?? ""]], paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 18, "circle-stroke-color": escuro ? "#ffffff" : "#0b0d10", "circle-stroke-width": 2, "circle-stroke-opacity": 0.7 } }, true);
  camada(map, { id: LYR_PT_SEL, type: "circle", source: SRC_PONTOS, filter: ["all", solto, ["==", ["get", "id"], o.selId ?? ""]], paint: { "circle-color": "rgba(0,0,0,0)", "circle-radius": 19, "circle-stroke-color": escuro ? "#ffffff" : "#0b0d10", "circle-stroke-width": 3 } }, true);
  map.setFilter(LYR_PT_DEST, ["all", solto, ["==", ["get", "id"], o.destId ?? ""]]);
  map.setFilter(LYR_PT_SEL, ["all", solto, ["==", ["get", "id"], o.selId ?? ""]]);
  map.setPaintProperty(LYR_PT_DEST, "circle-stroke-color", escuro ? "#ffffff" : "#0b0d10");
  map.setPaintProperty(LYR_PT_SEL, "circle-stroke-color", escuro ? "#ffffff" : "#0b0d10");
}

export function MapaRastro({
  lugares,
  selecionadoId,
  destacadoId,
  adicionados,
  statusOverrides = {},
  adicionandoId,
  marcandoId = null,
  aoSelecionar,
  aoDestacar,
  aoAdicionar,
  aoMarcarStatus,
  alturaClass = "h-[540px] lg:h-[600px]",
  dossieExtra,
  areas = [],
  mira = null,
  pesoSite = "forte",
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mlRef = useRef<typeof maplibregl | null>(null);
  // Callbacks mais recentes para os eventos do mapa (registrados uma vez só).
  const aoSelecionarRef = useRef(aoSelecionar);
  const aoDestacarRef = useRef(aoDestacar);
  useEffect(() => {
    aoSelecionarRef.current = aoSelecionar;
    aoDestacarRef.current = aoDestacar;
  });
  const ultimoEnquadroRef = useRef<string>("");
  const temaAplicado = useRef<TemaMapa>("noturno");

  const [pronto, setPronto] = useState(false);
  const [tema, setTema] = useState<TemaMapa>("noturno");
  // O mapa acompanha o tema do painel (dá para trocar só o mapa pelo botão Noturno/Claro).
  const temaPainel = useTema();
  const fotoRef = useRef<HTMLImageElement | null>(null);
  const [erroMapa, setErroMapa] = useState<string | null>(null);
  const [modoCalor, setModoCalor] = useState<ModoCalor>("inteligente");
  const [cobertura, setCobertura] = useState(true);
  const [modo3d, setModo3d] = useState(false);
  const [filtroHud, setFiltroHud] = useState<FiltroHud>("todos");
  const [zoomAtual, setZoomAtual] = useState(4);

  // Enriquecimento de todos os pontos com status territorial e score de oportunidade
  const enriquecidos = useMemo(
    () =>
      lugares
        .map((lugar, idx) => {
          const id = idLugar(lugar);
          const ov = statusOverrides[id];
          const etapa = resolverEtapa(lugar, ov, adicionados[id]);
          const status = statusTerritorial(etapa);
          const score = scoreOportunidade(lugar, pesoSite);
          const contatadoEm = ov?.contatadoEm ?? lugar.contatadoEm ?? null;
          const etapaEm = ov?.etapaEm ?? lugar.etapaEm ?? null;
          return { lugar, indice: idx + 1, id, etapa, status, score, contatadoEm, etapaEm };
        })
        .filter((item) => typeof item.lugar.latitude === "number" && typeof item.lugar.longitude === "number"),
    [lugares, statusOverrides, adicionados],
  );

  // Estatísticas do HUD Detetive
  const stats = useMemo(() => {
    let virgens = 0;
    let abordados = 0;
    let clientes = 0;
    let quentesVirgens = 0;
    for (const item of enriquecidos) {
      if (item.status === "virgem") {
        virgens++;
        if (ehQuente(item.lugar) || item.score >= 78) quentesVirgens++;
      } else if (item.status === "cliente" || item.status === "respondeu") {
        clientes++;
        abordados++;
      } else if (item.status === "abordado" || item.status === "esteira") {
        abordados++;
      }
    }
    const total = enriquecidos.length;
    const pctCoberto = total > 0 ? Math.round((abordados / total) * 100) : 0;
    return { total, virgens, abordados, clientes, quentesVirgens, pctCoberto };
  }, [enriquecidos]);

  // Pontos filtrados pelo HUD Detetive
  const visiveis = useMemo(() => {
    if (filtroHud === "todos") return enriquecidos;
    if (filtroHud === "virgem") return enriquecidos.filter((i) => i.status === "virgem");
    if (filtroHud === "abordado") {
      return enriquecidos.filter(
        (i) => i.status === "abordado" || i.status === "esteira" || i.status === "respondeu" || i.status === "cliente",
      );
    }
    return enriquecidos.filter((i) => i.status === "cliente" || i.status === "respondeu");
  }, [enriquecidos, filtroHud]);

  // Dados das camadas do mapa
  const dadosMapa = useMemo<DadosMapa>(() => {
    const ponto = (i: (typeof enriquecidos)[number]): [number, number] => [i.lugar.longitude!, i.lugar.latitude!];
    const pontos: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: visiveis.map((i) => {
        const quente = i.status === "virgem" && (ehQuente(i.lugar) || i.score >= 78);
        return {
          type: "Feature",
          properties: { id: i.id, status: i.status, quente: quente ? 1 : 0, virgem: i.status === "virgem" ? 1 : 0, anel: quente ? COR_QUENTE : COR_STATUS[i.status], img: imagemDoPonto(i.lugar, i.status) },
          geometry: { type: "Point", coordinates: ponto(i) },
        };
      }),
    };
    const oportunidades: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: enriquecidos
        .filter((i) => i.status === "virgem")
        .map((i) => ({ type: "Feature", properties: { peso: Math.max(0.3, i.score / 100) }, geometry: { type: "Point", coordinates: ponto(i) } })),
    };
    const abordados: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: enriquecidos
        .filter((i) => i.status !== "virgem" && i.status !== "descartado")
        .map((i) => ({ type: "Feature", properties: { peso: i.status === "cliente" ? 1 : 0.8 }, geometry: { type: "Point", coordinates: ponto(i) } })),
    };
    const areasFc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: areas.map((a) => ({ type: "Feature", properties: { id: a.id }, geometry: circulo(a.centro, a.raioM) })),
    };
    const areasRotulo: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      // Rótulo no topo do anel
      features: areas.map((a) => ({ type: "Feature", properties: { rotulo: a.rotulo }, geometry: { type: "Point", coordinates: [a.centro[0], a.centro[1] + a.raioM / 111_320] } })),
    };
    const miraFc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: mira
        ? [
            { type: "Feature", properties: {}, geometry: circulo(mira.centro, mira.raioKm * 1000) },
            { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: mira.centro } },
          ]
        : [],
    };
    return { pontos, oportunidades, abordados, areas: areasFc, areasRotulo, mira: miraFc };
  }, [enriquecidos, visiveis, areas, mira]);

  const selecionadoItem = useMemo(
    () => (selecionadoId ? enriquecidos.find((i) => i.id === selecionadoId) ?? null : null),
    [enriquecidos, selecionadoId],
  );

  // Inicializa MapLibre GL
  useEffect(() => {
    let cancelado = false;
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    (async () => {
      const mod = await import("maplibre-gl");
      if (cancelado || !containerRef.current) return;
      const ML = mod;
      ML.setWorkerUrl("/maplibre-worker.mjs");
      mlRef.current = ML;

      const inicial: TemaMapa = temaAtual() === "escuro" ? "noturno" : "claro";
      temaAplicado.current = inicial;
      setTema(inicial);
      const map = new ML.Map({
        container: containerRef.current,
        style: criarEstiloMapa(inicial),
        center: [-47.0608, -22.9056],
        zoom: 4.2,
        pitch: 0,
        attributionControl: { compact: true },
      });

      map.on("load", () => {
        if (cancelado) return;
        setPronto(true);
        setZoomAtual(map.getZoom());
        map.resize();
      });
      map.on("zoomend", () => setZoomAtual(map.getZoom()));
      map.on("error", (e) => console.warn("[mapa]", e?.error?.message ?? e));
      // Se o mapa não carregar em 12 s (rede, WebGL desligado), avisa em vez de ficar preto.
      setTimeout(() => {
        if (!cancelado && !map.loaded()) setErroMapa("O mapa não carregou. Recarregue a página (Cmd+Shift+R) ou confira a internet.");
      }, 12_000);
      // Ícones dos tipos de negócio: desenhados na primeira vez que o mapa pede (e de novo depois de trocar o tema).
      map.on("styleimagemissing", (e) => imagemQueFalta(map, e.id));
      // Grupo: aproxima até ele se abrir.
      map.on("click", LYR_GRUPO, async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const src = map.getSource(SRC_PONTOS) as maplibregl.GeoJSONSource;
        const z = await src.getClusterExpansionZoom(f.properties.cluster_id as number);
        map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: Math.max(z, map.getZoom() + 1), duration: 500 });
      });
      map.on("click", LYR_PT, (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) aoSelecionarRef.current(id);
      });
      map.on("click", (e) => {
        const alvo = map.queryRenderedFeatures(e.point, { layers: [LYR_GRUPO, LYR_PT].filter((l) => map.getLayer(l)) });
        if (!alvo.length) aoSelecionarRef.current(null);
      });
      for (const l of [LYR_GRUPO, LYR_PT]) {
        map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
      }
      map.on("mousemove", LYR_PT, (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) aoDestacarRef.current(id);
      });
      map.on("mouseleave", LYR_PT, () => aoDestacarRef.current(null));

      mapRef.current = map;
      // Só em desenvolvimento: deixa os testes automáticos lerem o estado do mapa.
      if (process.env.NODE_ENV !== "production") (window as unknown as { __mapaGarimpo?: unknown }).__mapaGarimpo = map;
    })();

    return () => {
      cancelado = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        setPronto(false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Camadas: tudo passa por aqui. Guarda o pedido mais recente; se o estilo ainda carrega, aplica quando ficar pronto.
  const pedidoRef = useRef<{ d: DadosMapa; o: OpcoesMapa } | null>(null);
  pedidoRef.current = { d: dadosMapa, o: { modoCalor, cobertura, tema, selId: selecionadoId, destId: destacadoId } };
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map) return;
    let cancelado = false;
    const aplicar = async () => {
      const pedido = pedidoRef.current;
      if (!pedido) return;
      await prepararImagens(map, pedido.d);
      if (!cancelado && pedidoRef.current) aplicarCamadas(map, pedidoRef.current.d, pedidoRef.current.o);
    };
    if (map.isStyleLoaded()) void aplicar();
    else map.once("idle", () => void aplicar());
    return () => {
      cancelado = true;
    };
  }, [pronto, dadosMapa, modoCalor, cobertura, selecionadoId, destacadoId]);

  // Tema: troca o estilo e refaz as camadas quando ele carregar
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map || temaAplicado.current === tema) return;
    temaAplicado.current = tema;
    // Troca suave: foto do mapa atual por cima, estilo novo por baixo, a foto some quando o novo terminar de desenhar.
    const foto = fotoRef.current;
    const trocar = () => {
      map.once("style.load", async () => {
        if (pedidoRef.current) {
          await prepararImagens(map, pedidoRef.current.d);
          if (pedidoRef.current) aplicarCamadas(map, pedidoRef.current.d, pedidoRef.current.o);
        }
        map.once("idle", () => {
          if (!foto) return;
          foto.style.transition = "opacity 320ms cubic-bezier(0.22, 1, 0.36, 1)";
          foto.style.opacity = "0";
          setTimeout(() => (foto.style.display = "none"), 340);
        });
      });
      // diff: false = estilo trocado por inteiro, com "style.load" no fim (no modo diff as camadas sumiam sem aviso).
      map.setStyle(criarEstiloMapa(tema), { diff: false });
    };
    map.once("render", () => {
      // Dentro do "render" o quadro ainda está no canvas: dá para fotografar.
      try {
        if (foto) {
          foto.src = map.getCanvas().toDataURL("image/jpeg", 0.9);
          foto.style.transition = "none";
          foto.style.opacity = "1";
          foto.style.display = "block";
        }
      } catch {
        /* sem foto: troca direto */
      }
      requestAnimationFrame(trocar);
    });
    map.triggerRepaint();
  }, [pronto, tema]);

  useEffect(() => {
    setTema(temaPainel === "escuro" ? "noturno" : "claro");
  }, [temaPainel]);

  // Alterna 3D
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map) return;
    map.easeTo({ pitch: modo3d ? 52 : 0, bearing: modo3d ? -18 : 0, duration: 450 });
  }, [pronto, modo3d]);

  // Enquadra os pontos quando muda o conjunto de busca (não reenquadra ao marcar status!)
  useEffect(() => {
    const map = mapRef.current;
    const ML = mlRef.current;
    if (!pronto || !map || !ML || !enriquecidos.length) return;

    const assinatura = enriquecidos.map((m) => m.id).join("|");
    if (ultimoEnquadroRef.current === assinatura) return;
    ultimoEnquadroRef.current = assinatura;
    // Com mira aberta, quem manda no enquadro é o raio (lugares novos chegando não tiram o foco).
    if (miraRef.current) return;

    if (enriquecidos.length === 1) {
      map.flyTo({ center: [enriquecidos[0].lugar.longitude!, enriquecidos[0].lugar.latitude!], zoom: 15, duration: 600 });
      return;
    }
    const bounds = new ML.LngLatBounds();
    for (const m of enriquecidos) bounds.extend([m.lugar.longitude!, m.lugar.latitude!]);
    map.fitBounds(bounds, { padding: 72, maxZoom: 15, duration: 650 });
  }, [pronto, enriquecidos]);

  // Mira: enquadra o raio inteiro, deixando o lado do dossiê livre
  const miraRef = useRef(mira);
  miraRef.current = mira;
  const chaveMira = mira ? `${mira.centro.join(",")}|${mira.raioKm}` : "";
  useEffect(() => {
    const map = mapRef.current;
    const m = miraRef.current;
    if (!pronto || !map || !m) return;
    const dLat = m.raioKm / 111.32;
    const dLng = m.raioKm / (111.32 * Math.cos((m.centro[1] * Math.PI) / 180));
    const largura = map.getContainer().clientWidth;
    const lado = selecionadoId && largura >= 640 ? Math.min(355, largura - 24) + 24 : 32;
    map.fitBounds(
      [
        [m.centro[0] - dLng, m.centro[1] - dLat],
        [m.centro[0] + dLng, m.centro[1] + dLat],
      ],
      { padding: { top: 32, bottom: 32, left: 32, right: lado }, duration: 650, essential: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, chaveMira]);

  // Voa até o selecionado
  useEffect(() => {
    const map = mapRef.current;
    if (!pronto || !map || !selecionadoId || miraRef.current) return;
    const item = enriquecidos.find((m) => m.id === selecionadoId);
    if (!item) return;
    // O dossiê cobre o lado direito (ou o topo, em mapa estreito): o lugar fica no meio do que sobra visível.
    const caixa = map.getContainer();
    const largura = caixa.clientWidth;
    const altura = caixa.clientHeight;
    const painel = Math.min(355, largura - 24) + 12;
    const offset: [number, number] = largura - painel >= 260 ? [-painel / 2, 0] : [0, Math.min(altura * 0.28, 160)];
    map.flyTo({
      center: [item.lugar.longitude!, item.lugar.latitude!],
      zoom: Math.min(Math.max(map.getZoom(), 15), 16.5),
      offset,
      duration: 600,
      essential: true,
    });
    // Só quando muda o selecionado: atualizar status/hover não pode mover a câmera de novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronto, selecionadoId]);

  function centralizarTodos() {
    const map = mapRef.current;
    const ML = mlRef.current;
    if (!map || !ML) return;
    const alvo = visiveis.length ? visiveis : enriquecidos;
    if (!alvo.length) {
      map.flyTo({ center: [-47.0608, -22.9056], zoom: 4.2, pitch: 0, bearing: 0, duration: 500 });
      return;
    }
    if (alvo.length === 1) {
      map.flyTo({ center: [alvo[0].lugar.longitude!, alvo[0].lugar.latitude!], zoom: 15, duration: 500 });
      return;
    }
    const bounds = new ML.LngLatBounds();
    for (const m of alvo) bounds.extend([m.lugar.longitude!, m.lugar.latitude!]);
    map.fitBounds(bounds, { padding: 72, maxZoom: 15, duration: 550 });
  }

  function irParaProximoAlvo() {
    // Anda pela fila de virgens da maior chance para a menor; no fim, volta ao começo.
    const fila = enriquecidos.filter((i) => i.status === "virgem").sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
    if (!fila.length) return;
    const atual = fila.findIndex((i) => i.id === selecionadoId);
    const proximo = fila[(atual + 1) % fila.length];
    setFiltroHud("todos");
    aoSelecionar(proximo.id);
  }

  function darZoom(delta: number) {
    const map = mapRef.current;
    if (!map) return;
    map.zoomTo(Math.max(2, Math.min(18, map.getZoom() + delta)), { duration: 220 });
  }

  const sel = selecionadoItem;
  const selSite = sel ? classificarSite(sel.lugar.site) : null;
  const selCelular = sel ? temCelular(sel.lugar.telefone) : false;
  const selWa = sel ? linkWhatsapp(sel.lugar.telefone) : null;
  const selNegocioId = sel ? statusOverrides[sel.id]?.negocioId || adicionados[sel.id] || sel.lugar.negocioId : undefined;
  const zoomPct = Math.round((zoomAtual / 14) * 100);

  return (
    <div className="caixa overflow-hidden">
      {/* Barra do mapa: calor, trilha, tema e 3D, no mesmo estilo dos controles do painel */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linha bg-superficie px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Segmentado
            rotulo="Calor do mapa"
            valor={modoCalor}
            aoMudar={setModoCalor}
            opcoes={[
              { id: "inteligente", label: "Tudo" },
              { id: "oportunidade", label: "Virgens" },
              { id: "abordados", label: "Abordados" },
              { id: "off", label: "Sem calor" },
            ]}
          />
          {areas.length > 0 && (
            <Alternar ativo={cobertura} aoMudar={() => setCobertura((v) => !v)} titulo="Um anel em volta da área que cada busca varreu">
              <CircleDashed className="h-3.5 w-3.5" /> Áreas
            </Alternar>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmentado
            rotulo="Tema do mapa"
            valor={tema}
            aoMudar={setTema}
            opcoes={[
              { id: "noturno", label: "Noturno" },
              { id: "claro", label: "Claro" },
            ]}
          />
          <Alternar ativo={modo3d} aoMudar={() => setModo3d((v) => !v)} titulo="Prédios em 3D e mapa inclinado">
            <Box className="h-3.5 w-3.5" /> 3D
          </Alternar>
        </div>
      </div>

      {/* Canvas MapLibre GL */}
      {/* Altura travada inline: se o CSS atrasar (cache, recompilação), o canvas não pode empurrar a caixa e crescer sem fim. */}
      <div className={`relative w-full overflow-hidden ${alturaClass}`} style={{ height: "clamp(420px, 62vh, 620px)" }}>
        <div ref={containerRef} className={tema === "noturno" ? "bg-[#090a0c]" : "bg-[#eef1f4]"} style={{ position: "absolute", inset: 0 }} />
        {/* Foto do mapa durante a troca de tema (ver efeito do tema) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={fotoRef} alt="" aria-hidden className="pointer-events-none absolute inset-0 z-[5] h-full w-full" style={{ display: "none", objectFit: "fill" }} />
        {!pronto && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-[13px] text-white/70">
            {erroMapa ?? "Carregando o mapa…"}
          </div>
        )}

        {/* Raio-X do território (canto superior esquerdo), nas cores do painel */}
        {enriquecidos.length > 0 && (
          <div className={`absolute left-3 top-3 z-20 w-[min(272px,calc(100%-24px))] flex-col gap-2.5 rounded-[12px] border border-linha bg-superficie p-3 text-tinta shadow-[var(--sombra-alta)] ${sel ? "hidden xl:flex" : "flex"}`}>
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-tinta-3">Raio-X do território</p>
              <p className="text-[11px] text-tinta-3">
                <b className="num text-[13px] font-semibold text-tinta">{stats.pctCoberto}%</b> trabalhado
              </p>
            </div>

            {/* Barra: quentes | outras virgens | abordados | clientes */}
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-rebaixo" aria-hidden="true">
              {(
                [
                  [stats.quentesVirgens, COR_QUENTE],
                  [stats.virgens - stats.quentesVirgens, "#94a3b8"],
                  [stats.abordados - stats.clientes, "#f59e0b"],
                  [stats.clientes, "#fbbf24"],
                ] as const
              ).map(([n, cor], i) => (n > 0 ? <span key={i} style={{ width: `${(n / Math.max(1, stats.total)) * 100}%`, background: cor }} /> : null))}
            </div>
            <p className="-mt-1 text-[11px] leading-snug text-tinta-3">
              <b className="num font-semibold text-ok">{stats.quentesVirgens}</b> quentes esperando abordagem
            </p>

            <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Mostrar no mapa">
              {(
                [
                  { id: "todos", label: "Todos", count: stats.total, cor: "text-tinta" },
                  { id: "virgem", label: "Virgens", count: stats.virgens, cor: "text-ok" },
                  { id: "abordado", label: "Abordados", count: stats.abordados, cor: "text-alerta" },
                  { id: "cliente", label: "Clientes", count: stats.clientes, cor: "text-alerta" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={filtroHud === f.id}
                  onClick={() => setFiltroHud(f.id)}
                  className={`flex flex-col items-center rounded-[8px] border px-1 py-1 transition-colors ${
                    filtroHud === f.id ? "border-linha-forte bg-rebaixo" : "border-transparent hover:bg-rebaixo"
                  }`}
                >
                  <span className={`num text-[13px] font-semibold ${f.cor}`}>{f.count}</span>
                  <span className="text-[10px] text-tinta-3">{f.label}</span>
                </button>
              ))}
            </div>

            {stats.virgens > 0 && (
              <button type="button" onClick={irParaProximoAlvo} className="btn btn-acao btn-sm w-full">
                <Target className="h-3.5 w-3.5" />
                Próxima melhor oportunidade
              </button>
            )}
          </div>
        )}

        {!enriquecidos.length && (
          <div className="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full border border-linha bg-superficie px-4 py-1.5 text-[12px] font-medium text-tinta shadow-[var(--sombra-alta)]">
            {lugares.length ? "Resultados sem coordenadas de mapa" : "Busque um tipo de negócio e uma cidade para ver os lugares aqui"}
          </div>
        )}

        {/* Dossiê flutuante do lead / cliente (canto superior direito) */}
        {sel && (
          <div className="absolute left-3 right-3 top-3 z-30 max-h-[calc(100%-24px)] max-w-[355px] overflow-y-auto rounded-[14px] border border-linha bg-superficie p-4 shadow-[var(--sombra-alta)] sm:left-auto"
            style={{ background: "var(--superficie)" }}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                    style={{ color: ROTULO_STATUS[sel.status].cor, background: ROTULO_STATUS[sel.status].bg }}
                  >
                    {ROTULO_STATUS[sel.status].label}
                  </span>
                  <span className="num inline-flex items-center gap-1 rounded-full bg-rebaixo px-2 py-0.5 text-[10px] font-bold text-tinta">
                    <Sparkles className="h-2.5 w-2.5 text-[#22c55e]" />
                    {sel.score}% chance
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <IconeNegocio categoria={sel.lugar.categoria} nome={sel.lugar.nome} tamanho={34} />
                  <div className="min-w-0">
                    <p className="display truncate text-[16px] leading-snug text-tinta">{sel.lugar.nome}</p>
                    {sel.lugar.categoria && <p className="truncate text-[12px] text-tinta-3">{sel.lugar.categoria}</p>}
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar dossiê"
                onClick={() => aoSelecionar(null)}
                className="rounded-lg p-1 text-tinta-3 hover:bg-rebaixo hover:text-tinta"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {sel.lugar.endereco && <p className="mt-2 line-clamp-2 text-[12px] text-tinta-2">{sel.lugar.endereco}</p>}
            {sel.lugar.telefone && <p className="num mt-1 text-[12px] font-medium text-tinta">{sel.lugar.telefone}</p>}

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {sel.lugar.nota !== null && (
                <span className="num inline-flex items-center gap-1 rounded-full bg-rebaixo px-2 py-0.5 text-[12px] font-medium text-tinta">
                  <Star className="h-3 w-3 fill-current text-alerta" />
                  {sel.lugar.nota.toLocaleString("pt-BR")}
                  {sel.lugar.totalAvaliacoes ? ` (${sel.lugar.totalAvaliacoes})` : ""}
                </span>
              )}
              {selSite && selSite.url ? (
                <a
                  href={selSite.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={selSite.url}
                  className={`selo max-w-[210px] truncate hover:underline ${selSite.tipo === "social" ? "selo-ok" : ""}`}
                >
                  <Globe className="h-3 w-3 shrink-0" />{" "}
                  <span className="truncate">
                    {selSite.tipo === "social" ? `${selSite.rotulo} · ${selSite.exibicao}` : selSite.exibicao} ↗
                  </span>
                </a>
              ) : (
                <span className="selo selo-ok">
                  <Globe className="h-3 w-3" /> sem site
                </span>
              )}
              <span className={`selo ${!sel.lugar.telefone ? "selo-erro" : selCelular ? "" : "selo-alerta"}`}>
                <Phone className="h-3 w-3" /> {!sel.lugar.telefone ? "sem telefone" : selCelular ? "celular" : "fixo"}
              </span>
            </div>

            {dossieExtra?.(sel.lugar)}

            {/* Ações rápidas de detetive: marcar abordagem / respondeu / cliente / descartar */}
            {aoMarcarStatus && (
              <div className="mt-3 border-t border-linha pt-2.5">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-tinta-3">Marcar no rastro</p>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { etapa: "CONTATADO", label: "Abordei", icon: Check, ativo: sel.status === "abordado", cor: "border-[#f59e0b] bg-[#f59e0b]/15 text-[#f59e0b]" },
                      { etapa: "RESPONDEU", label: "Respondeu", icon: MessageCircle, ativo: sel.status === "respondeu", cor: "border-[#10b981] bg-[#10b981]/15 text-[#10b981]" },
                      { etapa: "FECHADO", label: "Cliente", icon: Trophy, ativo: sel.status === "cliente", cor: "border-[#fbbf24] bg-[#fbbf24]/20 text-[#d97706]" },
                      { etapa: "DESCARTADO", label: "Descartar", icon: XCircle, ativo: sel.status === "descartado", cor: "border-linha-forte bg-rebaixo text-tinta-2" },
                    ] as const
                  ).map((btn) => {
                    const Icone = btn.icon;
                    return (
                      <button
                        key={btn.etapa}
                        type="button"
                        disabled={marcandoId === sel.id}
                        onClick={() => aoMarcarStatus(sel.lugar, btn.etapa)}
                        className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-[10px] font-bold transition-colors ${
                          btn.ativo ? btn.cor : "border-linha bg-superficie text-tinta-2 hover:border-linha-forte hover:text-tinta"
                        }`}
                      >
                        <Icone className="h-3.5 w-3.5" />
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Rodapé do dossiê: WhatsApp + Esteira + Maps */}
            <div className="mt-3 flex items-center gap-1.5">
              {selWa && (
                <a
                  href={selWa}
                  target="_blank"
                  rel="noreferrer"
                  className="btn h-9 flex-1 bg-[#22c55e] px-3 text-[12px] font-bold text-[#052e16] hover:bg-[#4ade80]"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              )}
              {selNegocioId ? (
                <Link href={`/negocios/${selNegocioId}`} className="btn btn-linha h-9 flex-1 px-3 text-[12px]">
                  Abrir ficha
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={adicionandoId === sel.id}
                  onClick={() => aoAdicionar(sel.lugar)}
                  className="btn btn-acao h-9 flex-1 px-3 text-[12px]"
                >
                  {adicionandoId === sel.id ? "Salvando…" : "Pôr na esteira"}
                </button>
              )}
              {sel.lugar.linkMaps && (
                <a
                  href={sel.lugar.linkMaps}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir no Google Maps"
                  className="btn btn-linha h-9 shrink-0 px-2.5 text-[12px]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Legenda: o que cada forma e cor quer dizer */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-20 hidden flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] border border-linha bg-superficie px-2.5 py-1.5 text-[11px] text-tinta-2 shadow-[var(--sombra)] md:flex">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-9 rounded-full" style={{ background: `linear-gradient(90deg, #64748b, #eab308, ${COR_QUENTE})` }} />
            grupo: trabalhado → vale ir
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: COR_QUENTE }} /> quente
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: COR_STATUS.abordado }} /> abordado
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: COR_STATUS.cliente }} /> cliente
          </span>
          {cobertura && areas.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-full border border-dashed" style={{ borderColor: "#38bdf8" }} /> área de uma busca
            </span>
          )}
        </div>

        {/* Controle de zoom e centralizar no canto inferior direito */}
        <div className="absolute bottom-7 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={centralizarTodos}
            title="Enquadrar todos os lugares"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-linha bg-superficie text-tinta-2 shadow-[var(--sombra)] transition-colors hover:bg-rebaixo hover:text-tinta"
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          <div className="flex h-8 items-center rounded-lg border border-linha bg-superficie px-1 text-[12px] text-tinta-2 shadow-[var(--sombra)]">
            <button
              type="button"
              onClick={() => darZoom(-1)}
              aria-label="Diminuir zoom"
              className="flex h-6 w-6 items-center justify-center rounded hover:bg-rebaixo hover:text-tinta"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="num px-2 text-[11px] font-medium text-tinta">{zoomPct}%</span>
            <button
              type="button"
              onClick={() => darZoom(1)}
              aria-label="Aumentar zoom"
              className="flex h-6 w-6 items-center justify-center rounded hover:bg-rebaixo hover:text-tinta"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Segmentado<T extends string>({ rotulo, valor, aoMudar, opcoes }: { rotulo: string; valor: T; aoMudar: (v: T) => void; opcoes: { id: T; label: string }[] }) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="inline-flex h-8 items-center gap-0.5 rounded-[9px] border border-linha bg-rebaixo p-0.5 text-[12px] font-medium">
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={valor === o.id}
          onClick={() => aoMudar(o.id)}
          className={`h-full rounded-[7px] px-2.5 transition-colors ${valor === o.id ? "bg-acao text-acao-texto shadow-sm" : "text-tinta-2 hover:bg-superficie hover:text-tinta"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Alternar({ ativo, aoMudar, titulo, children }: { ativo: boolean; aoMudar: () => void; titulo: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      title={titulo}
      onClick={aoMudar}
      className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-[12px] font-medium transition-colors ${
        ativo ? "border-acao bg-acao text-acao-texto" : "border-linha bg-superficie text-tinta-2 hover:border-linha-forte hover:text-tinta"
      }`}
    >
      {children}
    </button>
  );
}
