import "server-only";

import { db } from "@/lib/db";
import { digitosTelefone, nomeNormalizado, type Lugar, type ResultadoRastro } from "@/lib/rastro";

/**
 * Memória do Rastro: toda busca fica guardada com todos os lugares que trouxe,
 * mesmo os que não foram para a esteira. É de onde Oportunidades tira o mapa.
 */

/** Chave estável do lugar: placeId do Google, senão telefone, senão nome + cidade. */
export function chaveDoLugar(l: Lugar, cidade: string) {
  if (l.placeId && !l.placeId.startsWith("osm:")) return `p:${l.placeId}`;
  const tel = digitosTelefone(l.telefone);
  if (tel) return `t:${tel}`;
  if (l.placeId) return `p:${l.placeId}`;
  return `n:${nomeNormalizado(l.nome)}|${nomeNormalizado(cidade)}`;
}

function coordsDoLink(link: string | null | undefined) {
  const m = link?.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/) || link?.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  return m ? { latitude: Number(m[1]), longitude: Number(m[2]) } : { latitude: null, longitude: null };
}

const juntarCsv = (a: string, b: string[] = []) => [...new Set([...a.split(",").filter(Boolean), ...b])].join(",");

/** Procura o mesmo lugar já guardado por qualquer uma das chaves (o Google pode ter trazido sem telefone antes). */
async function achadoExistente(l: Lugar, cidade: string) {
  const ou: { chave?: string; placeId?: string; telefone?: { in: string[] } }[] = [{ chave: chaveDoLugar(l, cidade) }];
  if (l.placeId) ou.push({ placeId: l.placeId });
  const tel = digitosTelefone(l.telefone);
  if (tel) ou.push({ chave: `t:${tel}` });
  ou.push({ chave: `n:${nomeNormalizado(l.nome)}|${nomeNormalizado(cidade)}` });
  return db.achado.findFirst({ where: { OR: ou } });
}

/** "R. X, 10 - Cambuí, Campinas - SP, 13024-001" → "Campinas, SP" (o último "Cidade - UF" do endereço). */
export function cidadeDoEndereco(endereco: string | null | undefined): string | null {
  if (!endereco) return null;
  const achados = [...endereco.matchAll(/(?:^|,)\s*([^,\d][^,]*?)\s+-\s+([A-Z]{2})(?=\s*(?:,|$))/g)];
  const ultimo = achados.at(-1);
  return ultimo ? `${ultimo[1].trim()}, ${ultimo[2]}` : null;
}

/** Grava a busca e todos os lugares dela. Devolve o id da busca e quantos eram novos. */
export async function guardarBusca(entrada: { termo: string; cidade: string; modo: "tipo" | "nome" | "raio"; autor?: string; resultado: ResultadoRastro }) {
  const { resultado, cidade } = entrada;
  const agora = new Date();
  const busca = await db.busca.create({
    data: {
      termo: entrada.termo,
      cidade,
      modo: entrada.modo,
      fontes: resultado.fontes.join(","),
      erros: Object.keys(resultado.erros).length ? JSON.stringify(resultado.erros) : null,
      encontrados: resultado.lugares.length,
      parcial: resultado.parcial,
      autor: entrada.autor ?? null,
    },
  });
  let novos = 0;
  const vistos = new Set<string>();
  for (const [posicao, l] of resultado.lugares.entries()) {
    const coords = l.latitude != null && l.longitude != null ? { latitude: l.latitude, longitude: l.longitude } : coordsDoLink(l.linkMaps);
    // Busca em raio pega mais de uma cidade: cada lugar fica com a do próprio endereço.
    const cidadeLugar = entrada.modo === "raio" ? cidadeDoEndereco(l.endereco) ?? cidade : cidade;
    const ex = await achadoExistente(l, cidadeLugar);
    let id: string;
    if (ex) {
      id = ex.id;
      if (vistos.has(id)) continue;
      await db.achado.update({
        where: { id },
        data: {
          // Dado novo completa o antigo; nunca apaga o que já se sabia.
          placeId: ex.placeId && !ex.placeId.startsWith("osm:") ? ex.placeId : l.placeId ?? ex.placeId,
          categoria: ex.categoria ?? l.categoria,
          endereco: ex.endereco ?? l.endereco,
          telefone: ex.telefone ?? l.telefone,
          site: l.site ?? ex.site,
          nota: l.nota ?? ex.nota,
          avaliacoes: l.totalAvaliacoes ?? ex.avaliacoes,
          linkMaps: ex.linkMaps?.includes("/maps/place/") ? ex.linkMaps : l.linkMaps ?? ex.linkMaps,
          latitude: ex.latitude ?? coords.latitude,
          longitude: ex.longitude ?? coords.longitude,
          fontes: juntarCsv(ex.fontes, l.fontes),
          vezes: { increment: 1 },
          ultimaVez: agora,
        },
      });
    } else {
      novos++;
      const criado = await db.achado.create({
        data: {
          chave: chaveDoLugar(l, cidadeLugar),
          placeId: l.placeId,
          nome: l.nome.slice(0, 200),
          cidade: cidadeLugar,
          categoria: l.categoria,
          endereco: l.endereco,
          telefone: l.telefone,
          site: l.site,
          nota: l.nota,
          avaliacoes: l.totalAvaliacoes,
          linkMaps: l.linkMaps,
          latitude: coords.latitude,
          longitude: coords.longitude,
          fontes: juntarCsv("", l.fontes),
          primeiraVez: agora,
          ultimaVez: agora,
        },
      });
      id = criado.id;
    }
    vistos.add(id);
    await db.buscaAchado.create({ data: { buscaId: busca.id, achadoId: id, posicao } });
  }
  await db.busca.update({ where: { id: busca.id }, data: { novos } });
  await ligarNaEsteira();
  return { buscaId: busca.id, novos };
}

/** Liga achados aos negócios da esteira (pelo placeId ou pelo telefone). Barato: só olha os ainda sem ligação. */
export async function ligarNaEsteira() {
  const soltos = await db.achado.findMany({ where: { negocioId: null }, select: { id: true, placeId: true, telefone: true }, take: 2000, orderBy: { ultimaVez: "desc" } });
  if (!soltos.length) return;
  const negocios = await db.negocio.findMany({
    where: { OR: [{ placeId: { in: soltos.map((s) => s.placeId).filter((x): x is string => !!x) } }, { telefone: { not: null } }] },
    select: { id: true, placeId: true, telefone: true, whatsapp: true },
  });
  const porPlace = new Map(negocios.filter((n) => n.placeId).map((n) => [n.placeId!, n.id]));
  const porTel = new Map<string, string>();
  for (const n of negocios) for (const t of [n.telefone, n.whatsapp]) { const d = digitosTelefone(t); if (d) porTel.set(d, n.id); }
  for (const s of soltos) {
    const negocioId = (s.placeId && porPlace.get(s.placeId)) || (digitosTelefone(s.telefone) && porTel.get(digitosTelefone(s.telefone)!)) || null;
    if (negocioId) await db.achado.update({ where: { id: s.id }, data: { negocioId } });
  }
}

/** Quando um lugar entra na esteira pela tela, já liga o achado. */
export async function ligarAchado(l: Lugar, cidade: string, negocioId: string) {
  const ex = await achadoExistente(l, cidade);
  if (ex && ex.negocioId !== negocioId) await db.achado.update({ where: { id: ex.id }, data: { negocioId } });
}

/**
 * O histórico antigo (15 buscas num JSON em Config) vira busca de verdade uma
 * vez só, para ninguém perder o que já garimpou.
 */
export async function migrarHistoricoAntigo() {
  const row = await db.config.findUnique({ where: { chave: "rastro:historico" } });
  if (!row) return;
  try {
    const antigas = JSON.parse(row.valor) as { termo: string; cidade: string; modo?: "tipo" | "nome"; provedor?: string; criadaEm?: string; lugares: Lugar[] }[];
    for (const b of Array.isArray(antigas) ? [...antigas].reverse() : []) {
      if (!b?.termo || !Array.isArray(b.lugares)) continue;
      const fonte = (b.provedor || "rastro") as ResultadoRastro["fontes"][number];
      const { buscaId } = await guardarBusca({
        termo: b.termo,
        cidade: b.cidade,
        modo: b.modo === "nome" ? "nome" : "tipo",
        resultado: { lugares: b.lugares.map((l) => ({ ...l, fontes: [fonte] })), fontes: [fonte], erros: {}, parcial: false },
      });
      if (b.criadaEm) await db.busca.update({ where: { id: buscaId }, data: { criadaEm: new Date(b.criadaEm) } });
    }
  } catch (e) {
    console.error("[achados] histórico antigo ilegível, mantido como estava", e);
    return;
  }
  await db.config.update({ where: { chave: "rastro:historico" }, data: { chave: "rastro:historico:migrado" } });
}

/** Apaga uma busca. Lugares que só ela achou e que não estão na esteira vão junto. */
export async function apagarBuscaDaMemoria(id: string) {
  const ligados = await db.buscaAchado.findMany({ where: { buscaId: id }, select: { achadoId: true } });
  await db.busca.delete({ where: { id } }).catch(() => null);
  const ids = ligados.map((x) => x.achadoId);
  if (!ids.length) return;
  await db.achado.deleteMany({ where: { id: { in: ids }, negocioId: null, buscas: { none: {} } } });
  for (const achadoId of ids) {
    const vezes = await db.buscaAchado.count({ where: { achadoId } });
    if (vezes) await db.achado.update({ where: { id: achadoId }, data: { vezes } }).catch(() => null);
  }
}
