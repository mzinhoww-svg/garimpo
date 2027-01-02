import type { StyleSpecification } from "maplibre-gl";

const SOURCE_URL = "https://tiles.openfreemap.org/planet";
const GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

export type TemaMapa = "noturno" | "claro";

export function criarEstiloMapa(tema: TemaMapa): StyleSpecification {
  if (tema === "claro") return estiloClean();
  return estiloNoturno();
}

/** Noturno do Garimpo: fundo grafite, água em cinza-azulado, ruas claras e prédios 3D escuros, para os pontos e o calor aparecerem. */
function estiloNoturno(): StyleSpecification {
  return {
    version: 8,
    name: "Garimpo Noturno",
    glyphs: GLYPHS_URL,
    sources: {
      openmaptiles: {
        type: "vector",
        url: SOURCE_URL,
      },
    },
    layers: [
      {
        id: "bg",
        type: "background",
        paint: { "background-color": "#090a0c" },
      },
      {
        id: "landuse",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landuse",
        paint: { "fill-color": "#0d0f12", "fill-opacity": 0.85 },
      },
      {
        id: "park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: { "fill-color": "#111518" },
      },
      {
        id: "landcover-wood",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", "class", "wood", "grass"],
        paint: { "fill-color": "#101316", "fill-opacity": 0.7 },
      },
      {
        id: "water-glow",
        type: "line",
        source: "openmaptiles",
        "source-layer": "water",
        paint: {
          "line-color": "#4f5a67",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.5, 12, 4, 16, 6],
          "line-blur": 2.5,
          "line-opacity": 0.55,
        },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "fill-color": "#1e252d" },
      },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        paint: {
          "line-color": "#26303b",
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 15, 3],
        },
      },
      {
        id: "aeroway",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "aeroway",
        paint: { "fill-color": "#181b20" },
      },
      {
        id: "building-2d",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13,
        paint: {
          "fill-color": "#15181d",
          "fill-outline-color": "#232831",
        },
      },
      {
        id: "building-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": "#191d24",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.85,
        },
      },
      {
        id: "road-service",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 13,
        filter: ["in", "class", "service", "track", "path"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#3c424c",
          "line-width": ["interpolate", ["linear"], ["zoom"], 13, 0.6, 17, 2.2],
        },
      },
      {
        id: "road-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["==", "class", "minor"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#7b838f",
          "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.7, 14, 2.2, 17, 5.5],
        },
      },
      {
        id: "road-secondary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", "class", "tertiary", "secondary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#090a0c",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.8, 14, 5.5, 17, 11],
        },
      },
      {
        id: "road-secondary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", "class", "tertiary", "secondary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#b8c0cb",
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1, 14, 3.6, 17, 8],
        },
      },
      {
        id: "road-primary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#090a0c",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 10, 4.2, 14, 8, 17, 14],
        },
      },
      {
        id: "road-primary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#eef2f6",
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.8, 10, 2.4, 14, 5.2, 17, 10],
        },
      },
      {
        id: "boundary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["<=", "admin_level", 4],
        paint: {
          "line-color": "#3a424d",
          "line-width": 1,
          "line-dasharray": [3, 2],
        },
      },
      {
        id: "road-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 13,
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
        },
        paint: {
          "text-color": "#aeb6c2",
          "text-halo-color": "#090a0c",
          "text-halo-width": 1.6,
        },
      },
      {
        id: "place-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        filter: ["in", "class", "city", "town", "suburb", "neighbourhood", "state"],
        layout: {
          "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["match", ["get", "class"], "city", 14, "state", 13, "town", 12, 11],
          "text-transform": "uppercase",
          "text-letter-spacing": 0.08,
        },
        paint: {
          "text-color": "#d5dce5",
          "text-halo-color": "#090a0c",
          "text-halo-width": 2,
        },
      },
    ],
  };
}

/** Estilo Clean (inspirado na referência clara): fundo cinza-papel, ruas brancas e avenidas amarelas suaves. */
function estiloClean(): StyleSpecification {
  return {
    version: 8,
    name: "Garimpo Clean",
    glyphs: GLYPHS_URL,
    sources: {
      openmaptiles: {
        type: "vector",
        url: SOURCE_URL,
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#eff1f5" } },
      { id: "park", type: "fill", source: "openmaptiles", "source-layer": "park", paint: { "fill-color": "#e2ece2" } },
      {
        id: "landcover",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        filter: ["in", "class", "wood", "grass"],
        paint: { "fill-color": "#e6eee5", "fill-opacity": 0.7 },
      },
      { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": "#cfe0f2" } },
      {
        id: "waterway",
        type: "line",
        source: "openmaptiles",
        "source-layer": "waterway",
        paint: { "line-color": "#c6daf0", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 15, 3] },
      },
      {
        id: "building-2d",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13,
        paint: { "fill-color": "#e2e6ec", "fill-outline-color": "#d6dce5" },
      },
      {
        id: "building-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-extrusion-color": "#dce1e8",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 10],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.85,
        },
      },
      {
        id: "road-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 11,
        filter: ["in", "class", "minor", "service"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.8, 14, 2.8, 17, 6.5] },
      },
      {
        id: "road-secondary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        minzoom: 9,
        filter: ["in", "class", "tertiary", "secondary"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.2, 14, 4.2, 17, 9] },
      },
      {
        id: "road-primary-casing",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#e6c365", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 10, 4.4, 14, 7.8, 17, 13] },
      },
      {
        id: "road-primary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", "class", "primary", "trunk", "motorway"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#fce39a", "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.9, 10, 2.8, 14, 5.6, 17, 10] },
      },
      {
        id: "boundary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["<=", "admin_level", 4],
        paint: { "line-color": "#c7ced9", "line-width": 1, "line-dasharray": [3, 2] },
      },
      {
        id: "road-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "transportation_name",
        minzoom: 13,
        layout: {
          "symbol-placement": "line",
          "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": 11,
        },
        paint: { "text-color": "#5b6472", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
      },
      {
        id: "place-label",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        filter: ["in", "class", "city", "town", "suburb", "neighbourhood", "state"],
        layout: {
          "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["match", ["get", "class"], "city", 14, "state", 13, "town", 12, 11],
        },
        paint: { "text-color": "#374151", "text-halo-color": "#ffffff", "text-halo-width": 1.8 },
      },
    ],
  };
}
