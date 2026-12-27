import { ErroApi, ok, rota } from "@/lib/api";
import { lerVendas } from "@/lib/vendas";
import { abrirPor, CORTES, ehLista, listaDe, type Corte } from "@/lib/vendas-regras";

export const dynamic = "force-dynamic";

/** Os mesmos números da página Vendas. */
export const GET = rota(async (req) => {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const por = (q.por ?? "ramo") as Corte;
  if (!Object.hasOwn(CORTES, por)) throw new ErroApi(400, "por_invalido", `Use por=${Object.keys(CORTES).join(", ")}.`);
  if (q.lista !== undefined && !ehLista(q.lista)) throw new ErroApi(400, "lista_invalida", "Lista desconhecida. Veja o catálogo da API.");
  const { painel: p, filtros, precoCheio, dolar } = await lerVendas(q);
  return ok({
    periodo: { nome: p.periodo.nome, de: p.periodo.de, ate: p.periodo.ate },
    filtros,
    contas: p.contas,
    recebidos: { vendas: p.recebidos.length, valor: p.valorRecebido },
    por: { corte: por, grupos: abrirPor(p.fichas, por, precoCheio, filtros) },
    dolar,
    ...(ehLista(q.lista) ? { lista: listaDe(p, q.lista) } : {}),
  });
});
