"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { Resultado } from "@/components/cliente";
import { confirmarPagamento, criarCobranca } from "@/lib/checkout";
import { cobrar, naoCaiu } from "@/lib/cobrancas";
import { desfazerOferta } from "@/lib/precos";
import { salvarConversa } from "@/lib/config";
import { EnvioBloqueado, enviarMensagem } from "@/lib/conversa";
import { db } from "@/lib/db";
import { ehEtapa, ehMotivo } from "@/lib/etapas";
import { criarNegocio, moverEtapa, registrarEvento } from "@/lib/negocios";
import { gerarPrevia } from "@/lib/previas";
import { apagarBuscaDaMemoria, guardarBusca, ligarAchado } from "@/lib/achados";
import { buscarPorNome, buscarPorTipo, FONTES_RASTRO, NOME_FONTE, type Lugar, type ProvedorRastroId, type ResultadoRastro } from "@/lib/rastro";
import { temSiteProprio } from "@/lib/site";
import { exigirUsuario } from "@/lib/sessao";
import { registrarLigacao } from "@/lib/vendas";
import { formasDeParear, normalizarNumero } from "@/lib/telefone";
import { whatsapp } from "@/lib/whatsapp";
import { publicarPrevia, tirarPreviaDoAr } from "@/lib/cloudflare-pages";

const eu = async () => {
  const u = await exigirUsuario();
  return { agente: "VOCE", agenteNome: u.nome };
};
const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const falha = (e: unknown): Resultado => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });

// ------------------------------------------------------------ Rastro

export type ResultadoBusca = {
  ok: boolean;
  mensagem?: string;
  lugares?: (Lugar & {
    jaTem: boolean;
    negocioId?: string;
    etapa?: string | null;
    contatadoEm?: string | null;
    etapaEm?: string | null;
  })[];
  /** Busca guardada em Oportunidades. */
  buscaId?: string;
  /** Quantos lugares a busca trouxe ao todo (guardados), antes dos filtros e do limite. */
  total?: number;
  novos?: number;
  fontes?: string[];
  avisos?: string[];
} | null;

export async function buscarNoRastro(_: ResultadoBusca, f: FormData): Promise<ResultadoBusca> {
  const u = await exigirUsuario();
  const modo = texto(f, "modo") === "nome" ? "nome" : "tipo";
  const cidade = texto(f, "cidade");
  const termo = texto(f, "termo");
  // "provedor" vazio = todas as fontes ligadas, juntas.
  const provedorRaw = texto(f, "provedor");
  const fontes = FONTES_RASTRO.includes(provedorRaw as ProvedorRastroId) ? [provedorRaw as ProvedorRastroId] : undefined;
  if (termo.length < 2 || cidade.length < 2) return { ok: false, mensagem: "Diga o que buscar e a cidade." };
  try {
    const semSite = f.get("semSite") === "1";
    const soCelular = f.get("soCelular") === "1";
    const notaMin = Number(texto(f, "notaMin")) || 0;
    const minAvaliacoes = Number(texto(f, "minAvaliacoes")) || 0;
    const temFiltro = semSite || soCelular || notaMin > 0 || minAvaliacoes > 0;
    const limite = Math.min(20, Math.max(1, Number(texto(f, "limite")) || 5));
    let res: ResultadoRastro;
    if (modo === "nome") res = await buscarPorNome(termo, cidade, { fontes });
    else {
      const ja = await db.negocio.findMany({ where: { placeId: { not: null }, cidade }, select: { placeId: true }, take: 20, orderBy: { criadoEm: "desc" } });
      // Com filtro, as fontes de API pedem mais (é barato); o Rastro já pula quem tem site na própria lista do Maps.
      res = await buscarPorTipo(termo, cidade, temFiltro ? Math.min(20, limite * 3) : limite, ja.map((x) => x.placeId!), { fontes, semSite });
    }
    // Tudo o que veio fica guardado em Oportunidades, mesmo o que os filtros esconderem aqui.
    const memoria = res.lugares.length ? await guardarBusca({ termo, cidade, modo, autor: u.nome, resultado: res }) : null;
    // Guardou: Oportunidades já mostra, mesmo quando os filtros daqui escondem tudo.
    if (memoria) revalidatePath("/oportunidades");
    let lugares = res.lugares;
    if (semSite) lugares = lugares.filter((l) => !temSiteProprio(l.site));
    if (soCelular) lugares = lugares.filter((l) => !!l.telefone && /9\d{4}[-\s]?\d{4}/.test(l.telefone));
    if (notaMin > 0) lugares = lugares.filter((l) => (l.nota ?? 0) >= notaMin);
    if (minAvaliacoes > 0) lugares = lugares.filter((l) => (l.totalAvaliacoes ?? 0) >= minAvaliacoes);
    lugares = lugares.slice(0, limite);

    const avisos: string[] = [];
    for (const [fonte, erro] of Object.entries(res.erros)) avisos.push(`${NOME_FONTE[fonte] ?? fonte} falhou: ${erro}`);
    if (res.parcial) avisos.push("O Rastro passou do tempo: veio só o que deu para pegar.");
    const base = { buscaId: memoria?.buscaId, total: res.lugares.length, novos: memoria?.novos ?? 0, fontes: res.fontes, avisos };
    if (!res.lugares.length) return { ok: true, mensagem: "Nada encontrado. Tente outro termo ou cidade.", ...base };
    if (!lugares.length) {
      return { ok: true, mensagem: `Achei ${res.lugares.length} lugares (guardados em Oportunidades), mas nenhum passou nos filtros. Afrouxe um filtro ou tente outra cidade.`, ...base };
    }
    const ids = lugares.map((l) => l.placeId).filter(Boolean) as string[];
    const existentesRows = ids.length
      ? await db.negocio.findMany({
          where: { placeId: { in: ids } },
          select: { id: true, placeId: true, etapa: true, contatadoEm: true, etapaEm: true },
        })
      : [];
    const existentesMap = new Map(existentesRows.map((x) => [x.placeId!, x]));
    revalidatePath("/oportunidades");
    return {
      ok: true,
      ...base,
      lugares: lugares.map((l) => {
        const ex = l.placeId ? existentesMap.get(l.placeId) : undefined;
        return {
          ...l,
          jaTem: Boolean(ex),
          negocioId: ex?.id,
          etapa: ex?.etapa ?? null,
          contatadoEm: ex?.contatadoEm ? ex.contatadoEm.toISOString() : null,
          etapaEm: ex?.etapaEm ? ex.etapaEm.toISOString() : null,
        };
      }),
    };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

export type PedidoRaio = { termo: string; lat: number; lng: number; raioKm: number; limite: number; semSite?: boolean; cidade: string; origem: string };
export type ResultadoRaio = { ok: boolean; mensagem?: string; buscaId?: string; encontrados?: number; novos?: number; avisos?: string[] };

/**
 * Garimpa um nicho em volta de um ponto (ex.: "pet shop" a 20 km de um negócio clicado no mapa).
 * Tudo que vier fica em Oportunidades, como qualquer busca. A tela chama uma vez por nicho para mostrar o andamento.
 */
export async function garimparAoRedor(p: PedidoRaio): Promise<ResultadoRaio> {
  const u = await exigirUsuario();
  const termo = String(p.termo ?? "").trim().slice(0, 100);
  const raioKm = Math.min(100, Math.max(1, Number(p.raioKm) || 10));
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  if (termo.length < 2) return { ok: false, mensagem: "Diga o nicho." };
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { ok: false, mensagem: "Ponto do mapa inválido." };
  const limite = Math.min(40, Math.max(1, Number(p.limite) || 20));
  const cidade = String(p.cidade ?? "").trim().slice(0, 120) || "perto do alvo";
  const origem = String(p.origem ?? "").trim().slice(0, 80) || "ponto no mapa";
  try {
    const ja = await db.negocio.findMany({ where: { placeId: { not: null } }, select: { placeId: true }, take: 20, orderBy: { criadoEm: "desc" } });
    const res = await buscarPorTipo(termo, cidade, limite, ja.map((x) => x.placeId!), { semSite: !!p.semSite, perto: { lat, lng, raioKm } });
    const memoria = res.lugares.length ? await guardarBusca({ termo, cidade: `${raioKm} km de ${origem}`, modo: "raio", autor: u.nome, resultado: res }) : null;
    const avisos = Object.entries(res.erros).map(([f, e]) => `${NOME_FONTE[f] ?? f} falhou: ${e}`);
    if (res.parcial) avisos.push("O Rastro passou do tempo: veio só o que deu para pegar.");
    revalidatePath("/oportunidades");
    return { ok: true, buscaId: memoria?.buscaId, encontrados: res.lugares.length, novos: memoria?.novos ?? 0, avisos };
  } catch (e) {
    return { ok: false, mensagem: e instanceof Error ? e.message : String(e) };
  }
}

/** Apaga uma busca da memória. Os lugares que só ela tinha achado vão junto; os achados por outras buscas ficam. */
export async function apagarBusca(id: string): Promise<Resultado> {
  await exigirUsuario();
  await apagarBuscaDaMemoria(id);
  revalidatePath("/oportunidades");
  return { ok: true, mensagem: "Busca apagada." };
}

export async function adicionarLugar(lugar: Lugar, cidade: string): Promise<Resultado> {
  await exigirUsuario();
  const u = await eu();
  const r = await criarNegocio(
    {
      nome: lugar.nome,
      telefone: lugar.telefone,
      whatsapp: normalizarNumero(lugar.telefone),
      cidade,
      categoria: lugar.categoria,
      endereco: lugar.endereco,
      site: lugar.site,
      nota: lugar.nota,
      avaliacoes: lugar.totalAvaliacoes,
      linkMaps: lugar.linkMaps,
      placeId: lugar.placeId,
      origem: "rastro",
    },
    { agente: "RASTRO", agenteNome: u.agenteNome },
  );
  await ligarAchado(lugar, cidade, r.negocio.id);
  revalidatePath("/esteira");
  revalidatePath("/oportunidades");
  return { ok: true, mensagem: r.novo ? "Entrou na esteira." : "Já estava na esteira.", dados: { id: r.negocio.id, etapa: "ENCONTRADO" } };
}

export async function marcarStatusNoMapa(
  lugar: Lugar,
  cidade: string,
  etapa: "ENCONTRADO" | "CONTATADO" | "RESPONDEU" | "FECHADO" | "DESCARTADO",
  negocioIdExistente?: string,
): Promise<Resultado> {
  await exigirUsuario();
  const autor = await eu();
  if (!ehEtapa(etapa)) return { ok: false, mensagem: "Etapa inválida." };

  let id = negocioIdExistente;
  let etapaAtual: string | null = null;

  if (id) {
    const ex = await db.negocio.findUnique({ where: { id }, select: { id: true, etapa: true } });
    if (ex) {
      id = ex.id;
      etapaAtual = ex.etapa;
    } else {
      id = undefined;
    }
  }

  if (!id) {
    const r = await criarNegocio(
      {
        nome: lugar.nome,
        telefone: lugar.telefone,
        whatsapp: normalizarNumero(lugar.telefone),
        cidade,
        categoria: lugar.categoria,
        endereco: lugar.endereco,
        site: lugar.site,
        nota: lugar.nota,
        avaliacoes: lugar.totalAvaliacoes,
        linkMaps: lugar.linkMaps,
        placeId: lugar.placeId,
        origem: "rastro",
      },
      { agente: "RASTRO", agenteNome: autor.agenteNome },
    );
    id = r.negocio.id;
    await ligarAchado(lugar, cidade, id);
    const recem = await db.negocio.findUnique({ where: { id }, select: { etapa: true } });
    etapaAtual = recem?.etapa ?? "ENCONTRADO";
  }

  const agora = new Date();
  if (etapaAtual !== etapa) {
    await moverEtapa(id, etapa, autor);
  }
  if (etapa === "CONTATADO" || etapa === "RESPONDEU" || etapa === "FECHADO") {
    await db.negocio.updateMany({
      where: { id, contatadoEm: null },
      data: { contatadoEm: agora },
    });
  }

  const atualizado = await db.negocio.findUnique({
    where: { id },
    select: { id: true, etapa: true, contatadoEm: true, etapaEm: true },
  });

  revalidatePath("/esteira");
  revalidatePath("/rastro");
  revalidatePath("/oportunidades");
  return {
    ok: true,
    dados: {
      id: atualizado?.id ?? id,
      etapa: atualizado?.etapa ?? etapa,
      contatadoEm: atualizado?.contatadoEm ? atualizado.contatadoEm.toISOString() : null,
      etapaEm: atualizado?.etapaEm ? atualizado.etapaEm.toISOString() : agora.toISOString(),
    },
  };
}

// ------------------------------------------------------------ Negócios

const esquemaNegocio = z.object({
  nome: z.string().trim().min(2, "Nome do negócio.").max(200),
  whatsapp: z.string().trim().max(30).optional(),
  cidade: z.string().trim().max(120).optional(),
  categoria: z.string().trim().max(120).optional(),
  endereco: z.string().trim().max(300).optional(),
  site: z.string().trim().max(300).optional(),
  instagram: z.string().trim().max(120).optional(),
  observacoes: z.string().trim().max(4000).optional(),
});

export async function novoNegocio(_: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const r = esquemaNegocio.safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const vazio = (s?: string) => s || null;
  const n = await criarNegocio({ ...r.data, whatsapp: vazio(r.data.whatsapp), cidade: vazio(r.data.cidade), categoria: vazio(r.data.categoria), endereco: vazio(r.data.endereco), site: vazio(r.data.site), instagram: vazio(r.data.instagram), observacoes: vazio(r.data.observacoes), origem: "manual" }, autor);
  return { ok: true, ir: `/negocios/${n.negocio.id}`, mensagem: n.novo ? undefined : "Esse negócio já existia." };
}

export async function editarNegocio(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const r = esquemaNegocio.safeParse(Object.fromEntries(f));
  if (!r.success) return { ok: false, mensagem: r.error.issues[0].message };
  const whatsappNovo = r.data.whatsapp ? normalizarNumero(r.data.whatsapp) : null;
  if (r.data.whatsapp && !whatsappNovo) return { ok: false, mensagem: "WhatsApp inválido. Use DDD + número (ou +código do país)." };
  const antes = await db.negocio.findUnique({ where: { id }, select: { whatsapp: true } });
  await db.negocio.update({
    where: { id },
    data: {
      nome: r.data.nome,
      whatsapp: whatsappNovo,
      ...(antes?.whatsapp !== whatsappNovo ? { whatsappJid: null, semWhatsapp: false } : {}),
      cidade: r.data.cidade || null,
      categoria: r.data.categoria || null,
      endereco: r.data.endereco || null,
      site: r.data.site || null,
      instagram: r.data.instagram || null,
      observacoes: r.data.observacoes || null,
    },
  });
  revalidatePath(`/negocios/${id}`);
  return { ok: true, mensagem: "Salvo." };
}

export async function mudarEtapa(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const etapa = texto(f, "etapa");
  if (!ehEtapa(etapa)) return { ok: false, mensagem: "Etapa inválida." };
  const motivo = texto(f, "motivo");
  const valor = texto(f, "valor");
  const centavos = valor ? Math.round(Number(valor.replace(/\./g, "").replace(",", ".")) * 100) : undefined;
  if (centavos !== undefined && !Number.isFinite(centavos)) return { ok: false, mensagem: "Valor inválido." };
  await moverEtapa(id, etapa, autor, { valorFechado: etapa === "FECHADO" ? (centavos ?? null) : undefined, motivo: ehMotivo(motivo) ? motivo : null });
  revalidatePath("/esteira");
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

/** Arrastar na esteira. */
export async function moverCartao(id: string, etapa: string) {
  const autor = await eu();
  if (!ehEtapa(etapa)) return;
  await moverEtapa(id, etapa, autor, etapa === "DESCARTADO" ? { motivo: "outro" } : {});
  revalidatePath("/esteira");
}

export async function anotar(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const t = texto(f, "texto");
  if (!t) return { ok: false, mensagem: "Escreva a nota." };
  await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: t });
  revalidatePath(`/negocios/${id}`);
  return { ok: true };
}

export async function anotarLigacao(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const atendeu = texto(f, "atendeu") === "1";
  await registrarLigacao(id, atendeu, texto(f, "texto"), await eu());
  revalidatePath(`/negocios/${id}`);
  return { ok: true, mensagem: atendeu ? "Ligação anotada. A régua parou para este negócio até você devolver na página Régua." : "Ligação anotada." };
}

export async function pausarConversa(id: string, pausar: boolean) {
  const autor = await eu();
  await db.negocio.update({ where: { id }, data: { conversaPausada: pausar } });
  await registrarEvento({ negocioId: id, ...autor, tipo: "NOTA", texto: pausar ? "Conversa parada à mão." : "Conversa liberada." });
  revalidatePath(`/negocios/${id}`);
}

export async function apagarNegocio(id: string) {
  await exigirUsuario();
  await db.negocio.delete({ where: { id } });
  revalidatePath("/esteira");
  redirect("/esteira");
}

// ------------------------------------------------------------ Conversa

export async function enviarDoPainel(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const t = texto(f, "texto");
  if (!t) return { ok: false, mensagem: "Escreva a mensagem." };
  try {
    await enviarMensagem(id, t, autor, { manual: true, ignorarListaNegra: f.get("forcar") === "1", emAudio: f.get("audio") === "1" });
    revalidatePath(`/negocios/${id}`);
    return { ok: true, mensagem: f.get("audio") === "1" ? "Áudio enviado." : "Enviada." };
  } catch (e) {
    if (e instanceof EnvioBloqueado && e.motivo === "lista_negra") return { ok: false, mensagem: `${e.message} Reescreva, ou marque "enviar mesmo assim".` };
    return falha(e);
  }
}

export async function salvarTravas(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const n = (k: string, min: number, max: number, padrao: number) => Math.min(max, Math.max(min, Number(texto(f, k)) || padrao));
  const numeros = texto(f, "numerosTeste")
    .split(/[\s,;]+/)
    .map((x) => normalizarNumero(x))
    .filter(Boolean) as string[];
  const minS = n("intervaloMinSeg", 30, 7200, 180);
  await salvarConversa({
    pausado: f.get("pausado") === "on",
    somenteTeste: f.get("somenteTeste") === "on",
    numerosTeste: [...new Set(numeros)],
    limiteDia: n("limiteDia", 1, 500, 20),
    intervaloMinSeg: minS,
    intervaloMaxSeg: Math.max(minS, n("intervaloMaxSeg", 30, 14400, 480)),
  });
  revalidatePath("/conversas");
  return { ok: true, mensagem: "Travas salvas." };
}

export async function conectarWhatsapp(): Promise<Resultado> {
  await exigirUsuario();
  const c = await whatsapp();
  if (!c) return { ok: false, mensagem: "Escolha um provedor em Conexões → WhatsApp." };
  if (!c.conectar) return { ok: true, mensagem: "Este provedor não usa QR code." };
  try {
    await c.conectar();
    revalidatePath("/conversas");
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function conectarPorCodigo(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  // O botão "tentar com/sem o 9" manda o número já na forma exata.
  const numero = texto(f, "exato") || formasDeParear(texto(f, "numero"))[0];
  if (!numero || !/^\d{11,15}$/.test(numero)) return { ok: false, mensagem: "Confira o número: DDD e telefone, como (65) 99999-9999." };
  const c = await whatsapp();
  if (!c?.conectarComCodigo) return { ok: false, mensagem: "Este provedor não conecta por código." };
  try {
    const s = await c.conectarComCodigo(numero);
    revalidatePath("/conversas");
    if (s.codigo || s.estado === "conectado") return { ok: true };
    return { ok: false, mensagem: s.estado === "reconectando" ? "Já existe uma conexão salva. O Garimpo está tentando voltar sozinho." : "O WhatsApp não devolveu o código. Tente de novo em um minuto." };
  } catch (e) {
    return falha(e);
  }
}

export async function desconectarWhatsapp() {
  await exigirUsuario();
  const c = await whatsapp();
  await c?.desconectar?.().catch(() => null);
  revalidatePath("/conversas");
}

// ------------------------------------------------------------ Prévias

export async function criarPrevia(negocioId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const modeloId = texto(f, "modeloId");
  const valores: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("v_") && String(v).trim()) valores[k.slice(2)] = String(v).trim();
  try {
    await gerarPrevia(negocioId, modeloId, valores, autor);
    revalidatePath(`/negocios/${negocioId}`);
    return { ok: true, mensagem: "Prévia gerada." };
  } catch (e) {
    return falha(e);
  }
}

export async function statusPrevia(id: string, status: string) {
  await exigirUsuario();
  if (!["RASCUNHO", "ENVIADA", "APROVADA", "DESCARTADA"].includes(status)) return;
  const p = await db.previa.update({ where: { id }, data: { status } });
  // Descartada sai do ar no Cloudflare também.
  if (status === "DESCARTADA" && p.linkPublico) await tirarPreviaDoAr(id).catch(() => null);
  revalidatePath(`/negocios/${p.negocioId}`);
  revalidatePath("/previas");
}

/** Publica (ou republica) a prévia no Cloudflare Pages. */
export async function publicarPreviaNoPages(id: string, _?: Resultado, __?: FormData): Promise<Resultado> {
  await exigirUsuario();
  try {
    const { link } = await publicarPrevia(id);
    const p = await db.previa.findUnique({ where: { id }, select: { negocioId: true } });
    if (p) revalidatePath(`/negocios/${p.negocioId}`);
    revalidatePath("/previas");
    return { ok: true, mensagem: `No ar: ${link}` };
  } catch (e) {
    return falha(e);
  }
}

// ------------------------------------------------------------ Cobranças

export async function novaCobranca(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const valor = Math.round(Number(texto(f, "valor").replace(/\./g, "").replace(",", ".")) * 100);
  const titulo = texto(f, "titulo");
  if (!titulo) return { ok: false, mensagem: "Diga o que está sendo cobrado." };
  if (!Number.isFinite(valor) || valor < 100) return { ok: false, mensagem: "Valor mínimo: R$ 1,00." };
  try {
    const negocioId = texto(f, "negocioId");
    const nova = {
      titulo,
      valor,
      descricao: texto(f, "descricao") || null,
      email: texto(f, "email") || null,
      nomeCliente: texto(f, "nomeCliente") || null,
      validadeDias: Number(texto(f, "validade")) || 7,
    };
    const c = negocioId ? await cobrar({ ...nova, negocioId }, { nova: true }) : await criarCobranca(nova);
    revalidatePath("/cobrancas");
    if (c.negocioId) revalidatePath(`/negocios/${c.negocioId}`);
    return { ok: true, mensagem: `Link criado: ${c.link}`, dados: { link: c.link } };
  } catch (e) {
    return falha(e);
  }
}

export async function marcarPaga(id: string) {
  await exigirUsuario();
  await confirmarPagamento(id, "manual");
  revalidatePath("/cobrancas");
}

export async function pixNaoCaiu(id: string) {
  await exigirUsuario();
  await naoCaiu(id);
  revalidatePath("/cobrancas");
}

export async function desfazerPreco(negocioId: string) {
  await exigirUsuario();
  await desfazerOferta(negocioId);
  revalidatePath(`/negocios/${negocioId}`);
}

export async function cancelarCobranca(id: string) {
  await exigirUsuario();
  await db.cobranca.updateMany({ where: { id, status: { not: "PAGA" } }, data: { status: "CANCELADA" } });
  revalidatePath("/cobrancas");
}
