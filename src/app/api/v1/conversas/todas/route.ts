import { ok, rota } from "@/lib/api";
import { db } from "@/lib/db";
import { urlMidia } from "@/lib/midia";

export const dynamic = "force-dynamic";

/**
 * Todas as conversas do WhatsApp ligado, inclusive de quem não está na esteira.
 * Com ?id= de uma conversa avulsa, traz as mensagens dela.
 */
export const GET = rota(async (req) => {
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const c = await db.conversaAvulsa.findUnique({ where: { id }, include: { mensagens: { orderBy: { criadoEm: "asc" }, take: 500 } } });
    if (!c) return ok({ conversa: null });
    return ok({
      conversa: { id: c.id, jid: c.jid, telefone: c.telefone, nome: c.nome },
      mensagens: c.mensagens.map((m) => ({ id: m.id, deMim: m.deMim, texto: m.texto, midia: m.midia, midiaUrl: urlMidia(m.midiaArquivo), transcricao: m.transcricao, automatica: m.automatica, em: m.criadoEm })),
    });
  }
  const [avulsas, leads] = await Promise.all([
    db.conversaAvulsa.findMany({ orderBy: { ultimaEm: "desc" }, take: 200, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 1 } } }),
    db.evento.findMany({ where: { tipo: { in: ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"] } }, orderBy: { criadoEm: "desc" }, distinct: ["negocioId"], take: 200, include: { negocio: { select: { id: true, nome: true, whatsapp: true, etapa: true } } } }),
  ]);
  return ok({
    conversas: [
      ...leads.map((e) => ({ tipo: "negocio", id: e.negocio.id, nome: e.negocio.nome, telefone: e.negocio.whatsapp, etapa: e.negocio.etapa, ultima: e.texto, em: e.criadoEm })),
      ...avulsas.map((c) => ({ tipo: "avulsa", id: c.id, nome: c.nome, telefone: c.telefone, naoLidas: c.naoLidas, ultima: c.mensagens[0]?.texto ?? null, em: c.ultimaEm })),
    ].sort((a, b) => +new Date(b.em) - +new Date(a.em)),
  });
});
