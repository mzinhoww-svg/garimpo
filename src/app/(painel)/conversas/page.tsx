import { ArrowLeft, Bot, CheckCheck, ExternalLink, Mic, Pause, Play, Sparkles, Trash2, UserPlus } from "lucide-react";
import { FUSO } from "@/lib/regras";
import Link from "next/link";

import { apagarAvulsa, enviarNaAvulsa, salvarIa, virarNegocio } from "@/acoes/conversas";
import { conectarPorCodigo, conectarWhatsapp, desconectarWhatsapp, enviarDoPainel, pausarConversa } from "@/acoes/operacao";
import { Atualizar, Copiar, Enviar, Form } from "@/components/cliente";
import { Escrever, RolarFim } from "@/components/conversa";
import { Gaveta } from "@/components/gaveta";
import { Icone } from "@/components/icones";
import { Avatar, Campo, SeloEtapa } from "@/components/ui";
import { hora, Linha, mesmoDia, Selo, type MsgTela } from "@/components/whatsapp";
import { Rascunho } from "@/components/whatsapp-cliente";
import { configConversa, enderecoPublico } from "@/lib/config";
import { enviosDeHoje, situacaoEnvio } from "@/lib/conversa";
import { db } from "@/lib/db";
import { AGENTES, NOME_ETAPA, type Etapa } from "@/lib/etapas";
import { lerAgente } from "@/lib/ia/config";
import { iaLigada } from "@/lib/ia/modelo";
import { urlMidia } from "@/lib/midia";
import { inicioDoDia } from "@/lib/regras";
import { exigirUsuario } from "@/lib/sessao";
import { formasDeParear, numeroLegivel } from "@/lib/telefone";
import { transcricaoLigada, vozLigada } from "@/lib/voz";
import { situacaoWhatsapp } from "@/lib/whatsapp";

export const metadata = { title: "Conversas" };

const NOME_ESTADO: Record<string, string> = {
  sem_configuracao: "Sem WhatsApp",
  fora_do_ar: "Serviço fora do ar",
  desconectado: "Desconectado",
  aguardando_qr: "Esperando QR",
  reconectando: "Reconectando",
  conectado: "Conectado",
};

const FILTROS = [
  { id: "todas", nome: "Todas" },
  { id: "novas", nome: "Novas" },
  { id: "ia", nome: "IA" },
  { id: "paradas", nome: "Paradas" },
];

const NOME_IA: Record<string, string> = { anthropic: "Claude", openai: "ChatGPT", google: "Gemini", xai: "Grok", deepseek: "DeepSeek", openrouter: "OpenRouter", compativel: "IA própria" };
const TIPOS = ["MENSAGEM_ENVIADA", "RESPOSTA_RECEBIDA"];

/** Na 1ª vez desta versão, tudo que já existia conta como lido (para não acender 500 bolinhas). */
async function marcarAntigasComoLidas() {
  if (await db.config.findUnique({ where: { chave: "versao.lidas" } })) return;
  await db.evento.updateMany({ where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
  await db.config.create({ data: { chave: "versao.lidas", valor: "1" } });
}

type ItemLista = { chave: string; href: string; nome: string; em: Date; previa: string; nossa: boolean; audio: boolean; automatica: boolean; naoLidas: number; pausada?: boolean; rascunho?: boolean; ia?: boolean; avulsa?: boolean; etapa?: string };

export default async function Conversas({ searchParams }: { searchParams: Promise<{ n?: string; a?: string; f?: string; ver?: string }> }) {
  await exigirUsuario();
  const { n: selecionado, a: avulsaId, f = "todas", ver = "prospeccao" } = await searchParams;
  const todas = ver === "todas";
  await marcarAntigasComoLidas();

  // Abrir a conversa marca as respostas como lidas.
  if (selecionado) await db.evento.updateMany({ where: { negocioId: selecionado, tipo: "RESPOSTA_RECEBIDA", lidaEm: null }, data: { lidaEm: new Date() } });
  if (avulsaId) await db.conversaAvulsa.updateMany({ where: { id: avulsaId }, data: { naoLidas: 0 } });

  const [s, cfg, hoje, ultimas, naoLidas, rascunhos, iaHoje, agente, ia, voz, transcricao, avulsas, totalAvulsas] = await Promise.all([
    situacaoWhatsapp(),
    configConversa(),
    enviosDeHoje(),
    db.evento.findMany({
      where: { tipo: { in: TIPOS } },
      orderBy: { criadoEm: "desc" },
      distinct: ["negocioId"],
      take: 120,
      include: { negocio: { select: { id: true, nome: true, etapa: true, whatsapp: true, conversaPausada: true } } },
    }),
    db.evento.groupBy({ by: ["negocioId"], where: { tipo: "RESPOSTA_RECEBIDA", lidaEm: null, automatica: false }, _count: { _all: true } }),
    db.evento.findMany({ where: { tipo: "RASCUNHO_IA" }, select: { negocioId: true } }),
    db.evento.aggregate({ where: { porIa: true, criadoEm: { gte: inicioDoDia() } }, _count: { _all: true }, _sum: { tokens: true } }),
    lerAgente(),
    iaLigada(),
    vozLigada(),
    transcricaoLigada(),
    todas ? db.conversaAvulsa.findMany({ orderBy: { ultimaEm: "desc" }, take: 150, include: { mensagens: { orderBy: { criadoEm: "desc" }, take: 1 } } }) : Promise.resolve([]),
    db.conversaAvulsa.count(),
  ]);
  const lidasPorNegocio = new Map(naoLidas.map((x) => [x.negocioId, x._count._all]));
  const comRascunho = new Set(rascunhos.map((x) => x.negocioId));
  const comIa = new Set((await db.evento.findMany({ where: { porIa: true, negocioId: { in: ultimas.map((u) => u.negocioId) } }, select: { negocioId: true }, distinct: ["negocioId"] })).map((x) => x.negocioId));

  const q = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(todas ? { ver: "todas" } : { f }), ...extra });
    return `/conversas?${p}`;
  };

  let lista: ItemLista[] = ultimas.map((e) => ({
    chave: `n-${e.negocio.id}`,
    href: q({ n: e.negocio.id }),
    nome: e.negocio.nome,
    em: e.criadoEm,
    previa: e.midia === "audio" ? (e.transcricao ? `🎤 ${e.transcricao}` : "Mensagem de voz") : e.texto,
    nossa: e.tipo === "MENSAGEM_ENVIADA",
    audio: e.midia === "audio",
    automatica: e.automatica,
    naoLidas: lidasPorNegocio.get(e.negocio.id) ?? 0,
    pausada: e.negocio.conversaPausada,
    rascunho: comRascunho.has(e.negocio.id),
    ia: comIa.has(e.negocio.id),
    etapa: e.negocio.etapa,
  }));
  if (todas) {
    lista = [
      ...lista,
      ...avulsas.map((c) => {
        const m = c.mensagens[0];
        return {
          chave: `a-${c.id}`,
          href: q({ a: c.id }),
          nome: c.nome || numeroLegivel(c.telefone) || c.jid.split("@")[0],
          em: c.ultimaEm,
          previa: m ? (m.midia === "audio" ? (m.transcricao ? `🎤 ${m.transcricao}` : "Mensagem de voz") : m.texto) : "",
          nossa: !!m?.deMim,
          audio: m?.midia === "audio",
          automatica: !!m?.automatica,
          naoLidas: c.naoLidas,
          avulsa: true,
        };
      }),
    ].sort((x, y) => +y.em - +x.em);
  } else {
    lista = lista.filter((x) => (f === "novas" ? x.naoLidas > 0 || x.rascunho : f === "paradas" ? x.pausada : f === "ia" ? x.ia || x.rascunho : true));
  }
  const totalNovas = [...lidasPorNegocio.values()].reduce((a, b) => a + b, 0);

  // Conversa aberta
  const conversa = selecionado
    ? await db.negocio.findUnique({
        where: { id: selecionado },
        include: { eventos: { where: { tipo: { in: [...TIPOS, "NOTA", "RASCUNHO_IA"] } }, orderBy: { criadoEm: "asc" } }, previas: { where: { status: { not: "DESCARTADA" } }, orderBy: { criadoEm: "desc" }, take: 1 } },
      })
    : null;
  const avulsa = !conversa && avulsaId ? await db.conversaAvulsa.findUnique({ where: { id: avulsaId }, include: { mensagens: { orderBy: { criadoEm: "asc" }, take: 500 } } }) : null;
  const [envio, base] = conversa ? await Promise.all([situacaoEnvio(conversa.id), enderecoPublico()]) : [null, ""];
  const conectado = s.estado === "conectado";
  const aberta = !!(conversa || avulsa);

  const itensNegocio = conversa
    ? conversa.eventos
        .filter((e) => e.tipo !== "RASCUNHO_IA")
        .map((e) =>
          e.tipo === "NOTA"
            ? { id: e.id, nota: e.texto, em: e.criadoEm }
            : ({
                id: e.id,
                nossa: e.tipo === "MENSAGEM_ENVIADA",
                texto: e.texto,
                em: e.criadoEm,
                midia: e.midia,
                midiaUrl: urlMidia(e.midiaArquivo),
                transcricao: e.transcricao,
                automatica: e.automatica,
                porIa: e.porIa,
                tokens: e.tokens,
                autor: e.tipo === "MENSAGEM_ENVIADA" ? (e.agenteNome ?? AGENTES[e.agente] ?? null) : null,
                podeTranscrever: true,
              } satisfies MsgTela),
        )
    : [];
  const rascunho = conversa?.eventos.find((e) => e.tipo === "RASCUNHO_IA");
  const itensAvulsa: MsgTela[] = avulsa
    ? avulsa.mensagens.map((m) => ({ id: m.id, nossa: m.deMim, texto: m.texto, em: m.criadoEm, midia: m.midia, midiaUrl: urlMidia(m.midiaArquivo), transcricao: m.transcricao, automatica: m.automatica }))
    : [];

  return (
    <div className="-mb-24 flex flex-col lg:h-[calc(100svh-130px)]">
      {(s.estado === "aguardando_qr" || s.estado === "reconectando") && <Atualizar segundos={4} />}
      {conectado && <Atualizar segundos={20} />}
      <header className={`mb-5 flex-wrap items-end justify-between gap-4 ${aberta ? "hidden lg:flex" : "flex"}`}>
        <span />
        <div className="flex flex-wrap items-center gap-2">
          <span className={`selo h-9 gap-2 px-3.5 text-[13px] ${conectado ? "selo-ok" : s.estado === "aguardando_qr" ? "selo-alerta" : "selo-erro"}`}>
            <span className={`h-2 w-2 rounded-full ${conectado ? "bg-ok" : s.estado === "aguardando_qr" ? "bg-alerta" : "bg-erro"}`} />
            {s.codigo ? "Esperando código" : NOME_ESTADO[s.estado]}
            {s.numero && <span className="num opacity-80">{s.numero}</span>}
          </span>
          <Gaveta rotulo="WhatsApp" icone="qr" botao="btn btn-linha" titulo="Conexão do WhatsApp" descricao={s.provedor ? `Provedor: ${s.provedor}. Troque em Conexões.` : "Escolha um provedor em Conexões."}>
            <div className="flex flex-col items-start gap-4">
              {s.detalhe && <p className="text-[14px] text-tinta-3">{s.detalhe}</p>}
              {s.codigo ? (
                <>
                  <p className="num select-all text-[34px] font-semibold tracking-[0.12em]">{`${s.codigo.slice(0, 4)}-${s.codigo.slice(4)}`}</p>
                  <Copiar texto={s.codigo} rotulo="Copiar código" />
                  <p className="text-[14px] text-tinta-2">
                    No celular do número {numeroLegivel(s.pareando)}: WhatsApp → Aparelhos conectados → Conectar aparelho → Conectar com número de telefone. Digite o código; ele vale por poucos minutos.
                  </p>
                  {formasDeParear(s.pareando)
                    .filter((n) => n !== s.pareando)
                    .map((n) => (
                      <Form key={n} acao={conectarPorCodigo}>
                        <input type="hidden" name="exato" value={n} />
                        <Enviar className="btn btn-linha" pendente="Pedindo o código…">{`Recusou? Tentar com ${numeroLegivel(n)}`}</Enviar>
                      </Form>
                    ))}
                </>
              ) : s.qr ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.qr} alt="QR code do WhatsApp" width={280} height={280} className="rounded-2xl border border-linha bg-white p-3" />
                  <p className="text-[14px] text-tinta-2">No celular: WhatsApp → Aparelhos conectados → Conectar aparelho.</p>
                </>
              ) : conectado ? (
                <p className="text-[15px]">Tudo certo: o número está conectado.</p>
              ) : null}
              {s.estado === "sem_configuracao" ? (
                <Link href="/conexoes?g=whatsapp" className="btn btn-acao">
                  Escolher provedor
                </Link>
              ) : conectado ? (
                <form action={desconectarWhatsapp}>
                  <button className="btn btn-linha">Desconectar este número</button>
                </form>
              ) : s.estado !== "fora_do_ar" ? (
                <>
                  {!s.codigo && (
                    <Form acao={conectarWhatsapp}>
                      <Enviar pendente="Pedindo o QR…">{s.qr ? "Gerar outro QR" : "Mostrar o QR code"}</Enviar>
                    </Form>
                  )}
                  {s.provedor === "baileys" && s.estado !== "reconectando" && (
                    <Form acao={conectarPorCodigo} className="flex w-full flex-col gap-3 border-t border-linha pt-4">
                      <Campo rotulo={s.codigo ? "Pedir outro código" : "Sem outra tela para ler o QR? Conecte com um código"}>
                        <input name="numero" type="tel" inputMode="tel" autoComplete="off" required className="campo" placeholder="(65) 99999-9999" />
                      </Campo>
                      <Enviar className="btn btn-linha self-start" pendente="Pedindo o código…">
                        Conectar com código
                      </Enviar>
                    </Form>
                  )}
                </>
              ) : null}
            </div>
          </Gaveta>
          <Link href="/travas" className="btn btn-linha" title="Cada trava liga e desliga sozinha">
            <Icone nome="escudo" />
            Travas
          </Link>
          <Gaveta
            rotulo={
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" />
                IA{agente.modo !== "desligado" && ia ? <span className={`h-2 w-2 rounded-full ${agente.modo === "automatico" ? "bg-ok" : "bg-alerta"}`} /> : null}
              </span>
            }
            icone={null}
            botao="btn btn-linha"
            titulo="IA nas conversas"
            largura={540}
            descricao={ia ? `Escreve com ${NOME_IA[ia] ?? ia}. Hoje: ${iaHoje._count._all} mensagens, ${(iaHoje._sum.tokens ?? 0).toLocaleString("pt-BR")} tokens.` : "Nenhuma IA conectada ainda."}
          >
            {!ia ? (
              <div className="flex flex-col items-start gap-3">
                <p className="text-[14px] text-tinta-2">Conecte Claude, ChatGPT, Gemini, Grok, DeepSeek, OpenRouter ou qualquer IA compatível. Cada um usa a chave que quiser.</p>
                <Link href="/conexoes?g=ia" className="btn btn-acao">
                  Conectar uma IA
                </Link>
              </div>
            ) : (
              <Form acao={salvarIa} fecharAoSalvar className="flex flex-col gap-5">
                <fieldset className="grid gap-2">
                  <legend className="mb-2 text-[13px] font-semibold text-tinta-2">Quando um lead responde</legend>
                  {[
                    { id: "desligado", t: "Desligada", d: "Só o ✨ na caixa de mensagem, quando você pedir." },
                    { id: "rascunho", t: "Rascunho", d: "A IA escreve e você aprova com um toque." },
                    { id: "automatico", t: "Automática", d: "Responde sozinha, 24 h, dentro das travas e da lista negra." },
                  ].map((o) => (
                    <label key={o.id} className="flex items-start gap-3 rounded-xl border border-linha p-3.5 text-[14px] has-[:checked]:border-acao has-[:checked]:bg-acao-suave">
                      <input type="radio" name="modo" value={o.id} defaultChecked={agente.modo === o.id} className="mt-1 accent-[var(--acao)]" />
                      <span>
                        <span className="font-semibold">{o.t}</span>
                        <span className="block text-[13px] text-tinta-3">{o.d}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <Campo rotulo="O que você vende e como a IA deve agir" dica="Preço, prazo, o que pode prometer, para onde levar a conversa. As skills ativas e a lista negra entram sozinhas.">
                  <textarea name="instrucoes" rows={5} className="campo text-[14px]" defaultValue={agente.instrucoes} placeholder="Ex.: Faço site com agendamento para clínicas por R$ 1.200, no ar em 7 dias. Leve para uma ligação de 10 min. Não dê desconto." />
                </Campo>
                <Campo rotulo="Responder em áudio" dica={voz ? "Usa a voz ligada em Conexões → Voz." : "Conecte uma voz em Conexões → Voz (a grátis não pede chave)."}>
                  <select name="voz" defaultValue={agente.voz} disabled={!voz} className="campo">
                    <option value="nunca">Nunca, só texto</option>
                    <option value="espelhar">Quando o lead mandar áudio</option>
                    <option value="sempre">Sempre</option>
                  </select>
                </Campo>
                <p className="text-[13px] text-tinta-3">
                  Limites por conversa e por dia, espera antes de responder, horário e teto de gasto ficam em{" "}
                  <Link href="/travas" className="link">
                    Travas
                  </Link>
                  .
                </p>
                <p className="text-[13px] text-tinta-3">A IA nunca responde resposta automática, conversa parada nem quem pediu para parar. Pedido de pessoa ou de fechar vem para você.</p>
                <Enviar className="btn btn-acao btn-lg">Salvar</Enviar>
              </Form>
            )}
          </Gaveta>
        </div>
      </header>

      {(cfg.pausado || cfg.somenteTeste || (!transcricao && conectado)) && (
        <p className={`mb-4 flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-tinta-3 ${aberta ? "hidden lg:flex" : "flex"}`}>
          <Icone nome="escudo" className="h-4 w-4 text-alerta" />
          {cfg.pausado && <span>Agentes pausados.</span>}
          {cfg.somenteTeste && <span>Modo teste: só envia para {cfg.numerosTeste.length ? `${cfg.numerosTeste.length} ${cfg.numerosTeste.length === 1 ? "número" : "números"} de teste` : "números de teste (nenhum cadastrado)"}.</span>}
          {!transcricao && (
            <Link href="/conexoes?g=transcricao" className="link">
              Áudios chegam sem texto: ligar transcrição
            </Link>
          )}
        </p>
      )}

      <div className={`caixa grid overflow-hidden lg:min-h-0 lg:flex-1 lg:grid-cols-[360px_minmax(0,1fr)] ${aberta ? "h-[calc(100svh-96px)] lg:h-auto" : "min-h-[70svh]"}`}>
        {/* lista */}
        <aside className={`flex min-h-0 flex-col border-linha lg:border-r ${aberta ? "hidden lg:flex" : "flex"}`}>
          <div className="flex items-center gap-1 border-b border-linha p-2">
            <Link href="/conversas" className={`flex-1 rounded-lg px-2 py-2 text-center text-[13px] font-semibold ${!todas ? "bg-[var(--wa-verde)]/15 text-[var(--wa-ok)]" : "text-tinta-3 hover:bg-rebaixo"}`}>
              Prospecção{totalNovas ? <span className="num ml-1.5 rounded-full bg-[var(--wa-verde)] px-1.5 text-[11px] text-[var(--wa-verde-texto)]">{totalNovas}</span> : null}
            </Link>
            <Link href="/conversas?ver=todas" title="Todas as conversas do número, inclusive de quem não está na esteira" className={`flex-1 rounded-lg px-2 py-2 text-center text-[13px] font-semibold ${todas ? "bg-[var(--wa-verde)]/15 text-[var(--wa-ok)]" : "text-tinta-3 hover:bg-rebaixo"}`}>
              Todas as conversas{totalAvulsas ? <span className="num ml-1.5 text-[11px] opacity-70">+{totalAvulsas}</span> : null}
            </Link>
          </div>
          {!todas && (
            <nav className="flex gap-1 border-b border-linha px-2 py-1.5" aria-label="Filtro">
              {FILTROS.map((x) => (
                <Link key={x.id} href={`/conversas?f=${x.id}${selecionado ? `&n=${selecionado}` : ""}`} className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ${f === x.id ? "bg-[var(--wa-selecionado)] text-tinta" : "text-tinta-3 hover:bg-rebaixo"}`}>
                  {x.nome}
                </Link>
              ))}
            </nav>
          )}
          <ul className="min-h-0 flex-1 overflow-y-auto rolagem-wa">
            {lista.length === 0 && (
              <li className="px-5 py-10 text-center text-[14px] text-tinta-3">
                {todas ? "Ainda não chegou mensagem de fora da esteira. As novas aparecem aqui assim que chegarem." : "Nenhuma conversa aqui."}
              </li>
            )}
            {lista.map((x) => {
              const sel = x.avulsa ? x.chave === `a-${avulsaId}` : x.chave === `n-${selecionado}`;
              const novo = x.naoLidas > 0;
              return (
                <li key={x.chave}>
                  <Link href={x.href} className={`flex items-center gap-3 px-3.5 transition-colors ${sel ? "bg-[var(--wa-selecionado)]" : "hover:bg-[var(--wa-hover)]"}`}>
                    <Avatar nome={x.nome} tamanho={46} />
                    <span className="min-w-0 flex-1 border-b border-linha/70 py-3">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[15.5px] font-medium">{x.nome}</span>
                          {x.avulsa && <span className="selo shrink-0 px-1.5 py-0 text-[10px]">fora da esteira</span>}
                        </span>
                        <span className={`num shrink-0 text-[12px] ${novo ? "font-semibold text-[var(--wa-ok)]" : "text-tinta-3"}`}>{mesmoDia(x.em, new Date()) ? hora(x.em) : x.em.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: FUSO })}</span>
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5">
                        {x.nossa && <CheckCheck className="h-4 w-4 shrink-0 text-[var(--wa-check)]" />}
                        {x.audio && !x.previa.startsWith("🎤") && <Mic className="h-3.5 w-3.5 shrink-0 text-tinta-3" />}
                        {x.automatica && <Bot className="h-3.5 w-3.5 shrink-0 text-[var(--wa-auto)]" aria-label="resposta automática" />}
                        <span className={`min-w-0 flex-1 truncate text-[13.5px] ${novo ? "text-tinta" : "text-tinta-3"}`}>{x.previa}</span>
                        {x.rascunho && <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--wa-ia)]" aria-label="rascunho da IA" />}
                        {x.pausada && <Pause className="h-3.5 w-3.5 shrink-0 text-alerta" aria-label="parada" />}
                        {novo && <span className="num grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-[var(--wa-verde)] px-1.5 text-[11px] font-bold text-[var(--wa-verde-texto)]">{x.naoLidas}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* conversa */}
        <section className={`min-h-0 flex-col ${aberta ? "flex" : "hidden lg:flex"}`}>
          {conversa ? (
            <>
              <header className="flex items-center gap-3 border-b border-linha bg-[var(--wa-selecionado)] px-3 py-2.5 sm:px-4">
                <Link href={q({})} className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 lg:hidden" aria-label="Voltar">
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <Avatar nome={conversa.nome} tamanho={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">{conversa.nome}</p>
                  <p className="flex flex-wrap items-center gap-x-2 text-[12px] text-tinta-3">
                    <span className="num">{numeroLegivel(conversa.whatsapp)}</span>
                    <SeloEtapa etapa={conversa.etapa} nome={NOME_ETAPA[conversa.etapa as Etapa] ?? conversa.etapa} />
                    {conversa.respostaAutomatica && <span className="text-[var(--wa-auto)]">tem robô de atendimento</span>}
                    {conversa.retomarEm && <span>IA volta a falar em {conversa.retomarEm.toLocaleDateString("pt-BR", { timeZone: FUSO })}</span>}
                  </p>
                </div>
                <form action={pausarConversa.bind(null, conversa.id, !conversa.conversaPausada)}>
                  <button className="btn btn-linha btn-sm" title={conversa.conversaPausada ? "Liberar conversa" : "Parar conversa"}>
                    {conversa.conversaPausada ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{conversa.conversaPausada ? "Liberar" : "Parar"}</span>
                  </button>
                </form>
                <Link href={`/negocios/${conversa.id}`} className="btn btn-linha btn-sm" title="Abrir a ficha">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ficha</span>
                </Link>
              </header>
              <div className="rolagem-wa min-h-0 flex-1 overflow-y-auto bg-[var(--wa-fundo)] px-3 py-4 sm:px-8">
                <div className="mx-auto max-w-[820px]">
                  {cfg.somenteTeste && <p className="mx-auto mb-3 w-fit rounded-[8px] bg-[var(--wa-aviso)] px-3 py-1.5 text-center text-[12px] font-semibold text-[var(--wa-aviso-texto)]">Modo teste: só sai mensagem para os números de teste</p>}
                  {itensNegocio.length === 0 && <Selo>Nenhuma mensagem ainda. Mande a primeira.</Selo>}
                  <Linha itens={itensNegocio} extra={rascunho ? <div className="mt-3"><Rascunho id={rascunho.id} texto={rascunho.texto} motivo={rascunho.transcricao} tokens={rascunho.tokens} temVoz={!!voz} /></div> : null} />
                  <RolarFim chave={String(conversa.eventos.length)} />
                </div>
              </div>
              <Escrever
                acao={enviarDoPainel.bind(null, conversa.id)}
                negocioId={conversa.id}
                temIa={!!ia}
                temVoz={!!voz}
                sugestao={conversa.previas[0] ? `Ex.: Fiz uma prévia para vocês: ${conversa.previas[0].linkPublico || `${base}/p/${conversa.previas[0].slug}`}` : undefined}
                bloqueio={envio && !envio.pode && ["pediu_parar", "conversa_parada", "descartado", "sem_whatsapp", "modo_teste"].includes(envio.motivo ?? "") ? envio.mensagem : null}
              />
            </>
          ) : avulsa ? (
            <>
              <header className="flex items-center gap-3 border-b border-linha bg-[var(--wa-selecionado)] px-3 py-2.5 sm:px-4">
                <Link href="/conversas?ver=todas" className="grid h-9 w-9 place-items-center rounded-full hover:bg-black/5 lg:hidden" aria-label="Voltar">
                  <ArrowLeft className="h-5 w-5" />
                </Link>
                <Avatar nome={avulsa.nome || avulsa.telefone || "?"} tamanho={40} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[16px] font-semibold">{avulsa.nome || numeroLegivel(avulsa.telefone) || avulsa.jid.split("@")[0]}</p>
                  <p className="text-[12px] text-tinta-3">
                    <span className="num">{numeroLegivel(avulsa.telefone) || avulsa.jid}</span> · fora da esteira
                  </p>
                </div>
                <Gaveta rotulo={<span className="flex items-center gap-1.5"><UserPlus className="h-3.5 w-3.5" /><span className="hidden sm:inline">Pôr na esteira</span></span>} icone={null} botao="btn btn-acao btn-sm" titulo="Pôr na esteira" descricao="Vira um negócio, com toda a conversa junto. A partir daí entra nas travas, na IA e no funil.">
                  <Form acao={virarNegocio.bind(null, avulsa.id)} className="flex flex-col gap-4">
                    <Campo rotulo="Nome do negócio">
                      <input name="nome" defaultValue={avulsa.nome ?? ""} className="campo" placeholder="Como o negócio se chama" />
                    </Campo>
                    <Enviar>Criar negócio</Enviar>
                  </Form>
                </Gaveta>
                <form action={apagarAvulsa.bind(null, avulsa.id)}>
                  <button className="btn btn-linha btn-sm" title="Tirar da lista (não apaga no WhatsApp)" aria-label="Tirar da lista">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </form>
              </header>
              <div className="rolagem-wa min-h-0 flex-1 overflow-y-auto bg-[var(--wa-fundo)] px-3 py-4 sm:px-8">
                <div className="mx-auto max-w-[820px]">
                  <Selo>Conversa de fora da esteira. Só você responde por aqui; a IA não entra.</Selo>
                  <Linha itens={itensAvulsa} />
                  <RolarFim chave={String(avulsa.mensagens.length)} />
                </div>
              </div>
              <Escrever acao={enviarNaAvulsa.bind(null, avulsa.id)} conversaId={avulsa.id} temVoz={!!voz} />
            </>
          ) : (
            <div className="m-auto flex max-w-[360px] flex-col items-center gap-3 px-6 py-16 text-center">
              <span className="icone-chip h-14 w-14 rounded-2xl">
                <Icone nome="conversas" className="h-6 w-6" />
              </span>
              <p className="display text-[20px]">Escolha uma conversa</p>
              <p className="text-[14px] text-tinta-3">
                As respostas novas ficam com a bolinha verde. Áudio chega com o texto embaixo, resposta automática ganha etiqueta, e o que a IA escreveu fica marcado com ✨.
              </p>
              <div className="mt-1 flex flex-wrap justify-center gap-2">
                <Link href="/esteira" className="btn btn-linha">
                  Abrir a esteira
                </Link>
                <Link href="/conversas?ver=todas" className="btn btn-linha">
                  Ver todas as conversas
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
