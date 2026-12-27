/** Endereço da prévia no Cloudflare Pages: <branch>.<projeto>.pages.dev. Puro, para os testes. */

const MAXIMO = 28;
const limpar = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");

/** Nome de branch que vira subdomínio, até 28 letras. O corte guarda o fim do slug, que é o que separa nomes parecidos. */
export function branchDoSlug(slug: string): string {
  const s = limpar(slug);
  if (s.length <= MAXIMO) return s || "previa";
  const fim = s.slice(s.lastIndexOf("-") + 1).slice(-10);
  return `${s.slice(0, MAXIMO - fim.length - 1).replace(/-+$/g, "")}-${fim}`;
}

/** As fotos dos modelos ficam no painel: fora dele, "/modelos/…" precisa do endereço completo. */
export const comFotosDoPainel = (html: string, base: string) => (base ? html.replace(/(["'(,\s])\/modelos\//g, `$1${base}/modelos/`) : html);

/** O branch de um endereço já publicado ("https://loja-ab1.previas.pages.dev" → "loja-ab1"). */
export const branchDoLink = (link: string) => /^https:\/\/([^./]+)\./.exec(link)?.[1] ?? null;
