"use client";

import { Check, ChevronLeft, ChevronRight, Clock, Crosshair, ExternalLink, Flame, Globe, History, MapPin, Phone, Search, Star, Trash2 } from "lucide-react";
import { FUSO } from "@/lib/regras";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { IconeFonte } from "@/components/fontes-rastro";
import { IconeNegocio } from "@/components/icone-negocio";
import { MiraGarimpo, type AlvoMira } from "@/components/mira-garimpo";
import { adicionarLugar, apagarBusca, marcarStatusNoMapa } from "@/acoes/operacao";
import {
  ehQuente,
  idLugar,
  MapaRastro,
  resolverEtapa,
  scoreOportunidade,
  statusTerritorial,
  temCelular,
  type AreaBusca,
  type LugarBusca,
  type StatusOverride,
} from "@/components/mapa-rastro";
import type { BuscaResumo, Pista } from "@/lib/oportunidades";
import { classificarSite, temSiteProprio } from "@/lib/site";

const NOME_FONTE: Record<string, string> = { rastro: "Rastro", google_places: "Google Places", serper: "Serper", osm: "OpenStreetMap" };
/** Pontos no mapa ao mesmo tempo: acima disso o navegador sofre. A lista mostra tudo. */
const MAX_MAPA = 700;
/** Divide por 2 e por 3: as páginas fecham certinho nas grades de 2 e 3 colunas. */
const POR_PAGINA = 24;

type Etapa = "ENCONTRADO" | "CONTATADO" | "RESPONDEU" | "FECHADO" | "DESCARTADO";
type Ordem = "chance" | "recentes" | "vistos";
type Status = "todos" | "virgem" | "esteira";

const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: FUSO });
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: FUSO });

type LugarPista = LugarBusca & { pista: Pista };

export function PainelOportunidades({ pistas, buscas: buscasIniciais, total, cortado, pesoSite = "forte", buscaInicial }: { pistas: Pista[]; buscas: BuscaResumo[]; total: number; cortado: boolean; pesoSite?: "forte" | "medio" | "neutro"; buscaInicial?: string }) {
  // Voltou para a aba (ex.: buscou no Rastro em outra aba): puxa o que chegou de novo, no máximo a cada 15 s.
  const roteador = useRouter();
  useEffect(() => {
    let ultima = Date.now();
    const atualizar = () => {
      if (document.visibilityState !== "visible" || Date.now() - ultima < 15_000) return;
      ultima = Date.now();
      roteador.refresh();
    };
    document.addEventListener("visibilitychange", atualizar);
    window.addEventListener("focus", atualizar);
    return () => {
      document.removeEventListener("visibilitychange", atualizar);
      window.removeEventListener("focus", atualizar);
    };
  }, [roteador]);
  const [buscas, setBuscas] = useState(buscasIniciais);
  // Buscas novas do servidor (ex.: depois de garimpar ao redor) entram na lista.
  const [buscasRecebidas, setBuscasRecebidas] = useState(buscasIniciais);
  if (buscasRecebidas !== buscasIniciais) {
    setBuscasRecebidas(buscasIniciais);
    setBuscas(buscasIniciais);
  }
  const [aba, setAba] = useState<"lugares" | "buscas">("lugares");
  // Veio do Rastro com ?busca=: já abre filtrado naquela busca.
  const [buscaId, setBuscaId] = useState<string>(buscaInicial && buscasIniciais.some((b) => b.id === buscaInicial) ? buscaInicial : "todas");
  const [cidade, setCidade] = useState<string>("todas");
  const [texto, setTexto] = useState("");
  const [status, setStatus] = useState<Status>("todos");
  const [soQuentes, setSoQuentes] = useState(false);
  const [soSemSite, setSoSemSite] = useState(false);
  const [soCelular, setSoCelular] = useState(false);
  const [ordem, setOrdem] = useState<Ordem>("chance");

  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [destacadoId, setDestacadoId] = useState<string | null>(null);
  const [adicionados, setAdicionados] = useState<Record<string, string>>({});
  const [statusOverrides, setStatusOverrides] = useState<Record<string, StatusOverride>>({});
  const [adicionandoId, setAdicionandoId] = useState<string | null>(null);
  const [marcandoId, setMarcandoId] = useState<string | null>(null);
  const [apagados, setApagados] = useState<Set<string>>(new Set());
  const [, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  const avisar = (texto: string, erro = false) => {
    setAviso({ texto, erro });
    setTimeout(() => setAviso((a) => (a?.texto === texto ? null : a)), 4000);
  };
  /** Ação do servidor nunca derruba a página: erro vira aviso. */
  const falhou = (e: unknown) => avisar(e instanceof Error && e.message && !e.message.includes("NEXT_REDIRECT") ? `Não deu certo: ${e.message}` : "Não deu certo. Sua sessão pode ter expirado: recarregue a página.", true);

  const categoriasConhecidas = useMemo(() => pistas.map((p) => p.categoria), [pistas]);
  const buscaPorId = useMemo(() => new Map(buscas.map((b) => [b.id, b])), [buscas]);

  // Área varrida por cada busca: centro dos lugares que ela achou e raio até o mais distante.
  const areas = useMemo<AreaBusca[]>(() => {
    const porBusca = new Map<string, [number, number][]>();
    for (const p of pistas) {
      if (p.latitude == null || p.longitude == null) continue;
      for (const b of p.buscas) {
        if (!porBusca.has(b)) porBusca.set(b, []);
        porBusca.get(b)!.push([p.longitude, p.latitude]);
      }
    }
    const metros = (a: [number, number], b: [number, number]) => {
      const r = Math.PI / 180;
      const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
      const y = (b[1] - a[1]) * r;
      return Math.sqrt(x * x + y * y) * 6_371_000;
    };
    return buscas
      .filter((b) => buscaId === "todas" || b.id === buscaId)
      .flatMap((b) => {
        const pts = porBusca.get(b.id);
        if (!pts?.length) return [];
        const centro: [number, number] = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
        const raioM = Math.max(300, Math.max(...pts.map((p) => metros(centro, p))) * 1.12);
        return [{ id: b.id, rotulo: `${b.termo} · ${pts.length}`, centro, raioM }];
      });
  }, [pistas, buscas, buscaId]);

  const todos: LugarPista[] = useMemo(
    () =>
      pistas
        // Igual ao servidor: apagar a busca não apaga quem já está na esteira.
        .filter((p) => !!p.negocioId || !p.buscas.length || p.buscas.some((b) => !apagados.has(b)))
        .map((p) => ({
          id: p.id,
          placeId: p.placeId,
          nome: p.nome,
          endereco: p.endereco,
          nota: p.nota,
          totalAvaliacoes: p.totalAvaliacoes,
          site: p.site,
          telefone: p.telefone,
          linkMaps: p.linkMaps,
          categoria: p.categoria,
          latitude: p.latitude,
          longitude: p.longitude,
          fontes: p.fontes,
          jaTem: !!p.negocioId,
          negocioId: p.negocioId ?? undefined,
          etapa: p.etapa,
          contatadoEm: p.contatadoEm,
          etapaEm: p.etapaEm,
          pista: p,
        })),
    [pistas, apagados],
  );

  const cidades = useMemo(() => {
    const c = new Map<string, number>();
    for (const l of todos) if (l.pista.cidade) c.set(l.pista.cidade, (c.get(l.pista.cidade) ?? 0) + 1);
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [todos]);

  const etapaDe = (l: LugarPista) => resolverEtapa(l, statusOverrides[idLugar(l)], adicionados[idLugar(l)]);

  const filtrados = useMemo(() => {
    const q = texto.trim().toLowerCase();
    const lista = todos.filter((l) => {
      if (buscaId !== "todas" && !l.pista.buscas.includes(buscaId)) return false;
      if (cidade !== "todas" && l.pista.cidade !== cidade) return false;
      const st = statusTerritorial(etapaDe(l));
      if (status === "virgem" && st !== "virgem") return false;
      if (status === "esteira" && st === "virgem") return false;
      if (soQuentes && !(ehQuente(l) || scoreOportunidade(l, pesoSite) >= 75)) return false;
      if (soSemSite && temSiteProprio(l.site)) return false;
      if (soCelular && !temCelular(l.telefone)) return false;
      if (q && !`${l.nome} ${l.categoria ?? ""} ${l.endereco ?? ""} ${l.telefone ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    const chave: Record<Ordem, (l: LugarPista) => number> = {
      chance: (l) => scoreOportunidade(l, pesoSite),
      recentes: (l) => new Date(l.pista.ultimaVez).getTime(),
      vistos: (l) => l.pista.vezes * 1000 + scoreOportunidade(l, pesoSite),
    };
    return [...lista].sort((a, b) => chave[ordem](b) - chave[ordem](a));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos, buscaId, cidade, status, soQuentes, soSemSite, soCelular, texto, ordem, statusOverrides, adicionados]);

  const noMapa = useMemo(() => filtrados.filter((l) => l.latitude != null && l.longitude != null).slice(0, MAX_MAPA), [filtrados]);
  const comPin = useMemo(() => filtrados.filter((l) => l.latitude != null && l.longitude != null).length, [filtrados]);

  const placar = useMemo(() => {
    let virgensQuentes = 0;
    let esteira = 0;
    let clientes = 0;
    for (const l of todos) {
      const st = statusTerritorial(etapaDe(l));
      if (st === "virgem" && (ehQuente(l) || scoreOportunidade(l, pesoSite) >= 75)) virgensQuentes++;
      else if (st === "cliente") clientes++;
      if (st !== "virgem") esteira++;
    }
    return { virgensQuentes, esteira, clientes };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todos, statusOverrides, adicionados]);

  function aoAdicionar(lugar: LugarBusca) {
    const l = lugar as LugarPista;
    const id = idLugar(l);
    setAdicionandoId(id);
    iniciar(async () => {
      try {
        const r = await adicionarLugar(semExtras(l), l.pista.cidade ?? "");
        if (!r?.ok) avisar(r?.mensagem || "Não entrou na esteira.", true);
        else avisar(`${l.nome}: ${r.mensagem ?? "entrou na esteira."}`);
        if (r?.ok && r.dados?.id) {
          const nid = String(r.dados.id);
          setAdicionados((prev) => ({ ...prev, [id]: nid }));
          setStatusOverrides((prev) => ({ ...prev, [id]: { negocioId: nid, etapa: String(r.dados?.etapa || "ENCONTRADO"), etapaEm: new Date().toISOString() } }));
        }
      } catch (e) {
        falhou(e);
      } finally {
        setAdicionandoId((atual) => (atual === id ? null : atual));
      }
    });
  }

  function aoMarcarStatus(lugar: LugarBusca, etapa: Etapa) {
    const l = lugar as LugarPista;
    const id = idLugar(l);
    const existente = statusOverrides[id]?.negocioId || adicionados[id] || l.negocioId;
    setMarcandoId(id);
    iniciar(async () => {
      try {
        const r = await marcarStatusNoMapa(semExtras(l), l.pista.cidade ?? "", etapa, existente);
        if (!r?.ok) avisar(r?.mensagem || "Não deu para marcar.", true);
        else avisar(`${l.nome}: ${{ ENCONTRADO: "na esteira", CONTATADO: "marcado como abordado", RESPONDEU: "marcado como respondeu", FECHADO: "virou cliente", DESCARTADO: "descartado" }[etapa]}.`);
        if (r?.ok && r.dados?.id) {
          const nid = String(r.dados.id);
          setAdicionados((prev) => ({ ...prev, [id]: nid }));
          setStatusOverrides((prev) => ({
            ...prev,
            [id]: {
              negocioId: nid,
              etapa: String(r.dados?.etapa || etapa),
              contatadoEm: (r.dados?.contatadoEm as string | null | undefined) ?? null,
              etapaEm: (r.dados?.etapaEm as string | null | undefined) ?? new Date().toISOString(),
            },
          }));
        }
      } catch (e) {
        falhou(e);
      } finally {
        setMarcandoId((atual) => (atual === id ? null : atual));
      }
    });
  }

  function aoApagarBusca(id: string) {
    setApagados((prev) => new Set(prev).add(id));
    setBuscas((prev) => prev.filter((b) => b.id !== id));
    if (buscaId === id) setBuscaId("todas");
    const antes = buscas;
    iniciar(async () => {
      try {
        const r = await apagarBusca(id);
        if (!r?.ok) throw new Error(r?.mensagem || "busca não apagada");
        avisar("Busca apagada. Os lugares que estão na esteira continuam aqui.");
      } catch (e) {
        // Volta como estava: a tela não pode mostrar apagado o que o servidor não apagou.
        setApagados((prev) => {
          const n = new Set(prev);
          n.delete(id);
          return n;
        });
        setBuscas(antes);
        falhou(e);
      }
    });
  }

  // Página volta para a 1 sempre que um filtro muda (sem efeito: a chave dos filtros decide).
  const chaveFiltro = [texto, cidade, status, ordem, soQuentes, soSemSite, soCelular, buscaId].join("|");
  const [pag, setPag] = useState({ chave: chaveFiltro, n: 0 });
  // Filtro mudou: grava a chave nova já na página 1 (senão, voltar ao filtro antigo ressuscitava a página antiga).
  if (pag.chave !== chaveFiltro) setPag({ chave: chaveFiltro, n: 0 });
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pagina = pag.chave === chaveFiltro ? Math.min(pag.n, totalPaginas - 1) : 0;
  const listaRef = useRef<HTMLDivElement>(null);
  const irPara = (n: number) => {
    setPag({ chave: chaveFiltro, n });
    listaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const daPagina = filtrados.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);

  // Garimpar ao redor: o alvo segue o negócio clicado enquanto a mira está aberta e parada.
  const [mira, setMira] = useState<{ aberta: boolean; alvo: AlvoMira | null; raioKm: number; rodando: boolean }>({ aberta: false, alvo: null, raioKm: 10, rodando: false });
  const miraRef = useRef<HTMLDivElement>(null);
  const alvoDe = (l: LugarBusca): AlvoMira | null =>
    l.latitude != null && l.longitude != null ? { id: idLugar(l), nome: l.nome, categoria: l.categoria, lat: l.latitude, lng: l.longitude, cidade: (l as LugarPista).pista?.cidade ?? null } : null;
  const [selVisto, setSelVisto] = useState(selecionadoId);
  if (selVisto !== selecionadoId) {
    setSelVisto(selecionadoId);
    if (mira.aberta && !mira.rodando && selecionadoId) {
      const l = todos.find((x) => idLugar(x) === selecionadoId);
      const a = l && alvoDe(l);
      if (a) setMira((m) => ({ ...m, alvo: a }));
    }
  }
  function abrirMira(l?: LugarBusca | null) {
    const alvo = l ? alvoDe(l) : null;
    setMira((m) => ({ ...m, aberta: true, alvo: alvo ?? m.alvo }));
    requestAnimationFrame(() => miraRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }

  const temFiltro = !!texto || cidade !== "todas" || status !== "todos" || soQuentes || soSemSite || soCelular || buscaId !== "todas";
  function limparFiltros() {
    setTexto("");
    setCidade("todas");
    setStatus("todos");
    setSoQuentes(false);
    setSoSemSite(false);
    setSoCelular(false);
    setBuscaId("todas");
  }

  function verBusca(id: string) {
    setBuscaId(id);
    setCidade("todas");
    setAba("lugares");
    setSelecionadoId(null);
  }

  const dossie = (lugar: LugarBusca) => {
    const p = (lugar as LugarPista).pista;
    if (!p) return null;
    const ondeApareceu = p.buscas.map((id) => buscaPorId.get(id)).filter((b): b is BuscaResumo => !!b);
    const eAlvo = mira.aberta && mira.alvo?.id === idLugar(lugar);
    return (
      <div className="mt-3 border-t border-linha pt-2.5 text-[12px] text-tinta-2">
        {lugar.latitude != null && (
          <button
            type="button"
            onClick={() => abrirMira(lugar)}
            disabled={mira.rodando}
            className={`btn btn-sm mb-3 w-full ${eAlvo ? "btn-linha" : "btn-acao"}`}
            style={eAlvo ? { borderColor: "#f97316", color: "#f97316" } : undefined}
          >
            <Crosshair className="h-3.5 w-3.5" /> {eAlvo ? "É o alvo: ajuste a mira embaixo do mapa" : "Garimpar ao redor deste"}
          </button>
        )}
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-tinta-3">Pistas</p>
        <p>
          Apareceu em <b className="num font-semibold text-tinta">{p.vezes}</b> {p.vezes === 1 ? "busca" : "buscas"} · visto pela 1ª vez em{" "}
          <span className="num">{data(p.primeiraVez)}</span>
        </p>
        {p.fontes.length > 0 && (
          <p className="mt-1">
            <span className="mr-1 inline-flex translate-y-[3px] items-center gap-0.5">
              {p.fontes.map((f) => (
                <IconeFonte key={f} id={f} tamanho={10} />
              ))}
            </span>
            Achado por {p.fontes.map((f) => NOME_FONTE[f] ?? f).join(", ")}
            {p.fontes.length > 1 && <span className="text-ok"> · confirmado em {p.fontes.length} fontes</span>}
          </p>
        )}
        {ondeApareceu.length > 0 && (
          <ul className="mt-1.5 space-y-0.5">
            {ondeApareceu.slice(0, 4).map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => verBusca(b.id)} className="link text-left text-[12px]">
                  “{b.termo}” em {b.cidade}
                </button>{" "}
                <span className="num text-tinta-3">{data(b.criadaEm)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  if (!todos.length) {
    return (
      <div className="caixa flex flex-col items-start gap-3 p-8">
        <p className="display text-[20px]">Nada garimpado ainda</p>
        <p className="max-w-[520px] text-[14px] text-tinta-3">
          Toda busca no Rastro fica guardada aqui, com todos os lugares que ela trouxe, mesmo os que você não pôs na esteira. Com o tempo vira o mapa de onde você já
          procurou e de quem ainda ninguém abordou.
        </p>
        <Link href="/rastro" className="btn btn-acao">
          Fazer a primeira busca
        </Link>
      </div>
    );
  }


  const buscaAtiva = buscaId !== "todas" ? buscaPorId.get(buscaId) : undefined;

  const placar_itens = [
    ["lugares", total],
    ["buscas", buscas.length],
    [cidades.length === 1 ? "cidade" : "cidades", cidades.length],
    ["virgens quentes", placar.virgensQuentes],
    ["na esteira", placar.esteira],
    [placar.clientes === 1 ? "cliente" : "clientes", placar.clientes],
  ] as const;

  return (
    <div className="space-y-5">
      {aviso && (
        <div
          role="status"
          className={`fixed bottom-5 left-1/2 z-50 max-w-[min(520px,calc(100vw-32px))] -translate-x-1/2 rounded-[12px] border px-4 py-2.5 text-[13px] font-medium shadow-[var(--sombra-alta)] ${
            aviso.erro ? "border-erro/40 bg-erro-suave text-erro" : "border-linha bg-superficie text-tinta"
          }`}
        >
          {aviso.texto}
        </div>
      )}
      {/* Placar em uma linha */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-tinta-3">
          {placar_itens.map(([rotulo, valor]) => (
            <span key={rotulo}>
              <b className="num font-semibold text-tinta">{valor.toLocaleString("pt-BR")}</b> {rotulo}
            </span>
          ))}
        </p>
        <button type="button" className="btn btn-acao btn-sm" onClick={() => abrirMira(selecionadoId ? todos.find((x) => idLugar(x) === selecionadoId) : null)} aria-expanded={mira.aberta}>
          <Crosshair className="h-3.5 w-3.5" /> Garimpar mais
        </button>
      </div>

      {/* Mapa primeiro */}
      <div>
        <MapaRastro
          lugares={noMapa}
          selecionadoId={selecionadoId}
          destacadoId={destacadoId}
          adicionados={adicionados}
          statusOverrides={statusOverrides}
          adicionandoId={adicionandoId}
          marcandoId={marcandoId}
          aoSelecionar={setSelecionadoId}
          aoDestacar={setDestacadoId}
          aoAdicionar={aoAdicionar}
          aoMarcarStatus={aoMarcarStatus}
          dossieExtra={dossie}
          areas={areas}
          pesoSite={pesoSite}
          mira={mira.aberta && mira.alvo ? { centro: [mira.alvo.lng, mira.alvo.lat], raioKm: mira.raioKm } : null}
          alturaClass="h-[440px] md:h-[540px] xl:h-[600px]"
        />
        {(comPin < filtrados.length || comPin > MAX_MAPA || cortado) && (
          <p className="mt-1.5 text-[12px] text-tinta-3">
            {comPin < filtrados.length && <>{(filtrados.length - comPin).toLocaleString("pt-BR")} sem coordenada não aparecem no mapa. </>}
            {comPin > MAX_MAPA && <>Mapa mostrando os {MAX_MAPA} primeiros de {comPin.toLocaleString("pt-BR")}: filtre por cidade ou busca para ver o resto. </>}
            {cortado && <>Carregados os {pistas.length.toLocaleString("pt-BR")} vistos por último de {total.toLocaleString("pt-BR")}.</>}
          </p>
        )}
      </div>

      {mira.aberta && (
        <div ref={miraRef} className="scroll-mt-4">
          <MiraGarimpo
            alvo={mira.alvo}
            raioKm={mira.raioKm}
            aoMudarRaio={(km) => setMira((m) => ({ ...m, raioKm: km }))}
            aoRodar={(rodando) => setMira((m) => ({ ...m, rodando }))}
            aoFechar={() => setMira((m) => ({ ...m, aberta: false, alvo: null }))}
            aoVerBusca={verBusca}
            categoriasConhecidas={categoriasConhecidas}
          />
        </div>
      )}

      {/* Abas, busca e filtros: uma caixa só, em duas linhas organizadas */}
      <div ref={listaRef} className="caixa scroll-mt-4 space-y-3 p-3 sm:p-3.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div role="tablist" className="inline-flex h-9 items-center gap-0.5 rounded-[10px] border border-linha bg-rebaixo p-0.5 text-[13px] font-medium">
            {(
              [
                ["lugares", "Lugares", filtrados.length],
                ["buscas", "Buscas", buscas.length],
              ] as const
            ).map(([id, rotulo, n]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={aba === id}
                onClick={() => setAba(id)}
                className={`h-full rounded-[8px] px-3 transition-colors ${aba === id ? "bg-superficie text-tinta shadow-sm" : "text-tinta-3 hover:text-tinta"}`}
              >
                {rotulo} <span className="num text-tinta-3">{n.toLocaleString("pt-BR")}</span>
              </button>
            ))}
          </div>
          {aba === "lugares" && (
            <label className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-[10px] border border-linha bg-superficie px-3 text-[13px] focus-within:border-linha-forte">
              <Search className="h-4 w-4 shrink-0 text-tinta-3" />
              <input
                type="search"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Nome, categoria, rua, telefone…"
                className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-tinta-3"
              />
            </label>
          )}
          {aba === "lugares" && temFiltro && (
            <button type="button" onClick={limparFiltros} className="btn btn-fantasma btn-sm h-9 text-tinta-3">
              Limpar filtros
            </button>
          )}
        </div>

        {aba === "lugares" && (
          <div className="flex flex-wrap items-center gap-2 border-t border-linha pt-3">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-tinta-3">Filtrar</span>
            <Seletor valor={cidade} aoMudar={setCidade} rotulo="Cidade">
              <option value="todas">Todas as cidades</option>
              {cidades.map(([c, n]) => (
                <option key={c} value={c}>
                  {c} ({n})
                </option>
              ))}
            </Seletor>
            <Seletor valor={status} aoMudar={(v) => setStatus(v as Status)} rotulo="Situação">
              <option value="todos">Virgens e abordados</option>
              <option value="virgem">Só virgens</option>
              <option value="esteira">Só na esteira</option>
            </Seletor>
            <span className="mx-1 hidden h-5 w-px bg-linha sm:block" aria-hidden />
            <Chip ativo={soQuentes} onClick={() => setSoQuentes((v) => !v)}>
              <Flame className="h-3.5 w-3.5" /> Quentes
            </Chip>
            <Chip ativo={soSemSite} onClick={() => setSoSemSite((v) => !v)}>
              <Globe className="h-3.5 w-3.5" /> Sem site
            </Chip>
            <Chip ativo={soCelular} onClick={() => setSoCelular((v) => !v)}>
              <Phone className="h-3.5 w-3.5" /> Celular
            </Chip>
            <span className="ml-auto flex items-center gap-2">
              <span className="text-[12px] text-tinta-3">Ordem</span>
              <Seletor valor={ordem} aoMudar={(v) => setOrdem(v as Ordem)} rotulo="Ordem">
                <option value="chance">Maior chance</option>
                <option value="recentes">Vistos por último</option>
                <option value="vistos">Mais vezes vistos</option>
              </Seletor>
            </span>
          </div>
        )}
      </div>

      {buscaAtiva && (
        <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-acao/30 bg-acao-suave px-3 py-2 text-[13px] text-acao">
          <History className="h-4 w-4" />
          Só a busca “{buscaAtiva.termo}” em {buscaAtiva.cidade}, de {dataHora(buscaAtiva.criadaEm)}
          <button type="button" onClick={() => setBuscaId("todas")} className="link ml-auto text-[13px] text-acao">
            Ver tudo
          </button>
        </div>
      )}

      {aba === "lugares" ? (
        <>
          {filtrados.length === 0 && <p className="caixa p-5 text-[14px] text-tinta-3">Nenhum lugar com esses filtros.</p>}
          <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {daPagina.map((l) => {
              const id = idLugar(l);
              return (
                <CartaoPista
                  key={id}
                  pesoSite={pesoSite}
                  lugar={l}
                  etapa={etapaDe(l)}
                  selecionado={selecionadoId === id}
                  ativo={destacadoId === id}
                  feitoId={statusOverrides[id]?.negocioId || adicionados[id] || l.negocioId}
                  rodando={adicionandoId === id}
                  aoDestacar={(sim) => setDestacadoId(sim ? id : null)}
                  aoFocar={() => {
                    setSelecionadoId(id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  aoAdicionar={() => aoAdicionar(l)}
                />
              );
            })}
          </ul>
          {totalPaginas > 1 && <Paginacao pagina={pagina} total={totalPaginas} itens={filtrados.length} porPagina={POR_PAGINA} aoIr={irPara} />}
        </>
      ) : (
        <ol className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {buscas.map((b) => (
            <LinhaBusca key={b.id} busca={b} ativa={b.id === buscaId} aoVer={() => { verBusca(b.id); window.scrollTo({ top: 0, behavior: "smooth" }); }} aoApagar={() => aoApagarBusca(b.id)} />
          ))}
        </ol>
      )}
    </div>
  );
}

/** Tira os campos da tela antes de mandar para a ação do servidor. */
function semExtras(l: LugarPista) {
  const { pista: _p, jaTem: _j, negocioId: _n, etapa: _e, contatadoEm: _c, etapaEm: _m, id: _i, ...lugar } = l;
  return lugar;
}

function Paginacao({ pagina, total, itens, porPagina, aoIr }: { pagina: number; total: number; itens: number; porPagina: number; aoIr: (n: number) => void }) {
  // 1 … 4 5 [6] 7 8 … 20
  const nums: (number | "…")[] = [];
  for (let i = 0; i < total; i++) {
    if (i === 0 || i === total - 1 || Math.abs(i - pagina) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const de = pagina * porPagina + 1;
  const ate = Math.min(itens, (pagina + 1) * porPagina);
  const botao = "grid h-8 min-w-8 place-items-center rounded-[8px] px-2 text-[13px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-40";
  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3 pt-1">
      <p className="num text-[12px] text-tinta-3">
        {de.toLocaleString("pt-BR")}–{ate.toLocaleString("pt-BR")} de {itens.toLocaleString("pt-BR")}
      </p>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => aoIr(pagina - 1)} disabled={pagina === 0} className={`${botao} text-tinta-2 hover:bg-rebaixo`} aria-label="Página anterior">
          <ChevronLeft className="h-4 w-4" />
        </button>
        {nums.map((n, i) =>
          n === "…" ? (
            <span key={`r${i}`} className="px-1 text-[13px] text-tinta-3">
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              onClick={() => aoIr(n)}
              aria-current={n === pagina ? "page" : undefined}
              className={`${botao} num ${n === pagina ? "bg-tinta text-superficie" : "text-tinta-2 hover:bg-rebaixo"}`}
            >
              {n + 1}
            </button>
          ),
        )}
        <button type="button" onClick={() => aoIr(pagina + 1)} disabled={pagina >= total - 1} className={`${botao} text-tinta-2 hover:bg-rebaixo`} aria-label="Próxima página">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </nav>
  );
}

function Seletor({ valor, aoMudar, rotulo, children }: { valor: string; aoMudar: (v: string) => void; rotulo: string; children: React.ReactNode }) {
  return (
    <select
      value={valor}
      onChange={(e) => aoMudar(e.target.value)}
      aria-label={rotulo}
      className="h-9 cursor-pointer rounded-[10px] border border-linha bg-superficie px-2.5 text-[13px] text-tinta-2 outline-none hover:border-linha-forte focus:border-linha-forte"
    >
      {children}
    </select>
  );
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={ativo}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-3 text-[13px] font-medium transition-colors ${
        ativo ? "border-acao/50 bg-acao-suave text-acao" : "border-linha bg-superficie text-tinta-2 hover:border-linha-forte"
      }`}
    >
      {children}
    </button>
  );
}

function LinhaBusca({ busca: b, ativa, aoVer, aoApagar }: { busca: BuscaResumo; ativa: boolean; aoVer: () => void; aoApagar: () => void }) {
  const [armado, setArmado] = useState(false);
  const falhas = Object.keys(b.erros);
  return (
    <li className={`caixa p-3.5 ${ativa ? "border-acao/50" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={aoVer} className="min-w-0 text-left">
          <p className="display truncate text-[15px] leading-snug">
            {b.termo} <span className="text-tinta-3">em {b.cidade}</span>
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[12px] text-tinta-3">
            <Clock className="h-3 w-3" />
            <span className="num">{dataHora(b.criadaEm)}</span>
            {b.autor && <> · {b.autor}</>}
          </p>
        </button>
        <button
          type="button"
          onClick={() => {
            if (armado) aoApagar();
            else {
              setArmado(true);
              setTimeout(() => setArmado(false), 3000);
            }
          }}
          className={`shrink-0 rounded-lg px-2 py-1 text-[12px] ${armado ? "bg-erro-suave font-semibold text-erro" : "text-tinta-3 hover:bg-rebaixo hover:text-tinta"}`}
          aria-label={`Apagar busca ${b.termo}`}
        >
          {armado ? "Apagar?" : <Trash2 className="h-3.5 w-3.5" />}
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <span className="selo num">{b.encontrados} achados</span>
        {b.novos > 0 && <span className="selo selo-ok num">{b.novos} novos</span>}
        {b.fontes.map((f) => (
          <span key={f} className="selo">
            {NOME_FONTE[f] ?? f}
          </span>
        ))}
        {b.parcial && <span className="selo selo-alerta">parcial</span>}
        {falhas.length > 0 && (
          <span className="selo selo-erro" title={Object.entries(b.erros).map(([f, m]) => `${NOME_FONTE[f] ?? f}: ${m}`).join("\n")}>
            {falhas.map((f) => NOME_FONTE[f] ?? f).join(", ")} falhou
          </span>
        )}
      </div>
    </li>
  );
}

function CartaoPista({
  lugar,
  etapa,
  selecionado,
  ativo,
  feitoId,
  rodando,
  aoDestacar,
  aoFocar,
  aoAdicionar,
  pesoSite,
}: {
  pesoSite: "forte" | "medio" | "neutro";
  lugar: LugarPista;
  etapa: string | null;
  selecionado: boolean;
  ativo: boolean;
  feitoId?: string;
  rodando: boolean;
  aoDestacar: (sim: boolean) => void;
  aoFocar: () => void;
  aoAdicionar: () => void;
}) {
  const p = lugar.pista;
  const temPin = lugar.latitude != null && lugar.longitude != null;
  const celular = temCelular(lugar.telefone);
  const score = scoreOportunidade(lugar, pesoSite);
  const st = statusTerritorial(etapa);
  const site = classificarSite(lugar.site);
  const rotulo = { cliente: "Cliente", respondeu: "Respondeu", abordado: "Abordado", esteira: "Na esteira", descartado: "Descartado", virgem: null }[st];

  return (
    <li
      onMouseEnter={() => aoDestacar(true)}
      onMouseLeave={() => aoDestacar(false)}
      onClick={() => temPin && aoFocar()}
      className={`caixa flex flex-col p-3.5 ${temPin ? "cursor-pointer" : ""} ${selecionado ? "border-acao ring-2 ring-acao/20" : ativo ? "border-linha-forte" : ""}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <IconeNegocio categoria={lugar.categoria} nome={lugar.nome} />
        <div className="min-w-0 flex-1">
          <p className="display truncate text-[15px] leading-snug">{lugar.nome}</p>
          <p className="mt-0.5 truncate text-[12px] text-tinta-3">
            {[lugar.categoria, p.cidade].filter(Boolean).join(" · ")}
          </p>
        </div>
        {lugar.nota !== null && (
          <span className="num inline-flex shrink-0 items-center gap-1 rounded-full bg-rebaixo px-2 py-0.5 text-[12px] font-medium">
            <Star className="h-3 w-3 fill-current text-alerta" />
            {lugar.nota.toLocaleString("pt-BR")}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {rotulo && <span className={`selo font-semibold ${st === "cliente" || st === "respondeu" ? "selo-ok" : st === "abordado" ? "selo-alerta" : ""}`}>{rotulo}</span>}
        <span className={`selo num ${score >= 78 ? "selo-ok" : ""}`}>{score}% chance</span>
        {site.tipo === "nenhum" ? (
          <span className="selo selo-ok">
            <Globe className="h-3 w-3" /> sem site
          </span>
        ) : (
          <a href={site.url} target="_blank" rel="noopener noreferrer" title={site.url} onClick={(e) => e.stopPropagation()} className={`selo max-w-full ${site.tipo === "social" ? "selo-ok" : ""}`}>
            <Globe className="h-3 w-3 shrink-0" />
            <span className="truncate">{site.tipo === "social" ? site.rotulo : site.exibicao}</span>
          </a>
        )}
        <span className={`selo ${!lugar.telefone ? "selo-erro" : celular ? "" : "selo-alerta"}`}>
          <Phone className="h-3 w-3" /> {!lugar.telefone ? "sem telefone" : celular ? "celular" : "fixo"}
        </span>
        {p.vezes > 1 && <span className="selo num" title="Em quantas buscas apareceu">visto {p.vezes}×</span>}
      </div>

      <div className="mt-auto flex items-center gap-1.5 pt-3" onClick={(e) => e.stopPropagation()}>
        {feitoId ? (
          <Link href={`/negocios/${feitoId}`} className="btn btn-linha btn-sm">
            <Check className="h-3.5 w-3.5 text-ok" /> Abrir ficha
          </Link>
        ) : (
          <button type="button" className="btn btn-acao btn-sm" disabled={rodando} onClick={aoAdicionar}>
            {rodando ? "Salvando…" : "Pôr na esteira"}
          </button>
        )}
        <span className="ml-auto flex items-center gap-0.5">
          {temPin && (
            <button type="button" onClick={aoFocar} title="Ver no mapa" aria-label="Ver no mapa" className="grid h-8 w-8 place-items-center rounded-[8px] text-tinta-3 hover:bg-rebaixo hover:text-tinta">
              <MapPin className="h-4 w-4" />
            </button>
          )}
          {lugar.linkMaps && (
            <a href={lugar.linkMaps} target="_blank" rel="noreferrer" title="Abrir no Google Maps" aria-label="Abrir no Google Maps" className="grid h-8 w-8 place-items-center rounded-[8px] text-tinta-3 hover:bg-rebaixo hover:text-tinta">
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </span>
      </div>
    </li>
  );
}
