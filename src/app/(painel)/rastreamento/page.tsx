import { ExternalLink, MousePointerClick } from "lucide-react";
import Link from "next/link";

import { MapaCalor } from "@/components/mapa-calor";
import { Avatar, quando, Vazio } from "@/components/ui";
import { enderecoPublico } from "@/lib/config";
import { db } from "@/lib/db";
import { renderizarPrevia } from "@/lib/previas";
import { resumoPorPrevia, tipoDoLink } from "@/lib/rastreamento";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Rastreamento" };

function tempo(s: number | null | undefined) {
  if (s === null || s === undefined) return "—";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return `${m}min${s % 60 ? ` ${s % 60}s` : ""}`;
}

export default async function Rastreamento({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await exigirUsuario();
  const { p: escolhida } = await searchParams;
  const previas = await db.previa.findMany({
    where: { status: { not: "DESCARTADA" } },
    orderBy: { criadoEm: "desc" },
    take: 200,
    select: { id: true, slug: true, status: true, expiraEm: true, linkPublico: true, criadoEm: true, negocio: { select: { id: true, nome: true, cidade: true } } },
  });
  const resumo = await resumoPorPrevia(previas.map((p) => p.id));
  // As mais quentes primeiro: quem foi pro contato, depois quem clicou, depois a mais recente.
  const ordem = [...previas].sort((a, b) => {
    const ra = resumo.get(a.id);
    const rb = resumo.get(b.id);
    return (rb?.contatos ?? 0) - (ra?.contatos ?? 0) || (rb?.cliques ?? 0) - (ra?.cliques ?? 0) || (rb?.ultimo?.getTime() ?? 0) - (ra?.ultimo?.getTime() ?? 0) || b.criadoEm.getTime() - a.criadoEm.getTime();
  });
  const sel = ordem.find((p) => p.id === escolhida) ?? ordem[0];

  const total = [...resumo.values()].reduce((t, r) => ({ visitas: t.visitas + r.visitas, cliques: t.cliques + r.cliques, contatos: t.contatos + r.contatos, abertas: t.abertas + (r.visitas ? 1 : 0) }), { visitas: 0, cliques: 0, contatos: 0, abertas: 0 });
  const tempos = [...resumo.values()].filter((r) => r.tempoMedio !== null);
  const tempoGeral = tempos.length ? Math.round(tempos.reduce((t, r) => t + (r.tempoMedio ?? 0), 0) / tempos.length) : null;

  const [cliques, eventos, html, base] = sel
    ? await Promise.all([
        db.eventoPrevia.findMany({ where: { previaId: sel.id, tipo: "CLIQUE" }, orderBy: { criadoEm: "desc" }, take: 3000, select: { x: true, y: true, largura: true, alvo: true, href: true } }),
        db.eventoPrevia.findMany({ where: { previaId: sel.id }, orderBy: { criadoEm: "desc" }, take: 600, select: { sessao: true, tipo: true, valor: true, aparelho: true, origem: true, criadoEm: true, href: true } }),
        renderizarPrevia(sel.slug, false),
        enderecoPublico(),
      ])
    : [[], [], null, ""];

  // Onde clicaram (agrupado pelo texto/link).
  const alvos = new Map<string, { texto: string; href: string | null; n: number }>();
  for (const c of cliques) {
    const chave = `${c.alvo ?? ""}|${c.href ?? ""}`;
    const a = alvos.get(chave) ?? { texto: c.alvo || "(área sem link)", href: c.href, n: 0 };
    a.n++;
    alvos.set(chave, a);
  }
  const topo = [...alvos.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  const maxAlvo = Math.max(1, ...topo.map((t) => t.n));

  // Cada visita (sessão) numa linha.
  const visitas = new Map<string, { inicio: Date; aparelho: string | null; origem: string | null; tempo: number | null; rolagem: number | null; cliques: number; contato: boolean }>();
  for (const e of [...eventos].reverse()) {
    const v = visitas.get(e.sessao) ?? { inicio: e.criadoEm, aparelho: e.aparelho, origem: e.origem, tempo: null, rolagem: null, cliques: 0, contato: false };
    if (e.tipo === "SAIU") v.tempo = e.valor;
    if (e.tipo === "ROLAGEM") v.rolagem = e.valor;
    if (e.tipo === "CLIQUE") {
      v.cliques++;
      const t = tipoDoLink(e.href);
      if (t === "WhatsApp" || t === "Telefone" || t === "E-mail") v.contato = true;
    }
    visitas.set(e.sessao, v);
  }
  const listaVisitas = [...visitas.values()].sort((a, b) => b.inicio.getTime() - a.inicio.getTime()).slice(0, 12);
  const r = sel ? resumo.get(sel.id) : undefined;
  const link = sel ? sel.linkPublico || `${base}/p/${sel.slug}` : "";

  const kpis = [
    { rotulo: "Visitas nas prévias", valor: total.visitas.toLocaleString("pt-BR"), dica: `${total.abertas} de ${previas.length} prévias abertas` },
    { rotulo: "Cliques", valor: total.cliques.toLocaleString("pt-BR"), dica: total.visitas ? `${(total.cliques / total.visitas).toFixed(1).replace(".", ",")} por visita` : "ninguém abriu ainda" },
    { rotulo: "Foram pro contato", valor: total.contatos.toLocaleString("pt-BR"), dica: "WhatsApp, telefone ou e-mail", quente: total.contatos > 0 },
    { rotulo: "Tempo médio", valor: tempo(tempoGeral), dica: "na página, por visita" },
  ];

  return (
    <>
      <p className="mb-6 max-w-[72ch] text-[15px] text-tinta-3">
        Quem abriu cada prévia, onde clicou e até onde rolou. O mapa de calor mostra a prévia de verdade com os cliques por cima. Sua própria visita (logado no painel) não conta.
      </p>

      <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.rotulo} className={`caixa p-5 ${k.quente ? "border-acao/40 bg-acao-suave/40" : ""}`}>
            <p className="text-[13px] text-tinta-3">{k.rotulo}</p>
            <p className="tabular-nums mt-2 text-[34px] font-light leading-none tracking-[-0.03em]">{k.valor}</p>
            <p className="mt-2 truncate text-[12px] text-tinta-3">{k.dica}</p>
          </div>
        ))}
      </section>

      {!sel ? (
        <Vazio icone="cursor" titulo="Nenhuma prévia ainda" texto="Gere uma prévia para um negócio: quando a pessoa abrir, os cliques aparecem aqui." acao={<Link href="/previas" className="btn btn-acao">Abrir Prévias e modelos</Link>} />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
          {/* Lista de prévias */}
          <nav aria-label="Prévias" className="caixa flex max-h-[720px] flex-col self-start overflow-hidden xl:sticky xl:top-6">
            <p className="border-b border-linha px-5 py-4 text-[13px] font-semibold text-tinta-2">
              Prévias <span className="tabular-nums text-tinta-3">{previas.length}</span>
            </p>
            <ul className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
              {ordem.map((p) => {
                const rr = resumo.get(p.id);
                const ativa = p.id === sel.id;
                return (
                  <li key={p.id}>
                    <Link
                      href={`/rastreamento?p=${p.id}`}
                      scroll={false}
                      aria-current={ativa ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-[12px] px-3 py-2.5 transition-colors ${ativa ? "bg-tinta text-fundo" : "hover:bg-rebaixo"}`}
                    >
                      <Avatar nome={p.negocio.nome} tamanho={34} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold">{p.negocio.nome}</span>
                        <span className={`block truncate text-[12px] ${ativa ? "text-fundo/65" : "text-tinta-3"}`}>{rr?.ultimo ? `aberta ${quando(rr.ultimo)}` : "ainda não abriram"}</span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`tabular-nums text-[13px] font-semibold ${ativa ? "" : "text-tinta-2"}`}>{rr?.visitas ?? 0} <span className="font-normal opacity-60">vis.</span></span>
                        {rr?.contatos ? <span className="rounded-full bg-ok px-1.5 text-[10px] font-semibold leading-[16px] text-white">contato</span> : rr?.cliques ? <span className="tabular-nums text-[11px] opacity-60">{rr.cliques} cliques</span> : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Detalhe */}
          <div className="min-w-0 space-y-5">
            <section className="caixa p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold uppercase tracking-wider text-tinta-3">{sel.linkPublico ? "No Cloudflare Pages" : "No painel"}</p>
                  <h2 className="mt-1 truncate text-[22px]">{sel.negocio.nome}</h2>
                  <a href={link} target="_blank" rel="noreferrer" className="link mt-1 inline-flex max-w-full items-center gap-1 truncate text-[13px]">
                    <span className="truncate">{link.replace(/^https?:\/\//, "")}</span> <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
                <Link href={`/negocios/${sel.negocio.id}`} className="btn btn-linha btn-sm">
                  Abrir negócio
                </Link>
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ["Visitas", String(r?.visitas ?? 0)],
                  ["Cliques", String(r?.cliques ?? 0)],
                  ["Rolagem média", r?.rolagemMedia === null || r?.rolagemMedia === undefined ? "—" : `${r.rolagemMedia}%`],
                  ["Tempo médio", tempo(r?.tempoMedio)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-[12px] bg-rebaixo/60 px-4 py-3">
                    <dt className="text-[12px] text-tinta-3">{k}</dt>
                    <dd className="tabular-nums mt-0.5 text-[20px] font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="caixa p-5 sm:p-6">
              <h3 className="mb-4 flex items-center gap-2 text-[17px]">
                <MousePointerClick className="h-4 w-4 text-tinta-3" /> Mapa de calor
              </h3>
              {typeof html === "string" ? (
                <MapaCalor html={html} cliques={cliques.map((c) => ({ x: c.x ?? 0, y: c.y ?? 0, largura: c.largura }))} />
              ) : (
                <p className="text-[14px] text-tinta-3">Esta prévia expirou: os números ficam, mas a página não está mais no ar para desenhar o calor.</p>
              )}
              {!cliques.length && <p className="mt-3 text-[13px] text-tinta-3">Ninguém clicou ainda. Quando clicarem, as manchas aparecem por cima da prévia.</p>}
            </section>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="caixa p-5 sm:p-6">
                <h3 className="text-[17px]">Onde clicaram</h3>
                {topo.length ? (
                  <ul className="mt-4 space-y-2.5">
                    {topo.map((t) => {
                      const tipo = tipoDoLink(t.href);
                      return (
                        <li key={`${t.texto}|${t.href}`}>
                          <div className="flex items-center justify-between gap-3 text-[13px]">
                            <span className="min-w-0 truncate">
                              {t.texto}
                              {tipo && <span className={`ml-2 rounded-full px-1.5 py-px text-[11px] font-semibold ${tipo === "WhatsApp" || tipo === "Telefone" || tipo === "E-mail" ? "bg-ok-suave text-ok" : "bg-rebaixo text-tinta-3"}`}>{tipo}</span>}
                            </span>
                            <span className="tabular-nums shrink-0 text-tinta-2">{t.n}</span>
                          </div>
                          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-rebaixo">
                            <span className="block h-full rounded-full bg-acao" style={{ width: `${(t.n / maxAlvo) * 100}%` }} />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-3 text-[13px] text-tinta-3">Sem cliques ainda.</p>
                )}
              </section>

              <section className="caixa p-5 sm:p-6">
                <h3 className="text-[17px]">Visitas</h3>
                {listaVisitas.length ? (
                  <ol className="mt-4 divide-y divide-linha">
                    {listaVisitas.map((v, i) => (
                      <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-[13px]">
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {quando(v.inicio)} · {v.aparelho ?? "aparelho?"}
                          </span>
                          <span className="block text-[12px] text-tinta-3">
                            {tempo(v.tempo)} na página · rolou {v.rolagem ?? 0}% · {v.cliques} {v.cliques === 1 ? "clique" : "cliques"}
                            {v.origem === "cloudflare" ? " · Cloudflare" : ""}
                          </span>
                        </span>
                        {v.contato && <span className="shrink-0 rounded-full bg-ok px-2 text-[11px] font-semibold leading-[20px] text-white">foi pro contato</span>}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-3 text-[13px] text-tinta-3">Ninguém abriu ainda. Mande o link: a visita aparece aqui na hora.</p>
                )}
              </section>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
