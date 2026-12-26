/**
 * Ícone de cada tipo de negócio, igual no mapa (HTML puro) e nos cartões (React).
 *
 * Desenhos do Lucide (https://lucide.dev), tirados do pacote de ícones do Pagecraft.
 * Licença ISC: Copyright (c) 2026 Lucide Icons and Contributors. Permission to use, copy, modify,
 * and/or distribute this software for any purpose with or without fee is hereby granted, provided
 * that the above copyright notice and this permission notice appear in all copies.
 */

/** Corpo SVG (viewBox 0 0 24 24, traço) de cada ícone usado. */
const DESENHOS: Record<string, string> = {
  "trophy": "<path d=\"M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2\"/><path d=\"M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2\"/><path d=\"M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3\"/><path d=\"M4 22h16\"/><path d=\"M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z\"/><path d=\"M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3\"/>",
  "message-circle": "<path d=\"M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719\"/>",
  "baby": "<path d=\"M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5\"/><path d=\"M15 12h.01\"/><path d=\"M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1\"/><path d=\"M9 12h.01\"/>",
  "bed": "<path d=\"M2 4v16\"/><path d=\"M2 8h18a2 2 0 0 1 2 2v10\"/><path d=\"M2 17h20\"/><path d=\"M6 8v9\"/>",
  "beer": "<path d=\"M17 11h1a3 3 0 0 1 0 6h-1\"/><path d=\"M9 12v6\"/><path d=\"M13 12v6\"/><path d=\"M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z\"/><path d=\"M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8\"/>",
  "briefcase": "<path d=\"M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16\"/><rect width=\"20\" height=\"14\" x=\"2\" y=\"6\" rx=\"2\"/>",
  "calculator": "<rect width=\"16\" height=\"20\" x=\"4\" y=\"2\" rx=\"2\"/><line x1=\"8\" x2=\"16\" y1=\"6\" y2=\"6\"/><line x1=\"16\" x2=\"16\" y1=\"14\" y2=\"18\"/><path d=\"M16 10h.01\"/><path d=\"M12 10h.01\"/><path d=\"M8 10h.01\"/><path d=\"M12 14h.01\"/><path d=\"M8 14h.01\"/><path d=\"M12 18h.01\"/><path d=\"M8 18h.01\"/>",
  "camera": "<path d=\"M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z\"/><circle cx=\"12\" cy=\"13\" r=\"3\"/>",
  "church": "<path d=\"M10 9h4\"/><path d=\"M12 7v5\"/><path d=\"M14 21v-3a2 2 0 0 0-4 0v3\"/><path d=\"m18 9 3.52 2.147a1 1 0 0 1 .48.854V19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6.999a1 1 0 0 1 .48-.854L6 9\"/><path d=\"M6 21V7a1 1 0 0 1 .376-.782l5-3.999a1 1 0 0 1 1.249.001l5 4A1 1 0 0 1 18 7v14\"/>",
  "coffee": "<path d=\"M10 2v2\"/><path d=\"M14 2v2\"/><path d=\"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1\"/><path d=\"M6 2v2\"/>",
  "croissant": "<path d=\"M10.2 18H4.774a1.5 1.5 0 0 1-1.352-.97 11 11 0 0 1 .132-6.487\"/><path d=\"M18 10.2V4.774a1.5 1.5 0 0 0-.97-1.352 11 11 0 0 0-6.486.132\"/><path d=\"M18 5a4 3 0 0 1 4 3 2 2 0 0 1-2 2 10 10 0 0 0-5.139 1.42\"/><path d=\"M5 18a3 4 0 0 0 3 4 2 2 0 0 0 2-2 10 10 0 0 1 1.42-5.14\"/><path d=\"M8.709 2.554a10 10 0 0 0-6.155 6.155 1.5 1.5 0 0 0 .676 1.626l9.807 5.42a2 2 0 0 0 2.718-2.718l-5.42-9.807a1.5 1.5 0 0 0-1.626-.676\"/>",
  "droplets": "<path d=\"M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z\"/><path d=\"M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97\"/>",
  "dumbbell": "<path d=\"M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z\"/><path d=\"m2.5 21.5 1.4-1.4\"/><path d=\"m20.1 3.9 1.4-1.4\"/><path d=\"M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z\"/><path d=\"m9.6 14.4 4.8-4.8\"/>",
  "flower-2": "<path d=\"M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1\"/><circle cx=\"12\" cy=\"8\" r=\"2\"/><path d=\"M12 10v12\"/><path d=\"M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z\"/><path d=\"M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z\"/>",
  "fuel": "<path d=\"M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5\"/><path d=\"M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16\"/><path d=\"M2 21h13\"/><path d=\"M3 9h11\"/>",
  "gem": "<path d=\"M10.5 3 8 9l4 13 4-13-2.5-6\"/><path d=\"M17 3a2 2 0 0 1 1.6.8l3 4a2 2 0 0 1 .013 2.382l-7.99 10.986a2 2 0 0 1-3.247 0l-7.99-10.986A2 2 0 0 1 2.4 7.8l2.998-3.997A2 2 0 0 1 7 3z\"/><path d=\"M2 9h20\"/>",
  "glasses": "<circle cx=\"6\" cy=\"15\" r=\"4\"/><circle cx=\"18\" cy=\"15\" r=\"4\"/><path d=\"M14 15a2 2 0 0 0-2-2 2 2 0 0 0-2 2\"/><path d=\"M2.5 13 5 7c.7-1.3 1.4-2 3-2\"/><path d=\"M21.5 13 19 7c-.7-1.3-1.5-2-3-2\"/>",
  "graduation-cap": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/><path d=\"M22 10v6\"/><path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/>",
  "hamburger": "<path d=\"M12 16H4a2 2 0 1 1 0-4h16a2 2 0 1 1 0 4h-4.25\"/><path d=\"M5 12a2 2 0 0 1-2-2 9 7 0 0 1 18 0 2 2 0 0 1-2 2\"/><path d=\"M5 16a2 2 0 0 0-2 2 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 2 2 0 0 0-2-2q0 0 0 0\"/><path d=\"m6.67 12 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2\"/>",
  "hammer": "<path d=\"m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9\"/><path d=\"m18 15 4-4\"/><path d=\"m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5\"/>",
  "ice-cream-cone": "<path d=\"m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11\"/><path d=\"M17 7A5 5 0 0 0 7 7\"/><path d=\"M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4\"/>",
  "key": "<path d=\"m2 21 9.6-9.6\"/><path d=\"m7.5 15.5 2.3 2.3a1 1 0 0 1 0 1.4l-2.1 2.1a1 1 0 0 1-1.4 0L4 19\"/><circle cx=\"15.5\" cy=\"7.5\" r=\"5.5\"/>",
  "party-popper": "<path d=\"M10 2.015a3 3 0 01.836 3.216\"/><path d=\"M14.53 8.849c0-.798.37-1.596 1.755-1.596 1.126 0 1.855-.515 1.855-1.684C18.153 2.948 20.6 2 22 2\"/><path d=\"M15 2h.01\"/><path d=\"M21 16h.01\"/><path d=\"M22 11.764a3 3 0 00-4.246.247\"/><path d=\"M22 7h.01\"/><path d=\"M3.828 15.828 8.13 20.13\"/><path d=\"m5.46 11.462 7.001 7\"/><path d=\"M6 3h.01\"/><path d=\"M6.591 8.465a1 1 0 011.585-.249l7.595 7.454a1 1 0 01-.341 1.646l-12.134 4.68A1 1 0 012 20.713L6.54 8.579z\"/>",
  "paw-print": "<circle cx=\"11\" cy=\"4\" r=\"2\"/><circle cx=\"18\" cy=\"8\" r=\"2\"/><circle cx=\"20\" cy=\"16\" r=\"2\"/><path d=\"M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045Q6.52 17.48 4.46 16.84A3.5 3.5 0 0 1 5.5 10Z\"/>",
  "pill": "<path d=\"m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z\"/><path d=\"m8.5 8.5 7 7\"/>",
  "pizza": "<path d=\"m12 14-1 1\"/><path d=\"m13.75 18.25-1.25 1.42\"/><path d=\"M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12\"/><path d=\"M18.8 9.3a1 1 0 0 0 2.1 7.7\"/><path d=\"M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z\"/>",
  "printer": "<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\"/><path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\"/><rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\"/>",
  "scale": "<path d=\"M12 3v18\"/><path d=\"m19 8 3 8a5 5 0 0 1-6 0zV7\"/><path d=\"M3 7h1a17 17 0 0 0 8-2 17 17 0 0 0 8 2h1\"/><path d=\"m5 8 3 8a5 5 0 0 1-6 0zV7\"/><path d=\"M7 21h10\"/>",
  "scissors": "<circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M8.12 8.12 12 12\"/><path d=\"M20 4 8.12 15.88\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M14.8 14.8 20 20\"/>",
  "shirt": "<path d=\"M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z\"/>",
  "shopping-cart": "<path d=\"m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18\"/><path d=\"M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25\"/><circle cx=\"18\" cy=\"20\" r=\"2\"/><circle cx=\"8\" cy=\"20\" r=\"2\"/>",
  "smartphone": "<rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\" ry=\"2\"/><path d=\"M12 18h.01\"/>",
  "sofa": "<path d=\"M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3\"/><path d=\"M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z\"/><path d=\"M4 18v2\"/><path d=\"M20 18v2\"/><path d=\"M12 4v9\"/>",
  "sparkles": "<path d=\"M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z\"/><path d=\"M20 2v4\"/><path d=\"M22 4h-4\"/><circle cx=\"4\" cy=\"20\" r=\"2\"/>",
  "stethoscope": "<path d=\"M11 2v2\"/><path d=\"M5 2v2\"/><path d=\"M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1\"/><path d=\"M8 15a6 6 0 0 0 12 0v-3\"/><circle cx=\"20\" cy=\"10\" r=\"2\"/>",
  "store": "<path d=\"M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5\"/><path d=\"M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244\"/><path d=\"M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05\"/>",
  "toothbrush": "<path d=\"M15 11c-2 2-4 2-6 4l-7 7\"/><path d=\"m22 4-7.414 7.414-2-2A2 2 0 0114 6c0-.512.196-1.024.586-1.414A2 2 0 0116 4a2 2 0 013.262-1.552l2.152 2.138\"/>",
  "truck": "<path d=\"M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2\"/><path d=\"M15 18H9\"/><path d=\"M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14\"/><circle cx=\"17\" cy=\"18\" r=\"2\"/><circle cx=\"7\" cy=\"18\" r=\"2\"/>",
  "utensils-crossed": "<path d=\"m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8\"/><path d=\"M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7\"/><path d=\"m2.1 21.8 6.4-6.3\"/><path d=\"m19 5-7 7\"/>",
  "wrench": "<path d=\"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z\"/>",
};

export type TipoNegocio = { id: string; nome: string; cor: string; icone: string };

/** A primeira regra que bate vence: as mais específicas vêm antes (dentista antes de clínica, pizzaria antes de restaurante). */
const REGRAS: (TipoNegocio & { re: RegExp })[] = [
  { id: "odonto", nome: "Odontologia", cor: "#38bdf8", icone: "toothbrush", re: /dentist|odonto|ortodon|implante dent/i },
  { id: "farmacia", nome: "Farm\u00e1cia", cor: "#2dd4bf", icone: "pill", re: /farm[aá]c|drogari|manipula[cç]/i },
  { id: "saude", nome: "Sa\u00fade", cor: "#22d3ee", icone: "stethoscope", re: /cl[ií]nica|m[eé]dic|sa[uú]de|hospital|laborat|fisiot|psic[oó]l|nutri[cç]|nutricion|fonoaud|dermat|oftalm|pediatr|ginec|cardio|ortoped|terapi/i },
  { id: "barbearia", nome: "Barbearia", cor: "#facc15", icone: "scissors", re: /barbear|barber/i },
  { id: "beleza", nome: "Beleza e est\u00e9tica", cor: "#f472b6", icone: "sparkles", re: /sal[aã]o|cabel|est[eé]tica|beleza|manicur|unha|sobrancel|c[ií]lio|maquia|depila|\bspa\b|massag|tatua|tattoo|piercing/i },
  { id: "pet", nome: "Pet e veterin\u00e1ria", cor: "#4ade80", icone: "paw-print", re: /\bpet|veterin|banho e tosa|ra[cç][aã]o|agropet|canil|gatil/i },
  { id: "academia", nome: "Academia e esporte", cor: "#c084fc", icone: "dumbbell", re: /academia|fitness|crossfit|pilates|muscula|treino|\bgym\b|lutas?\b|jiu|muay|karat|yoga|nata[cç]|funcional|personal/i },
  { id: "pizzaria", nome: "Pizzaria", cor: "#fb923c", icone: "pizza", re: /pizz/i },
  { id: "lanchonete", nome: "Hamburgueria e lanches", cor: "#fb923c", icone: "hamburger", re: /hamb[uú]rg|burger|lanch|hot ?dog|pastel/i },
  { id: "cafe", nome: "Caf\u00e9", cor: "#d6a76c", icone: "coffee", re: /caf[eé]|cafeteria|coffee/i },
  { id: "padaria", nome: "Padaria e doces", cor: "#fbbf24", icone: "croissant", re: /padaria|panifica|confeitar|doceria|\bbolos?\b|\bdoces?\b|brigade/i },
  { id: "sorvete", nome: "Sorvete e a\u00e7a\u00ed", cor: "#f9a8d4", icone: "ice-cream-cone", re: /sorvet|a[cç]a[ií]|gelat|picol/i },
  { id: "bar", nome: "Bar", cor: "#f59e0b", icone: "beer", re: /\bbar\b|\bpub\b|cervej|chopp|adega|boteco|botequim|tabacaria/i },
  { id: "restaurante", nome: "Restaurante", cor: "#fb923c", icone: "utensils-crossed", re: /restaurante|churrasc|sushi|japon|bistr|comida|marmit|self.?service|cozinha|espetinho|food|delivery|pastelaria|culin[aá]ria/i },
  { id: "mercado", nome: "Mercado", cor: "#a3e635", icone: "shopping-cart", re: /mercado|mercearia|hortifr|sacol[aã]o|a[cç]ougue|emp[oó]rio|conveni[eê]ncia|distribuidora/i },
  { id: "lavajato", nome: "Lava-jato", cor: "#7dd3fc", icone: "droplets", re: /lava.?jato|lava.?r[aá]pido|lavagem|est[eé]tica automot|polimento/i },
  { id: "auto", nome: "Oficina e autope\u00e7as", cor: "#94a3b8", icone: "wrench", re: /mec[aâ]nic|auto ?pe[cç]|oficina|funilar|pneu|borrachar|auto ?center|retifica|escapamento|ve[ií]culo|automotiv|moto/i },
  { id: "construcao", nome: "Constru\u00e7\u00e3o e reforma", cor: "#fdba74", icone: "hammer", re: /constru|marcenar|serralher|vidra[cç]|eletricist|encanad|reforma|pintor|pintura|arquitet|engenh|gesso|drywall|madeireira|ferragen/i },
  { id: "moda", nome: "Moda e cal\u00e7ados", cor: "#e879f9", icone: "shirt", re: /roupa|moda|boutique|cal[cç]ad|vestu[aá]r|confec|lingerie|brech[oó]|sapat|costur/i },
  { id: "otica", nome: "\u00d3tica", cor: "#93c5fd", icone: "glasses", re: /[oó]tica|[oó]culos/i },
  { id: "joias", nome: "Joias e rel\u00f3gios", cor: "#67e8f9", icone: "gem", re: /joalh|\bjoias?\b|relojoar|semijoia|bijuter/i },
  { id: "flores", nome: "Floricultura", cor: "#f472b6", icone: "flower-2", re: /flor(es|icultura)|paisagis|jardinag/i },
  { id: "creche", nome: "Creche e infantil", cor: "#fda4af", icone: "baby", re: /creche|ber[cç][aá]rio|infantil|brinquedo/i },
  { id: "escola", nome: "Escola e cursos", cor: "#60a5fa", icone: "graduation-cap", re: /escola|curso|idioma|ingl[eê]s|faculdade|col[eé]gio|refor[cç]o|autoescola|auto escola|ensino|educa/i },
  { id: "igreja", nome: "Igreja", cor: "#cbd5e1", icone: "church", re: /igreja|templo|par[oó]quia|minist[eé]rio/i },
  { id: "hotel", nome: "Hospedagem", cor: "#818cf8", icone: "bed", re: /hotel|pousada|hostel|motel|hospedagem/i },
  { id: "advocacia", nome: "Advocacia", cor: "#60a5fa", icone: "scale", re: /advoc|advog|jur[ií]dic/i },
  { id: "contabilidade", nome: "Contabilidade", cor: "#60a5fa", icone: "calculator", re: /contab|contador/i },
  { id: "imobiliaria", nome: "Imobili\u00e1ria", cor: "#60a5fa", icone: "key", re: /imobili|corretor|im[oó]veis/i },
  { id: "foto", nome: "Foto e v\u00eddeo", cor: "#a78bfa", icone: "camera", re: /fot[oó]gra|filmag|\bfoto\b|v[ií]deo/i },
  { id: "grafica", nome: "Gr\u00e1fica", cor: "#a78bfa", icone: "printer", re: /gr[aá]fica|impress|copiadora|xerox|personaliza/i },
  { id: "eletronicos", nome: "Celular e inform\u00e1tica", cor: "#7dd3fc", icone: "smartphone", re: /celular|inform[aá]tic|assist[eê]ncia t[eé]cnica|eletr[oô]nic|computador|notebook|games?\b/i },
  { id: "posto", nome: "Posto", cor: "#fca5a5", icone: "fuel", re: /posto|combust/i },
  { id: "moveis", nome: "M\u00f3veis e decora\u00e7\u00e3o", cor: "#fcd34d", icone: "sofa", re: /m[oó]veis|decora|colch[aã]o|estofad|planejad/i },
  { id: "transporte", nome: "Transporte e entregas", cor: "#94a3b8", icone: "truck", re: /transport|mudan[cç]|frete|log[ií]stic|entrega|motoboy|guincho/i },
  { id: "eventos", nome: "Festas e eventos", cor: "#f0abfc", icone: "party-popper", re: /festa|evento|buffet|cerimonial|decora[cç][aã]o de festa|casamento/i },
  { id: "escritorio", nome: "Escrit\u00f3rio e servi\u00e7os", cor: "#60a5fa", icone: "briefcase", re: /escrit[oó]rio|consult|ag[eê]ncia|marketing|seguro|despachante|cart[oó]rio/i },
]

export const NEGOCIO_LOCAL: TipoNegocio = { id: "outro", nome: "Negócio local", cor: "#e2e8f0", icone: "store" };

/** Tipo pelo que o Maps diz da categoria; se não der, pelo nome (ex.: "Barbearia do Zé" sem categoria). */
export function tipoDoNegocio(categoria?: string | null, nome?: string | null): TipoNegocio {
  for (const texto of [categoria, nome]) {
    if (!texto) continue;
    const r = REGRAS.find((x) => x.re.test(texto));
    if (r) return { id: r.id, nome: r.nome, cor: r.cor, icone: r.icone };
  }
  return NEGOCIO_LOCAL;
}

/** Imagem do ícone para o mapa: SVG completo, já no tamanho, para virar <img>. */
export function svgImagemDoIcone(icone: string, cor: string, px = 36): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 24 24">${svgDoIcone(icone, cor, 2.3)}</svg>`;
}

/** Desenho do ícone como SVG em texto (para os pontos do mapa, que são HTML puro). */
export function svgDoIcone(icone: string, cor: string, espessura = 2.2): string {
  const corpo = DESENHOS[icone] ?? DESENHOS.store;
  return `<g fill="none" stroke="${cor}" stroke-width="${espessura}" stroke-linecap="round" stroke-linejoin="round">${corpo}</g>`;
}

export function desenhoDoIcone(icone: string): string {
  return DESENHOS[icone] ?? DESENHOS.store;
}
