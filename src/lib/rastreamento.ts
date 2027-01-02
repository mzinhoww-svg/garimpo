import "server-only";

import { db } from "@/lib/db";

/**
 * Rastreamento das prévias: um script pequeno vai dentro do HTML da prévia e avisa quando a pessoa
 * abriu, onde clicou (para o mapa de calor), até onde rolou e quanto tempo ficou.
 * Usa sendBeacon com text/plain: não precisa de CORS prévio e funciona na origem "null" do sandbox.
 */

export type TipoEvento = "ABRIU" | "CLIQUE" | "ROLAGEM" | "SAIU";

/** O script, já com o endereço de onde mandar. Sem cookies, sem nada que identifique a pessoa. */
export function scriptRastreio(destino: string, origem: "painel" | "cloudflare") {
  const cfg = JSON.stringify({ d: destino, o: origem });
  return `<script>(function(){try{var C=${cfg.replace(/</g, "\\u003c")};var s=Math.random().toString(36).slice(2,12)+Date.now().toString(36);var t0=Date.now(),max=0,fim=false;var w=window.innerWidth;var ap=w<640?"celular":w<1024?"tablet":"computador";
function env(e){e.s=s;e.ap=ap;e.o=C.o;var b=JSON.stringify(e);try{if(navigator.sendBeacon&&navigator.sendBeacon(C.d,new Blob([b],{type:"text/plain"})))return}catch(_){}try{fetch(C.d,{method:"POST",body:b,mode:"no-cors",keepalive:true,headers:{"content-type":"text/plain"}})}catch(_){}}
env({t:"ABRIU",l:w});
document.addEventListener("click",function(ev){var d=document.documentElement,lg=Math.max(d.scrollWidth,d.clientWidth)||1;var el=ev.target&&ev.target.closest?ev.target.closest("a,button,[role=button],input,summary"):null;var tg=ev.target,fonte=el||(tg&&tg.children&&tg.children.length===0?tg:null);var tx=fonte?((fonte.innerText||fonte.getAttribute("aria-label")||"").trim().replace(/\\s+/g," ").slice(0,80)):"";env({t:"CLIQUE",x:Math.round(ev.pageX/lg*10000)/100,y:Math.round(ev.pageY),l:window.innerWidth,a:tx,h:el&&el.getAttribute("href")||null})},true);
function rol(){var d=document.documentElement,h=Math.max(d.scrollHeight,1);var p=Math.min(100,Math.round((window.scrollY+window.innerHeight)/h*100));if(p>max)max=p}
window.addEventListener("scroll",rol,{passive:true});rol();
function sair(){if(fim)return;fim=true;env({t:"ROLAGEM",v:max});env({t:"SAIU",v:Math.round((Date.now()-t0)/1000)})}
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden")sair();else fim=false});window.addEventListener("pagehide",sair)}catch(_){}})();</script>`;
}

/** Põe o script antes do </body> (ou no fim, se o modelo não tiver </body>). */
export function comRastreio(html: string, script: string) {
  return /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${script}</body>`) : html + script;
}

const TIPOS = new Set<TipoEvento>(["ABRIU", "CLIQUE", "ROLAGEM", "SAIU"]);
const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null);
const txt = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);

/** Guarda um evento vindo da prévia. Ignora lixo e limita o volume por visita. */
export async function guardarEvento(slug: string, corpo: unknown) {
  const e = (corpo ?? {}) as Record<string, unknown>;
  const tipo = String(e.t ?? "") as TipoEvento;
  const sessao = txt(e.s, 40);
  if (!TIPOS.has(tipo) || !sessao || !/^[a-z0-9]+$/i.test(sessao)) return false;
  const p = await db.previa.findUnique({ where: { slug }, select: { id: true, status: true, expiraEm: true } });
  if (!p || p.status === "DESCARTADA" || p.expiraEm < new Date()) return false;
  if ((await db.eventoPrevia.count({ where: { sessao } })) >= 400) return false;
  // Rolagem e saída: um por visita (o último vale).
  if (tipo === "ROLAGEM" || tipo === "SAIU") await db.eventoPrevia.deleteMany({ where: { sessao, tipo } });
  await db.eventoPrevia.create({
    data: {
      previaId: p.id,
      sessao,
      tipo,
      x: tipo === "CLIQUE" ? num(e.x, 0, 100) : null,
      y: tipo === "CLIQUE" ? num(e.y, 0, 200_000) : null,
      largura: num(e.l, 200, 8000) === null ? null : Math.round(num(e.l, 200, 8000)!),
      alvo: tipo === "CLIQUE" ? txt(e.a, 80) : null,
      href: tipo === "CLIQUE" ? txt(e.h, 300) : null,
      valor: tipo === "ROLAGEM" ? num(e.v, 0, 100) : tipo === "SAIU" ? num(e.v, 0, 86_400) : null,
      aparelho: ["celular", "tablet", "computador"].includes(String(e.ap)) ? String(e.ap) : null,
      origem: e.o === "cloudflare" ? "cloudflare" : "painel",
    },
  });
  return true;
}

/** Que tipo de link a pessoa clicou: o que mais importa para quem vende. */
export function tipoDoLink(href: string | null) {
  if (!href) return null;
  const h = href.toLowerCase();
  if (h.includes("wa.me") || h.includes("whatsapp")) return "WhatsApp";
  if (h.startsWith("tel:")) return "Telefone";
  if (h.startsWith("mailto:")) return "E-mail";
  if (h.includes("instagram.com")) return "Instagram";
  if (h.includes("maps.google") || h.includes("google.com/maps") || h.includes("goo.gl/maps")) return "Mapa";
  if (h.startsWith("#")) return "Âncora";
  return "Link";
}

export type ResumoRastreio = {
  previaId: string;
  visitas: number;
  cliques: number;
  contatos: number;
  rolagemMedia: number | null;
  tempoMedio: number | null;
  ultimo: Date | null;
};

/** Números por prévia: visitas (sessões), cliques, cliques que viram contato, rolagem e tempo médios. */
export async function resumoPorPrevia(ids?: string[]): Promise<Map<string, ResumoRastreio>> {
  const onde = ids ? { previaId: { in: ids } } : {};
  const [abriu, cliques, contatos, rolagem, tempo, ultimo] = await Promise.all([
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...onde, tipo: "ABRIU" }, _count: { _all: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...onde, tipo: "CLIQUE" }, _count: { _all: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...onde, tipo: "CLIQUE", OR: [{ href: { contains: "wa.me" } }, { href: { contains: "whatsapp" } }, { href: { startsWith: "tel:" } }, { href: { startsWith: "mailto:" } }] }, _count: { _all: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...onde, tipo: "ROLAGEM" }, _avg: { valor: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: { ...onde, tipo: "SAIU" }, _avg: { valor: true } }),
    db.eventoPrevia.groupBy({ by: ["previaId"], where: onde, _max: { criadoEm: true } }),
  ]);
  const m = new Map<string, ResumoRastreio>();
  const pegar = (id: string) => {
    if (!m.has(id)) m.set(id, { previaId: id, visitas: 0, cliques: 0, contatos: 0, rolagemMedia: null, tempoMedio: null, ultimo: null });
    return m.get(id)!;
  };
  for (const r of abriu) pegar(r.previaId).visitas = r._count._all;
  for (const r of cliques) pegar(r.previaId).cliques = r._count._all;
  for (const r of contatos) pegar(r.previaId).contatos = r._count._all;
  for (const r of rolagem) pegar(r.previaId).rolagemMedia = r._avg.valor === null ? null : Math.round(r._avg.valor);
  for (const r of tempo) pegar(r.previaId).tempoMedio = r._avg.valor === null ? null : Math.round(r._avg.valor);
  for (const r of ultimo) pegar(r.previaId).ultimo = r._max.criadoEm;
  return m;
}
