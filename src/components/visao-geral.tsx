import { ArrowUpRight, MessagesSquare, MousePointerClick, Plus, Star } from "lucide-react";
import Link from "next/link";

import { Icone } from "@/components/icones";
import { Avatar, quando, Vazio } from "@/components/ui";
import { resumoIntegracoes } from "@/lib/config";
import { db } from "@/lib/db";
import { AGENTES, brl, ETAPAS, NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { numerosDaSemana } from "@/lib/negocios";
import { resumoPorPrevia } from "@/lib/rastreamento";

function saudacao() {
  const h = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: process.env.TZ_NEGOCIO || "America/Sao_Paulo" }).format(new Date()));
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

const SEMANA = 7 * 86_400_000;
const sel = { id: true, nome: true, cidade: true, etapa: true, etapaEm: true, criadoEm: true, nota: true, avaliacoes: true, valorFechado: true } as const;

const ABAS = [
  { id: "responderam", nome: "Responderam" },
  { id: "abriram", nome: "Abriram a prévia" },
  { id: "prontas", nome: "Prévia pronta" },
  { id: "todos", nome: "Todos" },
] as const;
type Aba = (typeof ABAS)[number]["id"];

/** Número com o símbolo pequeno na frente, como no resto do painel. */
function Valor({ centavos, className = "" }: { centavos: number; className?: string }) {
  const [, resto] = brl(centavos).split(/\s/);
  return (
    <span className={`tabular-nums whitespace-nowrap ${className}`}>
      <span className="mr-1 align-[0.35em] text-[0.42em] font-medium opacity-55">R$</span>
      {resto ?? brl(centavos)}
    </span>
  );
}

/** O conteúdo da Visão geral (separado da sessão para dar para testar a tela sozinha). */
export async function PainelVisaoGeral({ nome, aba: abaPedida, n: negocioPedido }: { nome: string; aba?: string; n?: string }) {
  const sp = { aba: abaPedida, n: negocioPedido };
  const desde = new Date(Date.now() - SEMANA);
  const ativos = { etapa: { notIn: ["DESCARTADO"] } };

  const [n, resumo, porEtapa, pendentes, fechados, abriuSemana, contatoSemana, feed, total] = await Promise.all([
    numerosDaSemana(),
    resumoIntegracoes(),
    db.negocio.groupBy({ by: ["etapa"], _count: { _all: true } }),
    db.cobranca.aggregate({ where: { status: { in: ["ABERTA", "PENDENTE"] }, expiraEm: { gt: new Date() } }, _sum: { valor: true }, _count: { _all: true } }),
    db.negocio.findMany({ where: { etapa: "FECHADO", etapaEm: { not: null } }, select: { criadoEm: true, etapaEm: true }, take: 300, orderBy: { etapaEm: "desc" } }),
    db.eventoPrevia.count({ where: { tipo: "ABRIU", criadoEm: { gte: desde } } }),
    db.eventoPrevia.count({ where: { tipo: "CLIQUE", criadoEm: { gte: desde }, OR: [{ href: { contains: "wa.me" } }, { href: { contains: "whatsapp" } }, { href: { startsWith: "tel:" } }, { href: { startsWith: "mailto:" } }] } }),
    db.evento.findMany({ orderBy: { criadoEm: "desc" }, take: 6, include: { negocio: { select: { id: true, nome: true } } } }),
    db.negocio.count(),
  ]);
  const conta = Object.fromEntries(porEtapa.map((e) => [e.etapa, e._count._all])) as Partial<Record<Etapa, number>>;
  const etapasVivas = ETAPAS.filter((e) => e.id !== "DESCARTADO");
  const rostos = await Promise.all(etapasVivas.map((e) => db.negocio.findMany({ where: { etapa: e.id }, orderBy: { etapaEm: "desc" }, take: 4, select: { id: true, nome: true } })));
  const naEsteira = etapasVivas.filter((e) => e.id !== "FECHADO").reduce((t, e) => t + (conta[e.id] ?? 0), 0);
  const maxEtapa = Math.max(1, ...etapasVivas.map((e) => conta[e.id] ?? 0));
  const dias = fechados.length ? Math.round(fechados.reduce((t, f) => t + (f.etapaEm!.getTime() - f.criadoEm.getTime()), 0) / fechados.length / 86_400_000) : null;

  // Abas do painel escuro
  const [responderam, abriram, prontas, todos] = await Promise.all([
    db.negocio.findMany({ where: { etapa: "RESPONDEU" }, orderBy: { etapaEm: "desc" }, take: 6, select: sel }),
    db.negocio.findMany({ where: { ...ativos, previas: { some: { eventos: { some: { tipo: "ABRIU" } } } } }, orderBy: { atualizadoEm: "desc" }, take: 6, select: sel }),
    db.negocio.findMany({ where: { etapa: "PREVIA_PRONTA" }, orderBy: { etapaEm: "asc" }, take: 6, select: sel }),
    db.negocio.findMany({ where: ativos, orderBy: { atualizadoEm: "desc" }, take: 6, select: sel }),
  ]);
  const listas: Record<Aba, typeof todos> = { responderam, abriram, prontas, todos };
  const qtd: Record<Aba, number> = { responderam: conta.RESPONDEU ?? 0, abriram: abriram.length, prontas: conta.PREVIA_PRONTA ?? 0, todos: total - (conta.DESCARTADO ?? 0) };
  const aba: Aba = ABAS.some((a) => a.id === sp.aba) ? (sp.aba as Aba) : (ABAS.find((a) => listas[a.id].length)?.id ?? "todos");
  const lista = listas[aba];
  const atual = lista.find((x) => x.id === sp.n) ?? lista[0];

  const detalhe = atual
    ? await db.negocio.findUnique({
        where: { id: atual.id },
        select: {
          ...sel,
          categoria: true,
          whatsapp: true,
          site: true,
          previas: { where: { status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1, select: { id: true, slug: true, linkPublico: true, visitas: true } },
          eventos: { orderBy: { criadoEm: "desc" }, take: 1, select: { texto: true, criadoEm: true } },
        },
      })
    : null;
  const previa = detalhe?.previas[0];
  const rastro = previa ? (await resumoPorPrevia([previa.id])).get(previa.id) : undefined;

  const faltando = (["checkout", "whatsapp", "rastro", "email"] as const).filter((g) => !resumo[g]?.ativo);
  const { atual: a, anterior: b } = n;
  const difReceita = a.receita - b.receita;
  const primeiroNome = nome.split(" ")[0].toLowerCase().replace(/^./, (c) => c.toUpperCase());

  const azulejos = [
    { rotulo: "Prévias abertas", valor: abriuSemana, href: "/rastreamento" },
    { rotulo: "Foram pro contato", valor: contatoSemana, href: "/rastreamento", destaque: true },
    { rotulo: "Responderam", valor: a.responderam, href: "/conversas?f=responderam" },
  ];

  return (
    <>
      {/* Abertura curta: o nome da tela já está no topo */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-[15px] text-tinta-3">
          <b className="font-semibold text-tinta">
            {saudacao()}, {primeiroNome}.
          </b>{" "}
          {total ? (
            <>
              Esta semana entraram <b className="font-semibold text-tinta">{a.encontrados}</b> {a.encontrados === 1 ? "negócio" : "negócios"} e {a.fechados ? <b className="font-semibold text-ok">{brl(a.receita)}</b> : "nenhum fechamento ainda"}
              {a.fechados ? " fechados." : "."}
            </>
          ) : (
            "A esteira está vazia. Bora achar os primeiros negócios."
          )}
        </p>
        <div className="flex items-center gap-2">
          <Link href="/rastreamento" className="btn btn-linha">
            <MousePointerClick className="h-4 w-4" /> Rastreamento
          </Link>
          <Link href="/rastro" className="btn btn-acao">
            <Icone nome="rastro" /> Buscar negócios
          </Link>
        </div>
      </div>

      {faltando.length > 0 && (
        <Link href={`/conexoes?g=${faltando[0]}`} className="mb-5 flex items-center gap-3 rounded-[14px] border border-alerta/30 bg-alerta-suave px-4 py-3 text-[13px] text-alerta">
          <Icone nome="conexoes" className="h-4 w-4" />
          Falta ligar {faltando.map((g) => ({ checkout: "Checkout", whatsapp: "WhatsApp", rastro: "Rastro", email: "E-mail" })[g]).join(", ")}.
          <span className="ml-auto font-semibold">Ligar →</span>
        </Link>
      )}

      {/* Linha de cima: números + caminho das etapas | faturado + azulejos */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className="caixa flex flex-col p-6 sm:p-7">
          <dl className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <div>
              <dt className="text-[13px] text-tinta-3">Na esteira</dt>
              <dd className="tabular-nums mt-1.5 text-[38px] font-light leading-none tracking-[-0.035em]">
                {naEsteira}
                <span className="ml-1.5 text-[14px] font-normal tracking-normal text-tinta-3">negócios</span>
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-tinta-3">A receber</dt>
              <dd className="mt-1.5 text-[38px] font-light leading-none tracking-[-0.035em]">
                <Valor centavos={pendentes._sum.valor ?? 0} />
              </dd>
            </div>
            <div>
              <dt className="text-[13px] text-tinta-3">Tempo até fechar</dt>
              <dd className="tabular-nums mt-1.5 text-[38px] font-light leading-none tracking-[-0.035em]">
                {dias ?? "—"}
                <span className="ml-1.5 text-[14px] font-normal tracking-normal text-tinta-3">{dias === null ? "sem fechamento" : dias === 1 ? "dia" : "dias"}</span>
              </dd>
            </div>
          </dl>

          <div className="-mx-1 mt-auto overflow-x-auto px-1 pt-8">
          <ol className="grid min-w-[520px] grid-cols-5 gap-2.5">
            {etapasVivas.map((e, i) => {
              const v = conta[e.id] ?? 0;
              return (
                <li key={e.id} className="min-w-0">
                  <p className="flex items-baseline justify-between gap-1 text-[12px]">
                    <span className="truncate text-tinta-2">{e.nome}</span>
                    <span className="tabular-nums font-semibold">{v}</span>
                  </p>
                  <span className="mt-2 block h-3 overflow-hidden rounded-full bg-rebaixo">
                    <span className={`block h-full rounded-full ${v ? "listra-ouro" : ""}`} style={{ width: `${v ? Math.max(14, (v / maxEtapa) * 100) : 0}%` }} />
                  </span>
                  <span className="mt-3 flex h-8 items-center">
                    {rostos[i].map((r, k) => (
                      <Link key={r.id} href={`/negocios/${r.id}`} title={r.nome} className="-ml-2 rounded-full ring-2 ring-superficie first:ml-0" style={{ zIndex: 10 - k }}>
                        <Avatar nome={r.nome} tamanho={28} />
                      </Link>
                    ))}
                    {v > rostos[i].length && <span className="tabular-nums -ml-2 grid h-7 min-w-7 place-items-center rounded-full bg-rebaixo px-1.5 text-[11px] font-semibold ring-2 ring-superficie">+{v - rostos[i].length}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          </div>
        </section>

        <section className="caixa flex flex-col p-6 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] text-tinta-3">Faturado na semana</p>
              <p className="mt-1.5 text-[38px] font-light leading-none tracking-[-0.035em]">
                <Valor centavos={a.receita} />
              </p>
            </div>
            <span className={`tabular-nums mt-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold ${difReceita > 0 ? "border-ok/30 text-ok" : difReceita < 0 ? "border-erro/30 text-erro" : "border-linha text-tinta-3"}`}>
              {difReceita === 0 ? "igual à anterior" : `${difReceita > 0 ? "+" : "−"}${brl(Math.abs(difReceita))}`}
            </span>
          </div>
          <div className="mt-5 grid flex-1 grid-cols-3 items-end gap-2">
            {azulejos.map((z) => (
              <Link
                key={z.rotulo}
                href={z.href}
                className={`flex flex-col justify-between rounded-[14px] p-3 transition-transform hover:-translate-y-0.5 ${z.destaque ? "min-h-[100px] bg-[#e3ad35] text-[#1b1f26]" : "min-h-[80px] bg-rebaixo"}`}
              >
                <span className="tabular-nums text-[22px] font-semibold leading-none">{z.valor}</span>
                <span className={`text-[11.5px] leading-tight ${z.destaque ? "font-semibold" : "text-tinta-3"}`}>{z.rotulo}</span>
              </Link>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-[12px] text-tinta-3">últimos 7 dias</span>
            <Link href="/cobrancas" className="btn btn-acao btn-sm rounded-full">
              Cobranças <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>

      {/* Painel escuro: abas por cima, lista à esquerda, detalhe à direita */}
      <section className="relative mt-12">
        <nav aria-label="Filtrar negócios" className="absolute left-1/2 top-0 z-10 flex max-w-[calc(100%-24px)] -translate-x-1/2 -translate-y-1/2 gap-1 overflow-x-auto rounded-full border border-linha bg-superficie p-1.5 shadow-[var(--sombra-alta)]">
          {ABAS.map((x) => (
            <Link
              key={x.id}
              href={`/?aba=${x.id}`}
              scroll={false}
              aria-current={aba === x.id ? "page" : undefined}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition-colors ${aba === x.id ? "bg-[#e3ad35] text-[#1b1f26]" : "text-tinta-2 hover:bg-rebaixo"}`}
            >
              {x.nome}
              <span className={`tabular-nums grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] ${aba === x.id ? "bg-[#1b1f26]/15" : "bg-rebaixo"}`}>{qtd[x.id]}</span>
            </Link>
          ))}
        </nav>

        <div className="painel-noite rounded-[26px] p-3 pt-11 sm:p-4 sm:pt-12">
          {!lista.length ? (
            <div className="px-6 py-14 text-center">
              <p className="text-[17px] font-semibold">Nada nesta aba ainda</p>
              <p className="mt-1 text-[14px]" style={{ color: "var(--pn-tinta-3)" }}>
                {aba === "abriram" ? "Quando alguém abrir uma prévia, aparece aqui." : "Busque negócios no Rastro para começar."}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
              <ul className="space-y-1.5">
                {lista.map((x) => {
                  const ativo = x.id === atual?.id;
                  return (
                    <li key={x.id}>
                      <Link
                        href={`/?aba=${aba}&n=${x.id}`}
                        scroll={false}
                        className="flex items-center gap-3 rounded-[16px] px-3 py-2.5 transition-colors"
                        style={ativo ? { background: "var(--pn-cartao-2)" } : undefined}
                      >
                        <Avatar nome={x.nome} tamanho={38} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-semibold">{x.nome}</span>
                          <span className="block truncate text-[12px]" style={{ color: "var(--pn-tinta-3)" }}>
                            {x.cidade ?? "sem cidade"} · {quando(x.etapaEm ?? x.criadoEm)}
                          </span>
                        </span>
                        <span className="hidden shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline" style={ativo ? { background: "#fff", color: "#17191f" } : { boxShadow: "inset 0 0 0 1px var(--pn-linha)", color: "var(--pn-tinta-3)" }}>
                          {NOME_ETAPA[x.etapa as Etapa] ?? x.etapa}
                        </span>
                        <span className="tabular-nums w-16 shrink-0 text-right text-[14px] font-semibold">
                          {x.valorFechado ? brl(x.valorFechado).replace(/\s/g, " ") : x.nota ? (
                            <span className="inline-flex items-center gap-1">
                              <Star className="h-3.5 w-3.5 fill-[#e3ad35] text-[#e3ad35]" />
                              {x.nota.toFixed(1).replace(".", ",")}
                            </span>
                          ) : (
                            "—"
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              {detalhe && (
                <article className="flex flex-col rounded-[20px] p-4 sm:p-5" style={{ background: "var(--pn-cartao)" }}>
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <p className="text-[12px]" style={{ color: "var(--pn-tinta-3)" }}>
                        Negócio
                      </p>
                      <p className="mt-1 truncate text-[22px] font-semibold tracking-[-0.02em]">{detalhe.nome}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12px]" style={{ color: "var(--pn-tinta-3)" }}>
                        Ramo
                      </p>
                      <p className="mt-1.5 truncate text-[14px] font-medium">{detalhe.categoria ?? "—"}</p>
                    </div>
                    <span className="self-start rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ boxShadow: "inset 0 0 0 1px var(--pn-linha)" }}>
                      {NOME_ETAPA[detalhe.etapa as Etapa] ?? detalhe.etapa}
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { rotulo: "Visitas na prévia", valor: previa ? String(rastro?.visitas ?? previa.visitas) : "—", href: previa ? `/rastreamento?p=${previa.id}` : null },
                      { rotulo: "Cliques", valor: previa ? String(rastro?.cliques ?? 0) : "—", href: previa ? `/rastreamento?p=${previa.id}` : null },
                      { rotulo: "Foi pro contato", valor: previa ? (rastro?.contatos ? `${rastro.contatos}×` : "não") : "—", href: previa ? `/rastreamento?p=${previa.id}` : null },
                    ].map((c) => (
                      <div key={c.rotulo} className="relative flex min-h-[92px] flex-col justify-between rounded-[14px] p-3" style={{ background: "var(--pn-cartao-2)" }}>
                        <span className="tabular-nums text-[22px] font-semibold leading-none">{c.valor}</span>
                        <span className="text-[11.5px]" style={{ color: "var(--pn-tinta-3)" }}>
                          {c.rotulo}
                        </span>
                        {c.href && (
                          <Link href={c.href} className="absolute right-2.5 top-2.5 opacity-60 hover:opacity-100" aria-label={`${c.rotulo}: ver rastreamento`}>
                            <ArrowUpRight className="h-4 w-4" />
                          </Link>
                        )}
                      </div>
                    ))}
                    <Link
                      href={`/negocios/${detalhe.id}`}
                      className="grid min-h-[92px] place-items-center rounded-[14px] border border-dashed text-[12px] transition-colors hover:bg-white/5"
                      style={{ borderColor: "var(--pn-linha)", color: "var(--pn-tinta-3)" }}
                    >
                      <span className="flex flex-col items-center gap-1">
                        <Plus className="h-5 w-5" />
                        {previa ? "Nova prévia" : "Gerar prévia"}
                      </span>
                    </Link>
                  </div>

                  <div className="mt-auto pt-4">
                    <div className="flex flex-wrap items-center gap-3 rounded-[16px] px-4 py-3" style={{ background: "var(--pn-cartao-2)" }}>
                      <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                        <p className="text-[11.5px]" style={{ color: "var(--pn-tinta-3)" }}>
                          Última coisa que aconteceu
                        </p>
                        <p className="truncate text-[13px] font-medium">{detalhe.eventos[0] ? `${detalhe.eventos[0].texto} · ${quando(detalhe.eventos[0].criadoEm)}` : "Nada ainda"}</p>
                      </div>
                      <Link href={`/conversas?n=${detalhe.id}`} className="ml-auto grid h-9 w-9 place-items-center rounded-full transition-colors hover:bg-white/10" style={{ boxShadow: "inset 0 0 0 1px var(--pn-linha)" }} aria-label="Abrir conversa" title="Conversa">
                        <MessagesSquare className="h-4 w-4" />
                      </Link>
                      <Link href={`/negocios/${detalhe.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#e3ad35] px-4 text-[13px] font-semibold text-[#1b1f26] transition-transform hover:-translate-y-0.5">
                        Abrir negócio <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="mb-4 text-[19px]">Acontecendo</h2>
        {feed.length ? (
          <ol className="caixa escalonado divide-y divide-linha">
            {feed.map((e) => (
              <li key={e.id}>
                <Link href={`/negocios/${e.negocio.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-rebaixo/50">
                  <Avatar nome={e.negocio.nome} tamanho={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px]">
                      <b className="font-semibold">{e.negocio.nome}</b> <span className="text-tinta-2">· {e.texto}</span>
                    </span>
                    <span className="text-[12px] text-tinta-3">{e.agenteNome ?? AGENTES[e.agente] ?? e.agente}</span>
                  </span>
                  <span className="shrink-0 text-[12px] text-tinta-3">{quando(e.criadoEm)}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : (
          <Vazio icone="atividade" titulo="Nada aconteceu ainda" texto="Tudo que você ou um agente fizer aparece aqui, em tempo real." acao={<Link href="/rastro" className="btn btn-acao">Abrir o Rastro</Link>} />
        )}
      </section>
    </>
  );
}
