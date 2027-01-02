export type ClassificacaoSite =
  | { tipo: "nenhum"; url: null; rotulo: "sem site"; exibicao: null }
  | { tipo: "social"; url: string; rotulo: string; exibicao: string }
  | { tipo: "proprio"; url: string; rotulo: string; exibicao: string };

const REDES: Array<{ teste: RegExp; nome: string }> = [
  { teste: /(^|\.)instagram\.com$/i, nome: "Instagram" },
  { teste: /(^|\.)(wa\.me|whatsapp\.com)$/i, nome: "WhatsApp" },
  { teste: /(^|\.)(facebook\.com|fb\.com|fb\.me|m\.facebook\.com)$/i, nome: "Facebook" },
  { teste: /(^|\.)linktr\.ee$/i, nome: "Linktree" },
  { teste: /(^|\.)(bio\.link|beacons\.ai|carrd\.co|taplink\.cc|linkr\.bio|campsite\.bio|lnk\.bio|msha\.ke|allmylinks\.com|linksinsta\.me|linkbio\.co|linkme\.bio|instabio\.cc)$/i, nome: "link na bio" },
  { teste: /(^|\.)(bit\.ly|tinyurl\.com|cutt\.ly|shorturl\.at|goo\.gl|t\.co)$/i, nome: "link curto" },
  { teste: /(^|\.)tiktok\.com$/i, nome: "TikTok" },
  { teste: /(^|\.)(youtube\.com|youtu\.be)$/i, nome: "YouTube" },
  { teste: /(^|\.)(ifood\.com\.br|anota\.ai|cardapio\.ai|goomer\.app|menudino\.com|ola\.click|pedir\.to)$/i, nome: "cardápio" },
  { teste: /(^|\.)(booksy\.com|trinks\.com|fresha\.com|avec\.app|agenda\.app|calendly\.com|bestbarbers\.app|appbarber\.com\.br|greenbarber\.com\.br|simplesagenda\.com\.br)$/i, nome: "agenda" },
  { teste: /(^|\.)(canva\.site|sites\.google\.com|business\.site|wixsite\.com|wordpress\.com|blogspot\.com)$/i, nome: "página grátis" },
];

function normalizarUrl(bruto: string | null | undefined): URL | null {
  const limpo = (bruto ?? "").trim();
  if (!limpo) return null;
  const candidato = /^https?:\/\//i.test(limpo) ? limpo : /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(limpo) ? `https://${limpo}` : null;
  if (!candidato) return null;
  try {
    const u = new URL(candidato);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u;
  } catch {
    return null;
  }
}

export function classificarSite(site: string | null | undefined): ClassificacaoSite {
  const u = normalizarUrl(site);
  if (!u) return { tipo: "nenhum", url: null, rotulo: "sem site", exibicao: null };

  const host = u.hostname.replace(/^www\./i, "");
  const caminho = u.pathname.replace(/\/+$/, "");
  const exibicao = caminho && caminho !== "/" ? `${host}${caminho}`.slice(0, 38) : host;

  const rede = REDES.find((r) => r.teste.test(host));
  if (rede) {
    return { tipo: "social", url: u.href, rotulo: `só ${rede.nome}`, exibicao };
  }
  return { tipo: "proprio", url: u.href, rotulo: host, exibicao };
}

export function temSiteProprio(site: string | null | undefined): boolean {
  return classificarSite(site).tipo === "proprio";
}
