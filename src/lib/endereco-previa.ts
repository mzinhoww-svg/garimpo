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

/** Arquivos do Estúdio (fotos e fontes) que a página usa, em caminhos a partir de "/". */
export const arquivosDoEstudio = (html: string) => [...new Set([...html.matchAll(/\/modelos\/estudio\/(?:fontes\/)?[a-z0-9-]+\.(?:webp|jpg|woff2)/g)].map((m) => m[0]))];

/** Como comFotosDoPainel, mas os arquivos que vão junto com a página ficam no endereço dela. A imagem do link (og:image) precisa do endereço completo. */
export const comFotosJunto = (html: string, base: string, junto: string[]) => {
  const vao = new Set(junto);
  const completo = html.replace(/(property="og:image" content=")(\/modelos\/)/, `$1${base}$2`);
  return base ? completo.replace(/(["'(,\s])(\/modelos\/[^"'),\s]+)/g, (tudo, antes: string, caminho: string) => (vao.has(caminho) ? tudo : `${antes}${base}${caminho}`)) : completo;
};

/** O branch de um endereço já publicado ("https://loja-ab1.previas.pages.dev" → "loja-ab1"). */
export const branchDoLink = (link: string) => /^https:\/\/([^./]+)\./.exec(link)?.[1] ?? null;
