import Link from "next/link";

import { ligarResumo } from "@/acoes/vendas";
import { Interruptor } from "@/components/interruptor";
import { Aviso, Cabecalho, Campo, dataHora, SeloEtapa, Vazio } from "@/components/ui";
import { configAvisos, configResumo } from "@/lib/config";
import { db } from "@/lib/db";
import { NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { RAMOS, SEQUENCIAS } from "@/lib/regua-regras";
import { exigirUsuario } from "@/lib/sessao";
import { lerVendas } from "@/lib/vendas";
import { abrirPor, chaveCidade, CORTES, dentro, diaIso, ehLista, emPct, emReais, FAIXAS, LISTAS, listaDe, nomeCidade, PERIODOS, SO_ABERTURA, type Contas, type Corte, type Lista } from "@/lib/vendas-regras";

export const metadata = { title: "Vendas" };

type Consulta = Record<string, string | undefined>;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** O caminho, cada etapa com a taxa sobre a etapa de que ela depende. */
const CAMINHO: { id: Lista; nome: string; taxa?: (c: Contas) => string }[] = [
  { id: "contatados", nome: "Contatados" },
  { id: "link", nome: "Receberam o link da prévia" },
  { id: "viram", nome: "Viram a prévia", taxa: (c) => `${emPct(c.taxas.visita)} de quem recebeu o link` },
  { id: "responderam", nome: "Responderam", taxa: (c) => `${emPct(c.taxas.resposta)} dos contatados` },
  { id: "proposta", nome: "Receberam proposta", taxa: (c) => `${emPct(c.taxas.proposta)} de quem respondeu` },
  { id: "pagaram", nome: "Pagaram", taxa: (c) => `${emPct(c.taxas.fechamento)} de quem recebeu proposta` },
];

function Numero({ rotulo, valor, apoio, href }: { rotulo: string; valor: string; apoio: string; href?: string }) {
  const dentro = (
    <>
      <p className="text-[13px] text-tinta-3">{rotulo}</p>
      <p className="num mt-1 text-[26px] font-semibold leading-tight tracking-tight">{valor}</p>
      <p className="mt-1 text-[12px] text-tinta-3">{apoio}</p>
    </>
  );
  return href ? <Link href={href} className="caixa block p-5 hover:bg-rebaixo">{dentro}</Link> : <div className="caixa p-5">{dentro}</div>;
}

export default async function Vendas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigirUsuario();
  const q: Consulta = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, (Array.isArray(v) ? v[0] : v) || undefined]));
  const [{ fichas, periodo, filtros, precoCheio, dolar, painel: p }, resumo, avisos] = await Promise.all([lerVendas(q), configResumo(), configAvisos()]);
  const c = p.contas;
  const por = (q.por && Object.hasOwn(CORTES, q.por) ? q.por : "ramo") as Corte;
  const grupos = abrirPor(p.fichas, por, precoCheio, filtros);
  const lista = ehLista(q.lista) ? q.lista : null;
  const abertos = lista ? listaDe(p, lista) : [];
  const etapas = new Map((await db.negocio.findMany({ where: { id: { in: abertos.map((f) => f.id) } }, select: { id: true, etapa: true } })).map((n) => [n.id, n.etapa as Etapa]));
  const temFiltro = Object.keys(filtros).length > 0;
  const custo = (micro: number) => emReais(Math.round((micro / 1e6) * dolar * 100));

  /** A mesma página com alguma coisa trocada. */
  const ir = (troca: Consulta, ancora = "") => {
    const n = { p: periodo.id || undefined, ...(periodo.id ? {} : { de: q.de, ate: q.ate }), ...filtros, por: por === "ramo" ? undefined : por, ...troca };
    return `/vendas?${new URLSearchParams(Object.entries(n).filter((x): x is [string, string] => !!x[1]))}${ancora}`;
  };
  const abrir = (l: Lista | "recebidos", troca: Consulta = {}) => ir({ ...troca, lista: l }, "#lista");
  /** Da semana, só os dias que estão no período. */
  const daSemana = (segunda: string): Consulta => {
    const domingo = diaIso(new Date(new Date(`${segunda}T12:00:00Z`).getTime() + 6 * 86_400_000));
    const [de, ate] = [periodo.de ? diaIso(periodo.de) : segunda, diaIso(new Date(periodo.ate.getTime() - 1))];
    return { p: undefined, de: de > segunda ? de : segunda, ate: ate < domingo ? ate : domingo };
  };
  const doGrupo = (chave: string): Consulta => (por === "semana" ? daSemana(chave) : { [por]: chave });

  const cidades = [...new Map(fichas.map((f) => [chaveCidade(f.cidade), nomeCidade(f.cidade) || "Sem cidade"]))].sort((a, b) => a[1].localeCompare(b[1]));
  const escolhas: [keyof typeof filtros, string, [string, string][]][] = [
    ["ramo", "Ramo", Object.entries(RAMOS).map(([k, r]) => [k, r.nome])],
    ["cidade", "Cidade", cidades],
    ["sequencia", "Sequência da régua", [[SO_ABERTURA, "Só a abertura"], ...Object.entries(SEQUENCIAS).map(([k, s]): [string, string] => [k, s.nome])]],
    ["versao", "Versão do texto", [["A", "A"], ["B", "B"]]],
    ["faixa", "Hora do primeiro contato", Object.entries(FAIXAS).map(([k, f]) => [k, f.nome])],
  ];

  return (
    <>
      <Cabecalho
        titulo="Vendas"
        sub="O caminho de cada negócio, do primeiro contato ao pagamento. Cada um conta uma vez, no período em que foi contatado."
        acoes={
          <nav className="flex flex-wrap gap-1 rounded-xl border border-linha bg-superficie p-1" aria-label="Período">
            {Object.entries(PERIODOS).map(([id, nome]) => (
              <Link key={id} href={ir({ p: id, de: undefined, ate: undefined })} aria-current={id === periodo.id ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold ${id === periodo.id ? "bg-acao text-acao-texto" : "text-tinta-3 hover:bg-rebaixo"}`}>
                {nome}
              </Link>
            ))}
          </nav>
        }
      />

      <details open={temFiltro || !periodo.id} className="caixa mb-6 p-5">
        <summary className="cursor-pointer text-[14px] font-semibold">Filtros{temFiltro || !periodo.id ? " ligados" : ""}</summary>
        <form action="/vendas" className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {escolhas.map(([nome, rotulo, opcoes]) => (
              <Campo key={nome} rotulo={rotulo}>
                <select key={filtros[nome] ?? ""} name={nome} defaultValue={filtros[nome] ?? ""} className="campo">
                  <option value="">Todos</option>
                  {opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
              </Campo>
            ))}
            <Campo rotulo="De"><input key={q.de} type="date" name="de" defaultValue={periodo.id ? "" : q.de} className="campo" /></Campo>
            <Campo rotulo="Até"><input key={q.ate} type="date" name="ate" defaultValue={periodo.id ? "" : q.ate} className="campo" /></Campo>
          </div>
          {periodo.id && <input type="hidden" name="p" value={periodo.id} />}
          {por !== "ramo" && <input type="hidden" name="por" value={por} />}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className="btn btn-acao btn-sm">Filtrar</button>
            {(temFiltro || !periodo.id) && <Link href="/vendas" className="btn btn-linha btn-sm">Limpar</Link>}
          </div>
        </form>
      </details>

      {!p.fichas.length && !p.recebidos.length ? (
        <section className="caixa mb-6"><Vazio titulo="Ninguém foi contatado neste recorte" texto="Escolha um período maior ou tire algum filtro." /></section>
      ) : (
        <>
          <section className="caixa mb-6 p-5">
            <h2 className="text-[17px]">Do contato ao pagamento</h2>
            <p className="mb-4 mt-1 text-[13px] text-tinta-3">{periodo.nome}. Clique em uma etapa para ver os negócios.</p>
            <ol className="flex flex-col">
              {CAMINHO.map((e) => (
                <li key={e.id}>
                  <Link href={abrir(e.id)} className={`-mx-2 block rounded-lg px-2 py-2 hover:bg-rebaixo ${lista === e.id ? "bg-rebaixo" : ""}`}>
                    <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-[14px]">
                      <span className="font-medium">{e.nome}</span>
                      <span><span className="num font-semibold">{c[e.id]}</span>{e.taxa && <span className="ml-2 text-[13px] text-tinta-3">{e.taxa(c)}</span>}</span>
                    </span>
                    <span className="mt-1.5 block h-3">
                      {c[e.id] > 0 && <span className="block h-full rounded-r-[4px] bg-info" style={{ width: `${Math.max(0.6, (100 * c[e.id]) / c.contatados)}%` }} />}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Numero rotulo="Dinheiro que entrou no período" valor={emReais(p.valorRecebido)} apoio={`${plural(p.recebidos.length, "negócio pagou", "negócios pagaram")}, contatados em qualquer data`} href={abrir("recebidos")} />
            <Numero rotulo="Desconto médio" valor={c.descontoMedio === null ? "Sem dados" : emPct(c.descontoMedio)} apoio={`${plural(c.desconto, "negócio recebeu", "negócios receberam")} oferta com desconto; preço cheio de ${emReais(precoCheio)}`} href={abrir("desconto")} />
            <Numero rotulo="Custo por venda" valor={c.custoPorVendaMicro === null ? "Sem vendas" : custo(c.custoPorVendaMicro)} apoio={`${custo(c.custoMicro)} de IA e voz com os contatados do período`} />
            <Numero rotulo="Vendido para os contatados" valor={emReais(c.valorPago)} apoio={plural(c.pagaram, "venda", "vendas")} href={abrir("pagaram")} />
            <Numero rotulo="Ligações" valor={String(c.totalLigacoes)} apoio={`${plural(c.atendidas, "atendida", "atendidas")}, para ${plural(c.ligacoes, "negócio contatado", "negócios contatados")} no período`} href={abrir("ligacoes")} />
            <Numero rotulo="Pediram para parar" valor={String(c.pararam)} apoio={`${emPct(c.taxas.parada)} dos contatados`} href={abrir("pararam")} />
          </div>

          <section className="caixa mb-6 p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[17px]">Comparar</h2>
              <nav className="flex flex-wrap gap-1" aria-label="Comparar por">
                {Object.entries(CORTES).map(([id, nome]) => (
                  <Link key={id} href={ir({ por: id })} scroll={false} aria-current={id === por ? "true" : undefined} className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold ${id === por ? "bg-acao text-acao-texto" : "text-tinta-3 hover:bg-rebaixo"}`}>
                    {nome}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[14px]">
                <thead>
                  <tr className="border-b border-linha text-left text-[12px] text-tinta-3">
                    <th className="py-2 pr-3 font-medium">{CORTES[por]}</th>
                    {["Contatados", "Viram", "Responderam", "Proposta", "Pagaram", "Vendido"].map((t) => <th key={t} className="px-3 py-2 text-right font-medium">{t}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {grupos.map((g) => (
                    <tr key={g.chave} className="border-b border-linha last:border-0">
                      <td className="py-2.5 pr-3"><Link href={ir(doGrupo(g.chave))} className="font-medium hover:underline">{g.nome}</Link></td>
                      {(["contatados", "viram", "responderam", "proposta", "pagaram"] as const).map((k) => (
                        <td key={k} className="num px-3 py-2.5 text-right">
                          <Link href={abrir(k, doGrupo(g.chave))} className="hover:underline">{g.contas[k]}</Link>
                          {k === "responderam" && <span className="ml-1.5 text-[12px] text-tinta-3">{emPct(g.contas.taxas.resposta)}</span>}
                        </td>
                      ))}
                      <td className="num px-3 py-2.5 text-right">{emReais(g.contas.valorPago)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {por === "sequencia" && <p className="mt-3 text-[13px] text-tinta-3">Quem passou por mais de uma sequência aparece em cada uma, então a soma pode passar do total.</p>}
          </section>

          {lista && (
            <section id="lista" className="caixa mb-6 scroll-mt-6 p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-[17px]">{lista === "recebidos" ? "Pagaram no período" : LISTAS[lista].nome}: {abertos.length}</h2>
                <Link href={ir({})} scroll={false} className="btn btn-linha btn-sm">Fechar</Link>
              </div>
              {!abertos.length ? <p className="text-[14px] text-tinta-3">Nenhum negócio.</p> : (
                <ul className="flex flex-col divide-y divide-linha">
                  {abertos.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                      <span className="min-w-0 flex-1 basis-[220px]">
                        <Link href={`/negocios/${f.id}`} className="block truncate text-[14px] font-semibold hover:underline">{f.nome}</Link>
                        <span className="block text-[13px] text-tinta-3">{[RAMOS[f.ramo].nome, f.cidade, `contato em ${dataHora(f.contato)}`].filter(Boolean).join(", ")}</span>
                      </span>
                      {f.pago !== null && <span className="num text-[14px]">{emReais(lista === "recebidos" ? f.pagamentos.reduce((s, x) => s + (dentro(x.em, periodo) ? x.valor : 0), 0) : f.pago)}</span>}
                      <SeloEtapa etapa={etapas.get(f.id) ?? "CONTATADO"} nome={NOME_ETAPA[etapas.get(f.id) ?? "CONTATADO"]} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      <section className="caixa mb-6 p-5">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px]">Resumo da semana no seu WhatsApp</h2>
            <p className="mt-1 text-[14px] text-tinta-3">Toda segunda, a partir das 8h de Cuiabá, com os números desta página: a semana que passou e as quatro últimas.</p>
          </div>
          <Interruptor ligado={resumo.ligado} acao={ligarResumo.bind(null, !resumo.ligado)} rotulo={`${resumo.ligado ? "Desligar" : "Ligar"} o resumo da semana`} />
        </div>
        {resumo.ligado && !(avisos.ligado && avisos.numero) && <div className="mt-4"><Aviso tipo="alerta">Os avisos no seu WhatsApp estão desligados, então o resumo não sai. Ligue em Travas.</Aviso></div>}
      </section>

      <details className="caixa mb-6 p-5 text-[14px]">
        <summary className="cursor-pointer font-semibold">Como cada número é contado</summary>
        <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-tinta-2">
          <li>Respondeu: uma pessoa escreveu até 7 dias depois da nossa última mensagem. Resposta automática e pedido para parar não contam.</li>
          <li>Viu a prévia: ficou 10 segundos ou mais, rolou metade da página ou clicou em algo, depois do primeiro contato.</li>
          <li>Proposta: ouviu um preço depois de responder. Quem pagou conta também como quem respondeu e recebeu proposta.</li>
          <li>Pagou: Pix confirmado, ou negócio movido para Fechado. Cobrança sem negócio ligado a ela não entra aqui.</li>
          <li>Desconto médio: quanto a média paga ficou abaixo do preço cheio atual.</li>
          <li>Números de teste, cadastrados em Travas, ficam de fora.</li>
        </ul>
      </details>
    </>
  );
}
