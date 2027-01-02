/**
 * Ogg/Opus sem dependência: é o formato da nota de voz do WhatsApp.
 *
 *   montarOgg(pacotes, canais, preSkip)  pacotes Opus → arquivo .ogg
 *   webmParaOgg(webm)                    gravação do Chrome (WebM/Opus) → .ogg, sem recodificar
 *
 * O Chrome grava em WebM; o Firefox já grava em Ogg. O som (Opus) é o mesmo,
 * só muda a caixa. Por isso dá para trocar a caixa aqui, sem ffmpeg.
 * Este arquivo é copiado em servicos/voz/src/ogg.ts (mantenha os dois iguais).
 */

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

function crc(b: Uint8Array) {
  let c = 0;
  for (let i = 0; i < b.length; i++) c = ((c << 8) ^ TABELA_CRC[((c >>> 24) & 0xff) ^ b[i]]) >>> 0;
  return c >>> 0;
}

function pagina(dados: Uint8Array, granulo: bigint, serie: number, seq: number, tipo: number) {
  const segs: number[] = [];
  let resto = dados.length;
  while (resto >= 255) {
    segs.push(255);
    resto -= 255;
  }
  segs.push(resto);
  const cab = new Uint8Array(27 + segs.length);
  const v = new DataView(cab.buffer);
  cab.set([0x4f, 0x67, 0x67, 0x53], 0); // OggS
  cab[4] = 0;
  cab[5] = tipo;
  v.setBigUint64(6, granulo, true);
  v.setUint32(14, serie, true);
  v.setUint32(18, seq, true);
  cab[26] = segs.length;
  cab.set(segs, 27);
  const p = new Uint8Array(cab.length + dados.length);
  p.set(cab, 0);
  p.set(dados, cab.length);
  new DataView(p.buffer).setUint32(22, crc(p), true);
  return p;
}

/** Amostras (a 48 kHz) de um pacote Opus, pelo byte TOC. */
export function amostrasDoPacote(p: Uint8Array) {
  if (!p.length) return 0;
  const cfg = p[0] >> 3;
  const ms = cfg < 12 ? [10, 20, 40, 60][cfg % 4] : cfg < 16 ? [10, 20][cfg % 2] : [2.5, 5, 10, 20][cfg % 4];
  const c = p[0] & 3;
  const quadros = c === 0 ? 1 : c === 3 ? (p[1] ?? 0) & 0x3f : 2;
  return Math.round(ms * 48) * quadros;
}

const texto = (s: string) => new TextEncoder().encode(s);

export function cabecalhoOpus(canais: number, preSkip: number, taxaOriginal = 48000) {
  const h = new Uint8Array(19);
  const v = new DataView(h.buffer);
  h.set(texto("OpusHead"), 0);
  h[8] = 1;
  h[9] = canais;
  v.setUint16(10, preSkip, true);
  v.setUint32(12, taxaOriginal, true);
  v.setInt16(16, 0, true);
  h[18] = 0;
  return h;
}

export function montarOgg(pacotes: Uint8Array[], opts: { canais?: number; preSkip?: number; cabecalho?: Uint8Array } = {}): Uint8Array {
  const serie = Math.floor(Math.random() * 0xffffffff) >>> 0;
  const cab = opts.cabecalho ?? cabecalhoOpus(opts.canais ?? 1, opts.preSkip ?? 312);
  const vendor = texto("garimpo");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(texto("OpusTags"), 0);
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  const paginas: Uint8Array[] = [pagina(cab, 0n, serie, 0, 0x02), pagina(tags, 0n, serie, 1, 0)];
  let granulo = 0n;
  pacotes.forEach((p, i) => {
    granulo += BigInt(amostrasDoPacote(p));
    paginas.push(pagina(p, granulo, serie, i + 2, i === pacotes.length - 1 ? 0x04 : 0));
  });
  const total = paginas.reduce((n, p) => n + p.length, 0);
  const saida = new Uint8Array(total);
  let pos = 0;
  for (const p of paginas) {
    saida.set(p, pos);
    pos += p.length;
  }
  return saida;
}

// ------------------------------------------------------------------ WebM → Ogg

function vint(b: Uint8Array, pos: number, manterMarca: boolean): { valor: number; tam: number; desconhecido: boolean } | null {
  const primeiro = b[pos];
  if (primeiro === undefined || primeiro === 0) return null;
  let tam = 1;
  while (tam <= 8 && !(primeiro & (0x80 >> (tam - 1)))) tam++;
  if (tam > 8 || pos + tam > b.length) return null;
  let valor = manterMarca ? primeiro : primeiro & (0xff >> tam);
  let todosUm = valor === (0xff >> tam);
  for (let i = 1; i < tam; i++) {
    valor = valor * 256 + b[pos + i];
    if (b[pos + i] !== 0xff) todosUm = false;
  }
  return { valor, tam, desconhecido: !manterMarca && todosUm };
}

const MESTRES = new Set([0x18538067 /* Segment */, 0x1f43b675 /* Cluster */, 0x1654ae6b /* Tracks */, 0xae /* TrackEntry */, 0xa0 /* BlockGroup */]);

/** Tira os pacotes Opus de um WebM (Chrome/MediaRecorder) e monta o Ogg. */
export function webmParaOgg(webm: Uint8Array): Uint8Array {
  const pacotes: Uint8Array[] = [];
  let privado: Uint8Array | null = null;
  let canais = 1;
  let pos = 0;
  while (pos < webm.length) {
    const id = vint(webm, pos, true);
    if (!id) break;
    const tam = vint(webm, pos + id.tam, false);
    if (!tam) break;
    const ini = pos + id.tam + tam.tam;
    if (MESTRES.has(id.valor)) {
      pos = ini; // entra no elemento
      continue;
    }
    if (tam.desconhecido) break;
    const fim = Math.min(webm.length, ini + tam.valor);
    if (id.valor === 0x63a2) privado = webm.slice(ini, fim); // CodecPrivate = OpusHead
    else if (id.valor === 0x9f) canais = webm[ini] || 1; // Channels
    else if (id.valor === 0xa3 || id.valor === 0xa1) {
      // SimpleBlock / Block: nº da trilha (vint), timecode (2), flags (1), dados
      const trilha = vint(webm, ini, false);
      if (trilha) {
        const dados = ini + trilha.tam + 3;
        const flags = webm[ini + trilha.tam + 2];
        if ((flags & 0x06) === 0 && dados < fim) pacotes.push(webm.slice(dados, fim));
      }
    }
    pos = fim;
  }
  if (!pacotes.length) throw new Error("Gravação sem áudio Opus.");
  const cab = privado && new TextDecoder().decode(privado.subarray(0, 8)) === "OpusHead" ? privado : cabecalhoOpus(canais, 312);
  return montarOgg(pacotes, { cabecalho: cab });
}

export const ehWebm = (b: Uint8Array) => b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
export const ehOgg = (b: Uint8Array) => b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53;
