import "server-only";

import { ligarNaEsteira, migrarHistoricoAntigo } from "@/lib/achados";
import { db } from "@/lib/db";

/** Um lugar da memória, já cruzado com a esteira. */
export type Pista = {
  id: string;
  placeId: string | null;
  nome: string;
  cidade: string | null;
  categoria: string | null;
  endereco: string | null;
  telefone: string | null;
  site: string | null;
  nota: number | null;
  totalAvaliacoes: number | null;
  linkMaps: string | null;
  latitude: number | null;
  longitude: number | null;
  fontes: string[];
  vezes: number;
  primeiraVez: string;
  ultimaVez: string;
  /** Buscas em que apareceu (ids), da mais nova para a mais antiga. */
  buscas: string[];
  negocioId: string | null;
  etapa: string | null;
  contatadoEm: string | null;
  etapaEm: string | null;
};

export type BuscaResumo = {
  id: string;
  termo: string;
  cidade: string;
  modo: string;
  fontes: string[];
  erros: Record<string, string>;
  encontrados: number;
  novos: number;
  parcial: boolean;
  autor: string | null;
  criadaEm: string;
};

const LIMITE_PISTAS = 3000;

export async function carregarOportunidades(filtro: { cidade?: string; buscaId?: string } = {}) {
  await migrarHistoricoAntigo();
  await ligarNaEsteira();
  const onde = {
    ...(filtro.cidade ? { cidade: filtro.cidade } : {}),
    ...(filtro.buscaId ? { buscas: { some: { buscaId: filtro.buscaId } } } : {}),
  };
  const [achados, buscas, totalAchados] = await Promise.all([
    db.achado.findMany({
      where: onde,
      orderBy: { ultimaVez: "desc" },
      take: LIMITE_PISTAS,
      include: { buscas: { select: { buscaId: true, busca: { select: { criadaEm: true } } } } },
    }),
    db.busca.findMany({ orderBy: { criadaEm: "desc" }, take: 300 }),
    db.achado.count({ where: onde }),
  ]);
  const ids = [...new Set(achados.map((a) => a.negocioId).filter((x): x is string => !!x))];
  const negocios = ids.length
    ? await db.negocio.findMany({ where: { id: { in: ids } }, select: { id: true, etapa: true, contatadoEm: true, etapaEm: true } })
    : [];
  const porId = new Map(negocios.map((n) => [n.id, n]));

  const pistas: Pista[] = achados.map((a) => {
    const n = a.negocioId ? porId.get(a.negocioId) : undefined;
    return {
      id: a.id,
      placeId: a.placeId,
      nome: a.nome,
      cidade: a.cidade,
      categoria: a.categoria,
      endereco: a.endereco,
      telefone: a.telefone,
      site: a.site,
      nota: a.nota,
      totalAvaliacoes: a.avaliacoes,
      linkMaps: a.linkMaps,
      latitude: a.latitude,
      longitude: a.longitude,
      fontes: a.fontes.split(",").filter(Boolean),
      vezes: a.vezes,
      primeiraVez: a.primeiraVez.toISOString(),
      ultimaVez: a.ultimaVez.toISOString(),
      buscas: [...a.buscas].sort((x, y) => y.busca.criadaEm.getTime() - x.busca.criadaEm.getTime()).map((b) => b.buscaId),
      // Negócio apagado da esteira: a pista volta a ser virgem.
      negocioId: n ? a.negocioId : null,
      etapa: n?.etapa ?? null,
      contatadoEm: n?.contatadoEm?.toISOString() ?? null,
      etapaEm: n?.etapaEm?.toISOString() ?? null,
    };
  });

  const resumo: BuscaResumo[] = buscas.map((b) => {
    let erros: Record<string, string> = {};
    try { erros = b.erros ? (JSON.parse(b.erros) as Record<string, string>) : {}; } catch { /* texto antigo */ }
    return {
      id: b.id,
      termo: b.termo,
      cidade: b.cidade,
      modo: b.modo,
      fontes: b.fontes.split(",").filter(Boolean),
      erros,
      encontrados: b.encontrados,
      novos: b.novos,
      parcial: b.parcial,
      autor: b.autor,
      criadaEm: b.criadaEm.toISOString(),
    };
  });

  return { pistas, buscas: resumo, total: totalAchados, cortado: totalAchados > pistas.length };
}
