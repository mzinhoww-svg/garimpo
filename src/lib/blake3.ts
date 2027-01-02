/**
 * BLAKE3 (modo hash, saída de 32 bytes) em TypeScript puro.
 * O Cloudflare Pages identifica cada arquivo pelo BLAKE3 dele; o Node não traz esse hash.
 * Segue a especificação de referência (github.com/BLAKE3-team/BLAKE3, domínio público / CC0).
 */

const IV = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
const PERM = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const CHUNK_START = 1;
const CHUNK_END = 2;
const PARENT = 4;
const ROOT = 8;
const BLOCK = 64;
const CHUNK = 1024;

const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

function g(s: Uint32Array, a: number, b: number, c: number, d: number, x: number, y: number) {
  s[a] = (s[a] + s[b] + x) | 0;
  s[d] = rotr(s[d] ^ s[a], 16);
  s[c] = (s[c] + s[d]) | 0;
  s[b] = rotr(s[b] ^ s[c], 12);
  s[a] = (s[a] + s[b] + y) | 0;
  s[d] = rotr(s[d] ^ s[a], 8);
  s[c] = (s[c] + s[d]) | 0;
  s[b] = rotr(s[b] ^ s[c], 7);
}

/** Compressão: devolve os 8 primeiros words (o novo "chaining value"). */
function comprimir(cv: Uint32Array, m: Uint32Array, contador: number, tamanho: number, flags: number): Uint32Array {
  const s = new Uint32Array(16);
  s.set(cv, 0);
  s.set(IV.subarray(0, 4), 8);
  s[12] = contador >>> 0;
  s[13] = Math.floor(contador / 0x100000000) >>> 0;
  s[14] = tamanho;
  s[15] = flags;
  let msg = m;
  for (let r = 0; r < 7; r++) {
    g(s, 0, 4, 8, 12, msg[0], msg[1]);
    g(s, 1, 5, 9, 13, msg[2], msg[3]);
    g(s, 2, 6, 10, 14, msg[4], msg[5]);
    g(s, 3, 7, 11, 15, msg[6], msg[7]);
    g(s, 0, 5, 10, 15, msg[8], msg[9]);
    g(s, 1, 6, 11, 12, msg[10], msg[11]);
    g(s, 2, 7, 8, 13, msg[12], msg[13]);
    g(s, 3, 4, 9, 14, msg[14], msg[15]);
    if (r < 6) {
      const p = new Uint32Array(16);
      for (let i = 0; i < 16; i++) p[i] = msg[PERM[i]];
      msg = p;
    }
  }
  const out = new Uint32Array(8);
  for (let i = 0; i < 8; i++) out[i] = s[i] ^ s[i + 8];
  return out;
}

function words(bytes: Uint8Array, inicio: number, fim: number): Uint32Array {
  const w = new Uint32Array(16);
  for (let i = inicio, j = 0; i < fim; i++, j++) w[j >> 2] |= bytes[i] << (8 * (j & 3));
  return w;
}

/** Chaining value de um chunk (até 1024 bytes); `raiz` marca o último bloco quando o arquivo é um chunk só. */
function chunk(dados: Uint8Array, inicio: number, fim: number, indice: number, raiz: boolean): Uint32Array {
  let cv: Uint32Array = IV;
  const blocos = Math.max(1, Math.ceil((fim - inicio) / BLOCK));
  for (let b = 0; b < blocos; b++) {
    const ini = inicio + b * BLOCK;
    const fi = Math.min(fim, ini + BLOCK);
    let flags = 0;
    if (b === 0) flags |= CHUNK_START;
    if (b === blocos - 1) flags |= CHUNK_END | (raiz ? ROOT : 0);
    cv = comprimir(cv, words(dados, ini, fi), indice, fi - ini, flags);
  }
  return cv;
}

function pai(esq: Uint32Array, dir: Uint32Array, raiz: boolean): Uint32Array {
  const m = new Uint32Array(16);
  m.set(esq, 0);
  m.set(dir, 8);
  return comprimir(IV, m, 0, BLOCK, PARENT | (raiz ? ROOT : 0));
}

/** BLAKE3 de 32 bytes, em hex minúsculo. */
export function blake3Hex(dados: Uint8Array): string {
  const n = Math.max(1, Math.ceil(dados.length / CHUNK));
  let raiz: Uint32Array;
  if (n === 1) raiz = chunk(dados, 0, dados.length, 0, true);
  else {
    // Árvore como na referência: pilha de subárvores completas, juntando quando o total de chunks é par.
    const pilha: Uint32Array[] = [];
    for (let i = 0; i < n - 1; i++) {
      let cv = chunk(dados, i * CHUNK, (i + 1) * CHUNK, i, false);
      let total = i + 1;
      while ((total & 1) === 0) {
        cv = pai(pilha.pop()!, cv, false);
        total >>= 1;
      }
      pilha.push(cv);
    }
    let cv = chunk(dados, (n - 1) * CHUNK, dados.length, n - 1, false);
    while (pilha.length) cv = pai(pilha.pop()!, cv, pilha.length === 0);
    raiz = cv;
  }
  let hex = "";
  for (const w of raiz) for (let k = 0; k < 4; k++) hex += ((w >>> (8 * k)) & 0xff).toString(16).padStart(2, "0");
  return hex;
}
