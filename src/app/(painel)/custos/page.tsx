import Link from "next/link";

import { restaurarPrecos, salvarPrecosAcao } from "@/acoes/travas";
import { Copiar, Enviar, Form } from "@/components/cliente";
import { Expansivel } from "@/components/gaveta";
import { LogoMarca } from "@/components/marcas";
import { Cabecalho, quando } from "@/components/ui";
import { enderecoPublico } from "@/lib/config";
import { lerPrecos, resumoCustos, type Periodo } from "@/lib/custos";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Custos" };

const PERIODOS: { id: Periodo; nome: string }[] = [
  { id: "hoje", nome: "Hoje" },
  { id: "7d", nome: "7 dias" },
  { id: "30d", nome: "30 dias" },
  { id: "mes", nome: "Este mês" },
];

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: n > 0 && n < 0.1 ? 3 : 2, maximumFractionDigits: n > 0 && n < 0.1 ? 4 : 2 });
const usdF = (n: number) => `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: n > 0 && n < 0.1 ? 4 : 2, maximumFractionDigits: n > 0 && n < 0.1 ? 5 : 2 })}`;
const inteiro = (n: number) => Math.round(n).toLocaleString("pt-BR");
const compacto = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : n >= 10_000 ? `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : inteiro(n));
const NOME_GRUPO: Record<string, string> = { ia: "IA", transcricao: "Transcrição", voz: "Voz", externo: "Agente externo" };

function Numero({ rotulo, valor, apoio }: { rotulo: string; valor: string; apoio?: string }) {
  return (
    <div className="caixa p-5">
      <p className="text-[13px] text-tinta-3">{rotulo}</p>
      <p className="num mt-1 text-[28px] font-semibold leading-tight tracking-tight">{valor}</p>
      {apoio && <p className="mt-1 text-[12px] text-tinta-3">{apoio}</p>}
    </div>
  );
}

export default async function Custos({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await exigirUsuario();
  const { p } = await searchParams;
  const periodo = (PERIODOS.some((x) => x.id === p) ? p : "30d") as Periodo;
  const [r, precos, base] = await Promise.all([resumoCustos(periodo), lerPrecos(), enderecoPublico()]);
  const reais = (usd: number) => usd * r.dolar;
  const maxDia = Math.max(0.000001, ...r.dias.map((d) => d.total));
  const maxTipo = Math.max(0.000001, ...r.porTipo.map((x) => x.usd));
  const linhasIa = Object.entries(precos.ia);

  return (
    <>
      <Cabecalho
        sobre="Dinheiro"
        titulo="Custos"
        sub="Quanto a prospecção gasta com IA, transcrição e voz: por modelo, por função, por conversa e por agente externo. Cada chamada é medida na hora, com os tokens que o provedor devolve."
        acoes={
          <nav className="flex gap-1 rounded-xl border border-linha bg-superficie p-1" aria-label="Período">
            {PERIODOS.map((x) => (
              <Link key={x.id} href={`/custos?p=${x.id}`} aria-current={x.id === periodo ? "page" : undefined} className={`rounded-lg px-3 py-1.5 text-[13px] font-semibold ${x.id === periodo ? "bg-acao text-acao-texto" : "text-tinta-3 hover:bg-rebaixo"}`}>
                {x.nome}
              </Link>
            ))}
          </nav>
        }
      />

      {r.semPreco > 0 && (
        <p className="mb-5 rounded-xl bg-alerta-suave px-4 py-3 text-[14px] text-alerta">
          {r.semPreco} {r.semPreco === 1 ? "chamada usou um modelo" : "chamadas usaram modelos"} sem preço na tabela e {r.semPreco === 1 ? "entrou" : "entraram"} como R$ 0. Cadastre o preço em <a href="#precos" className="font-semibold underline">Preços</a> abaixo.
        </p>
      )}

      <div className="escalonado mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Numero rotulo="Gasto no período" valor={brl(r.total.reais)} apoio={`${usdF(r.total.usd)} · dólar a R$ ${r.dolar.toLocaleString("pt-BR")}`} />
        <Numero rotulo="Tokens" valor={compacto(r.total.tokensEntrada + r.total.tokensSaida)} apoio={`${compacto(r.total.tokensEntrada)} de entrada · ${compacto(r.total.tokensSaida)} de saída`} />
        <Numero rotulo="Por lead que respondeu" valor={r.porResposta === null ? "—" : brl(r.porResposta)} apoio={`${r.respostas} ${r.respostas === 1 ? "resposta humana" : "respostas humanas"} no período`} />
        <Numero rotulo="Por negócio fechado" valor={r.porFechado === null ? "—" : brl(r.porFechado)} apoio={`${r.fechados} ${r.fechados === 1 ? "fechado" : "fechados"} · ${inteiro(r.total.minutosAudio)} min de áudio · ${compacto(r.total.caracteresVoz)} caracteres de voz`} />
      </div>

      {/* por dia */}
      <section className="caixa mb-8 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[17px]">Por dia</h2>
          <p className="flex flex-wrap gap-4 text-[12px] text-tinta-3">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--wa-ia)]" /> IA</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--wa-ok)]" /> Transcrição e voz</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[var(--wa-auto)]" /> Agentes externos</span>
          </p>
        </div>
        <div className="flex h-40 items-end gap-[3px]" role="img" aria-label="Gasto por dia">
          {r.dias.map((d) => (
            <div key={d.dia} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end" title={`${d.dia.split("-").reverse().slice(0, 2).join("/")}: ${brl(reais(d.total))}`}>
              <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-[3px]" style={{ height: `${Math.max(d.total > 0 ? 3 : 0, (d.total / maxDia) * 100)}%` }}>
                <span className="bg-[var(--wa-ia)]" style={{ flexGrow: d.ia }} />
                <span className="bg-[var(--wa-ok)]" style={{ flexGrow: d.audio }} />
                <span className="bg-[var(--wa-auto)]" style={{ flexGrow: d.externo }} />
              </div>
              {d.total === 0 && <span className="h-[2px] w-full rounded bg-linha" />}
            </div>
          ))}
        </div>
        <p className="mt-2 flex justify-between text-[11px] text-tinta-3">
          <span>{r.dias[0]?.dia.split("-").reverse().slice(0, 2).join("/")}</span>
          <span>hoje</span>
        </p>
      </section>

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        {/* por função */}
        <section className="caixa p-5">
          <h2 className="mb-4 text-[17px]">Por função</h2>
          {r.porTipo.length === 0 ? (
            <p className="text-[14px] text-tinta-3">Nenhum gasto no período.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {r.porTipo.map((x) => (
                <li key={x.tipo}>
                  <p className="flex items-baseline justify-between gap-3 text-[14px]">
                    <span className="font-medium">{x.nome}</span>
                    <span className="num">{brl(reais(x.usd))}</span>
                  </p>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-rebaixo">
                    <div className="h-full rounded-full bg-acao" style={{ width: `${(x.usd / maxTipo) * 100}%` }} />
                  </div>
                  <p className="mt-1 text-[12px] text-tinta-3">
                    {inteiro(x.chamadas)} {x.chamadas === 1 ? "chamada" : "chamadas"}
                    {x.tokens ? ` · ${compacto(x.tokens)} tokens` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* por conversa */}
        <section className="caixa p-5">
          <h2 className="mb-4 text-[17px]">Conversas que mais gastaram</h2>
          {r.porNegocio.length === 0 ? (
            <p className="text-[14px] text-tinta-3">Nenhuma conversa com gasto no período.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-linha">
              {r.porNegocio.map((x, i) => (
                <li key={x.id} className="flex items-center gap-3 py-2.5">
                  <span className="num w-5 text-[12px] text-tinta-3">{i + 1}</span>
                  <Link href={`/conversas?n=${x.id}`} className="min-w-0 flex-1 truncate text-[14px] font-medium hover:underline">
                    {x.nome}
                  </Link>
                  <span className="text-[12px] text-tinta-3">{compacto(x.tokens)} tokens</span>
                  <span className="num w-24 text-right text-[14px]">{brl(reais(x.usd))}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* por modelo */}
      <section className="caixa mb-8 overflow-hidden">
        <h2 className="border-b border-linha px-5 py-4 text-[17px]">Por IA e modelo</h2>
        {r.porModelo.length === 0 ? (
          <p className="px-5 py-6 text-[14px] text-tinta-3">Nenhuma chamada no período. Assim que a IA, a transcrição ou a voz rodarem, aparecem aqui.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[14px]">
              <thead className="bg-rebaixo/60 text-left text-[12px] text-tinta-3">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Provedor</th>
                  <th className="px-3 py-2.5 font-semibold">Modelo</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Chamadas</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Entrada</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Saída</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Áudio / voz</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Custo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linha">
                {r.porModelo.map((x) => (
                  <tr key={`${x.grupo}-${x.provedor}-${x.modelo}`}>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-2.5">
                        <LogoMarca id={x.provedor} tamanho={26} />
                        <span>
                          <span className="block font-medium">{x.provedor}</span>
                          <span className="block text-[11px] text-tinta-3">{NOME_GRUPO[x.grupo] ?? x.grupo}</span>
                        </span>
                      </span>
                    </td>
                    <td className="num px-3 py-3 text-[13px]">{x.modelo ?? "—"}</td>
                    <td className="num px-3 py-3 text-right">{inteiro(x.chamadas)}</td>
                    <td className="num px-3 py-3 text-right">{x.tokensEntrada ? compacto(x.tokensEntrada) : "—"}</td>
                    <td className="num px-3 py-3 text-right">{x.tokensSaida ? compacto(x.tokensSaida) : "—"}</td>
                    <td className="num px-3 py-3 text-right">{x.segundos ? `${(x.segundos / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} min` : x.caracteres ? `${compacto(x.caracteres)} car.` : "—"}</td>
                    <td className="num px-5 py-3 text-right font-semibold">{x.usd === 0 && x.provedor === "local" ? "grátis" : brl(reais(x.usd))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* agentes externos */}
      <section className="caixa mb-8 p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px]">Agentes externos</h2>
            <p className="mt-1 max-w-[70ch] text-[13px] text-tinta-3">Claude Code, OpenClaw, n8n, Codex… gastam na conta de quem os roda. O Garimpo conta as chamadas de cada chave e soma os tokens que o agente reportar.</p>
          </div>
          <Link href="/chaves" className="btn btn-linha btn-sm">
            Chaves de API
          </Link>
        </div>
        {r.agentes.length === 0 ? (
          <p className="text-[14px] text-tinta-3">Nenhuma chave criada ainda.</p>
        ) : (
          <ul className="mb-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {r.agentes.map((a) => (
              <li key={a.id} className="rounded-xl border border-linha p-4">
                <p className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{a.nome}</span>
                  <span className={`selo ${a.ativa ? "selo-ok" : ""}`}>{a.ativa ? "ativa" : "revogada"}</span>
                </p>
                <p className="num mt-0.5 text-[12px] text-tinta-3">{a.prefixo}…</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
                  <div>
                    <dt className="text-tinta-3">Chamadas</dt>
                    <dd className="num text-[15px] font-semibold">{compacto(a.chamadasApi)}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-3">Tokens</dt>
                    <dd className="num text-[15px] font-semibold">{a.reportes ? compacto(a.tokens) : "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-tinta-3">Custo</dt>
                    <dd className="num text-[15px] font-semibold">{a.reportes ? brl(reais(a.usd)) : "—"}</dd>
                  </div>
                </dl>
                <p className="mt-2 text-[12px] text-tinta-3">{a.ultimoUsoEm ? `Último uso ${quando(a.ultimoUsoEm)}` : "Nunca usada"}{a.reportes ? ` · ${a.reportes} ${a.reportes === 1 ? "reporte" : "reportes"}` : " · ainda não reportou tokens"}</p>
              </li>
            ))}
          </ul>
        )}
        <Expansivel icone="codigo" titulo="Fazer o agente reportar o que gasta" resumo="Cole isto no prompt do seu agente" acao="Ver">
          <div className="flex flex-col gap-3 text-[14px]">
            <p className="text-tinta-2">No fim de cada rodada, o agente manda os tokens que gastou. Se ele souber o custo em dólar, manda junto; se não, o Garimpo calcula pela tabela de preços.</p>
            <pre className="num overflow-x-auto rounded-xl bg-rebaixo p-4 text-[12.5px] leading-relaxed">{`Ao terminar cada rodada, reporte o seu gasto:
POST ${base}/api/v1/custos
Authorization: Bearer <SUA CHAVE gar_>
{ "modelo": "claude-sonnet-5-5", "tokensEntrada": 12000, "tokensSaida": 900,
  "custoUsd": null, "negocioId": "opcional", "descricao": "respondi 3 leads" }`}</pre>
            <Copiar texto={`Ao terminar cada rodada, reporte o seu gasto com POST ${base}/api/v1/custos (Authorization: Bearer <SUA CHAVE gar_>), corpo JSON: { "modelo": "<modelo que você usou>", "tokensEntrada": <n>, "tokensSaida": <n>, "custoUsd": <se souber>, "negocioId": "<se a rodada foi de um negócio>", "descricao": "<o que fez>" }.`} />
          </div>
        </Expansivel>
      </section>

      {/* preços */}
      <section id="precos" className="scroll-mt-6">
        <Expansivel icone="dinheiro" titulo="Preços" resumo={`Tabela usada no cálculo · dólar a R$ ${precos.dolar.toLocaleString("pt-BR")} · ${linhasIa.length} modelos de IA`} acao="Editar">
          <Form acao={salvarPrecosAcao} className="flex flex-col gap-6">
            <p className="text-[13px] text-tinta-3">Valores em US$. Referência de 30/11/2026: os provedores mudam preço, confira no site de cada um. OpenRouter já devolve o custo exato de cada chamada e não usa esta tabela.</p>
            <label className="flex max-w-[220px] flex-col gap-1.5 text-[13px] font-semibold text-tinta-2">
              Dólar (R$)
              <input name="dolar" defaultValue={precos.dolar} inputMode="decimal" className="campo num" />
            </label>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-tinta-2">IA · US$ por 1 milhão de tokens</p>
              <div className="grid gap-2">
                <div className="grid grid-cols-[minmax(0,1fr)_110px_110px] gap-2 text-[12px] text-tinta-3">
                  <span>Modelo</span>
                  <span>Entrada</span>
                  <span>Saída</span>
                </div>
                {[...linhasIa, ["", { entrada: "", saida: "" }], ["", { entrada: "", saida: "" }]].map(([m, pr], i) => (
                  <div key={`${m}-${i}`} className="grid grid-cols-[minmax(0,1fr)_110px_110px] gap-2">
                    <input name="ia_modelo" defaultValue={m as string} placeholder="novo modelo" className="campo num text-[13px]" />
                    <input name="ia_entrada" defaultValue={(pr as { entrada: number | string }).entrada} inputMode="decimal" className="campo num text-[13px]" />
                    <input name="ia_saida" defaultValue={(pr as { saida: number | string }).saida} inputMode="decimal" className="campo num text-[13px]" />
                  </div>
                ))}
                <p className="text-[12px] text-tinta-3">Apague o nome para tirar um modelo da tabela.</p>
              </div>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <div>
                <p className="mb-2 text-[13px] font-semibold text-tinta-2">Transcrição · US$ por hora de áudio</p>
                <div className="grid gap-2">
                  {Object.entries(precos.transcricao).map(([k, v]) => (
                    <label key={k} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-2 text-[13px]">
                      <span className="num">{k}</span>
                      <input name={`tr_${k}`} defaultValue={v} inputMode="decimal" className="campo num text-[13px]" />
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-[13px] font-semibold text-tinta-2">Voz · US$ por 1.000 caracteres</p>
                <div className="grid gap-2">
                  {Object.entries(precos.voz).map(([k, v]) => (
                    <label key={k} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-2 text-[13px]">
                      <span className="num truncate">{k}</span>
                      <input name={`vz_${k}`} defaultValue={v} inputMode="decimal" className="campo num text-[13px]" />
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Enviar>Salvar preços</Enviar>
            </div>
          </Form>
          <form action={restaurarPrecos} className="mt-4 border-t border-linha pt-4">
            <button className="btn btn-fantasma btn-sm">Voltar aos preços de referência</button>
          </form>
        </Expansivel>
      </section>
    </>
  );
}
