"use client";

import { Check, Crosshair, Loader2, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import { garimparAoRedor } from "@/acoes/operacao";
import { IconeNegocio } from "@/components/icone-negocio";
import { tipoDoNegocio } from "@/lib/icones-negocio";

export type AlvoMira = { id: string; nome: string; categoria: string | null; lat: number; lng: number; cidade: string | null };

/** Termo de busca de cada tipo de negócio (o que se digitaria no Maps). */
const TERMO_DO_TIPO: Record<string, string> = {
  odonto: "dentista",
  farmacia: "farmácia",
  saude: "clínica",
  barbearia: "barbearia",
  beleza: "salão de beleza",
  pet: "pet shop",
  academia: "academia",
  pizzaria: "pizzaria",
  lanchonete: "hamburgueria",
  cafe: "cafeteria",
  padaria: "padaria",
  sorvete: "açaí",
  bar: "bar",
  restaurante: "restaurante",
  mercado: "mercado",
  lavajato: "lava-jato",
  auto: "oficina mecânica",
  construcao: "material de construção",
  moda: "loja de roupas",
  otica: "ótica",
  joias: "joalheria",
  flores: "floricultura",
  creche: "escola infantil",
  escola: "escola de idiomas",
  hotel: "pousada",
  advocacia: "advogado",
  contabilidade: "contabilidade",
  imobiliaria: "imobiliária",
  foto: "fotógrafo",
  grafica: "gráfica",
  eletronicos: "assistência técnica de celular",
  moveis: "móveis planejados",
  eventos: "buffet",
  escritorio: "agência de marketing",
};

const RAIOS = [5, 10, 20, 50] as const;
const QUANTOS = [10, 20, 40] as const;

type Passo = { termo: string; estado: "esperando" | "rodando" | "ok" | "erro"; encontrados?: number; novos?: number; buscaId?: string; mensagem?: string };

const normal = (s: string) => s.trim().toLowerCase();

/**
 * Garimpar ao redor: um negócio do mapa vira o alvo e o Rastro varre o raio em volta dele,
 * no mesmo nicho, em outros nichos ou numa mistura sua. Um nicho por vez, com o andamento na tela.
 */
export function MiraGarimpo({
  alvo,
  raioKm,
  aoMudarRaio,
  aoFechar,
  aoVerBusca,
  aoRodar,
  categoriasConhecidas,
}: {
  aoRodar?: (rodando: boolean) => void;
  alvo: AlvoMira | null;
  raioKm: number;
  aoMudarRaio: (km: number) => void;
  aoFechar: () => void;
  aoVerBusca: (buscaId: string) => void;
  /** Categorias dos lugares já garimpados: viram as primeiras sugestões. */
  categoriasConhecidas: (string | null)[];
}) {
  const router = useRouter();
  const tipoAlvo = alvo ? tipoDoNegocio(alvo.categoria, alvo.nome) : null;
  const termoAlvo = alvo ? normal(alvo.categoria || (tipoAlvo && TERMO_DO_TIPO[tipoAlvo.id]) || "") : "";

  // Sugestões: primeiro os tipos que você mais garimpa, depois o resto do catálogo.
  const sugestoes = useMemo(() => {
    const conta = new Map<string, number>();
    for (const c of categoriasConhecidas) {
      const id = tipoDoNegocio(c, null).id;
      if (TERMO_DO_TIPO[id]) conta.set(id, (conta.get(id) ?? 0) + 1);
    }
    const ids = Object.keys(TERMO_DO_TIPO).sort((a, b) => (conta.get(b) ?? 0) - (conta.get(a) ?? 0));
    return ids.map((id) => TERMO_DO_TIPO[id]).filter((t) => t !== termoAlvo);
  }, [categoriasConhecidas, termoAlvo]);

  const [nichos, setNichos] = useState<string[]>(() => (termoAlvo ? [termoAlvo] : []));
  const [ultimoAlvo, setUltimoAlvo] = useState(alvo?.id);
  const [verTodos, setVerTodos] = useState(false);
  const [novo, setNovo] = useState("");
  const [quantos, setQuantos] = useState<number>(20);
  const [semSite, setSemSite] = useState(false);
  const [passos, setPassos] = useState<Passo[]>([]);
  const [rodando, setRodando] = useState(false);
  const parar = useRef(false);

  // Trocou o alvo (clique em outro negócio): o "mesmo tipo" passa a ser o dele.
  if (alvo?.id !== ultimoAlvo) {
    setUltimoAlvo(alvo?.id);
    if (!rodando) {
      setNichos(termoAlvo ? [termoAlvo] : []);
      setPassos([]);
    }
  }

  const alternar = (t: string) => setNichos((n) => (n.includes(t) ? n.filter((x) => x !== t) : [...n, t].slice(0, 8)));
  const adicionar = () => {
    const termos = novo
      .split(",")
      .map(normal)
      .filter((t) => t.length >= 2);
    if (!termos.length) return;
    setNichos((n) => [...n, ...termos.filter((t) => !n.includes(t))].slice(0, 8));
    setNovo("");
  };
  const predefinir = (qual: "mesmo" | "outros" | "mistura") => {
    if (qual === "mesmo") setNichos(termoAlvo ? [termoAlvo] : []);
    if (qual === "outros") setNichos(sugestoes.slice(0, 4));
    if (qual === "mistura") setNichos([...(termoAlvo ? [termoAlvo] : []), ...sugestoes.slice(0, 3)]);
  };

  async function garimpar() {
    if (!alvo || !nichos.length || rodando) return;
    parar.current = false;
    setRodando(true);
    aoRodar?.(true);
    const lista: Passo[] = nichos.map((termo) => ({ termo, estado: "esperando" }));
    setPassos(lista);
    for (let i = 0; i < lista.length; i++) {
      if (parar.current) break;
      setPassos((p) => p.map((x, j) => (j === i ? { ...x, estado: "rodando" } : x)));
      let r: Awaited<ReturnType<typeof garimparAoRedor>>;
      try {
        r = await garimparAoRedor({ termo: lista[i].termo, lat: alvo.lat, lng: alvo.lng, raioKm, limite: quantos, semSite, cidade: alvo.cidade ?? "", origem: alvo.nome });
      } catch (e) {
        r = { ok: false, mensagem: e instanceof Error && !e.message.includes("NEXT_REDIRECT") ? e.message : "Sua sessão pode ter expirado: recarregue a página." };
      }
      setPassos((p) =>
        p.map((x, j) =>
          j === i
            ? r.ok
              ? { ...x, estado: "ok", encontrados: r.encontrados ?? 0, novos: r.novos ?? 0, buscaId: r.buscaId, mensagem: r.avisos?.join(" · ") || undefined }
              : { ...x, estado: "erro", mensagem: r.mensagem }
            : x,
        ),
      );
    }
    setRodando(false);
    aoRodar?.(false);
    router.refresh();
  }

  const feitos = passos.filter((p) => p.estado === "ok");
  const totalAchados = feitos.reduce((s, p) => s + (p.encontrados ?? 0), 0);
  const totalNovos = feitos.reduce((s, p) => s + (p.novos ?? 0), 0);
  const visiveis = verTodos ? sugestoes : sugestoes.slice(0, 10);
  const chip = (ativo: boolean) =>
    `inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors ${
      ativo ? "border-acao bg-acao text-acao-texto" : "border-linha bg-superficie text-tinta-2 hover:border-linha-forte hover:text-tinta"
    }`;

  return (
    <section aria-label="Garimpar ao redor" className="caixa entra overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-linha px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-white" style={{ background: "#f97316" }}>
            <Crosshair className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[16px]">Garimpar ao redor</h2>
            {alvo ? (
              <p className="flex min-w-0 items-center gap-1.5 truncate text-[13px] text-tinta-3">
                Alvo: <IconeNegocio categoria={alvo.categoria} nome={alvo.nome} tamanho={18} /> <b className="truncate font-semibold text-tinta">{alvo.nome}</b>
              </p>
            ) : (
              <p className="text-[13px] text-tinta-3">Clique num negócio no mapa para ele virar o alvo.</p>
            )}
          </div>
        </div>
        <button type="button" onClick={aoFechar} disabled={rodando} className="rounded-lg p-1.5 text-tinta-3 hover:bg-rebaixo hover:text-tinta disabled:opacity-40" aria-label="Fechar mira">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          <fieldset disabled={rodando} className="min-w-0">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-tinta-3">Raio em volta do alvo</p>
            <div role="radiogroup" aria-label="Raio" className="flex flex-wrap gap-1.5">
              {RAIOS.map((km) => (
                <button key={km} type="button" role="radio" aria-checked={raioKm === km} onClick={() => aoMudarRaio(km)} className={chip(raioKm === km)}>
                  <span className="num">{km} km</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset disabled={rodando} className="min-w-0">
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-tinta-3">Nichos ({nichos.length}/8)</p>
            <div className="mb-3 flex flex-wrap gap-1.5 text-[12px]">
              <button type="button" className="btn btn-linha btn-sm" onClick={() => predefinir("mesmo")} disabled={!termoAlvo}>
                Mesmo tipo
              </button>
              <button type="button" className="btn btn-linha btn-sm" onClick={() => predefinir("outros")}>
                Outros nichos
              </button>
              <button type="button" className="btn btn-linha btn-sm" onClick={() => predefinir("mistura")}>
                Mistura
              </button>
              <button type="button" className="btn btn-fantasma btn-sm" onClick={() => setNichos([])} disabled={!nichos.length}>
                Limpar
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {termoAlvo && (
                <button type="button" aria-pressed={nichos.includes(termoAlvo)} onClick={() => alternar(termoAlvo)} className={chip(nichos.includes(termoAlvo))}>
                  {nichos.includes(termoAlvo) && <Check className="h-3.5 w-3.5" />}
                  {termoAlvo} <span className="opacity-70">· do alvo</span>
                </button>
              )}
              {nichos
                .filter((n) => n !== termoAlvo && !visiveis.includes(n))
                .map((n) => (
                  <button key={n} type="button" aria-pressed onClick={() => alternar(n)} className={chip(true)}>
                    <Check className="h-3.5 w-3.5" />
                    {n}
                  </button>
                ))}
              {visiveis.map((t) => (
                <button key={t} type="button" aria-pressed={nichos.includes(t)} onClick={() => alternar(t)} className={chip(nichos.includes(t))}>
                  {nichos.includes(t) && <Check className="h-3.5 w-3.5" />}
                  {t}
                </button>
              ))}
              {sugestoes.length > 10 && (
                <button type="button" onClick={() => setVerTodos((v) => !v)} className="h-8 px-2 text-[13px] font-medium text-tinta-3 underline-offset-2 hover:text-tinta hover:underline">
                  {verTodos ? "menos" : `+${sugestoes.length - 10} nichos`}
                </button>
              )}
            </div>
            <form
              className="mt-3 flex max-w-[460px] gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                adicionar();
              }}
            >
              <input value={novo} onChange={(e) => setNovo(e.target.value)} maxLength={100} placeholder="Nicho seu: ex. estúdio de pilates, vidraçaria" aria-label="Nicho personalizado" className="campo h-9 flex-1 text-[13px]" />
              <button type="submit" className="btn btn-linha btn-sm h-9" disabled={novo.trim().length < 2}>
                <Plus className="h-3.5 w-3.5" /> Pôr
              </button>
            </form>
          </fieldset>

          <fieldset disabled={rodando} className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 border-t border-linha pt-5">
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-tinta-3">Até</span>
              <div role="radiogroup" aria-label="Quantos por nicho" className="inline-flex rounded-[10px] border border-linha bg-rebaixo p-0.5">
                {QUANTOS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    role="radio"
                    aria-checked={quantos === q}
                    onClick={() => setQuantos(q)}
                    className={`num h-7 rounded-[8px] px-2.5 text-[13px] font-medium ${quantos === q ? "bg-acao text-acao-texto" : "text-tinta-2 hover:text-tinta"}`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <span className="text-[13px] text-tinta-3">por nicho</span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-tinta-2">
              <input type="checkbox" checked={semSite} onChange={(e) => setSemSite(e.target.checked)} className="h-4 w-4 accent-[var(--acao)]" />
              Só quem não tem site
            </label>
          </fieldset>
        </div>

        {/* Disparo e andamento */}
        <div className="flex flex-col gap-3 self-start rounded-[14px] border border-linha bg-rebaixo p-4">
          <p className="text-[13px] text-tinta-2">
            {alvo ? (
              <>
                <b className="num font-semibold text-tinta">{nichos.length}</b> {nichos.length === 1 ? "nicho" : "nichos"} num raio de <b className="num font-semibold text-tinta">{raioKm} km</b>, até{" "}
                <span className="num">{quantos}</span> cada. Tudo fica guardado aqui em Oportunidades.
              </>
            ) : (
              "Escolha o alvo no mapa: qualquer negócio serve de centro."
            )}
          </p>
          {rodando ? (
            <button type="button" className="btn btn-linha w-full" onClick={() => (parar.current = true)}>
              Parar depois deste nicho
            </button>
          ) : (
            <button type="button" className="btn btn-acao w-full" onClick={garimpar} disabled={!alvo || !nichos.length}>
              <Crosshair className="h-4 w-4" /> Garimpar
            </button>
          )}
          {passos.length > 0 && (
            <ol className="space-y-1.5 text-[13px]" aria-live="polite">
              {passos.map((p) => (
                <li key={p.termo} className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center">
                    {p.estado === "rodando" ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-tinta-2" />
                    ) : p.estado === "ok" ? (
                      <Check className="h-3.5 w-3.5 text-ok" />
                    ) : p.estado === "erro" ? (
                      <X className="h-3.5 w-3.5 text-erro" />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-tinta-3/50" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={p.estado === "esperando" ? "text-tinta-3" : "text-tinta"}>{p.termo}</span>
                    {p.estado === "ok" && (
                      <>
                        {" "}
                        <span className="num text-tinta-3">
                          · {p.encontrados} {p.encontrados === 1 ? "lugar" : "lugares"}
                          {p.novos ? `, ${p.novos} novos` : ""}
                        </span>
                        {p.buscaId && (
                          <button type="button" className="link ml-1.5 text-[12px]" onClick={() => aoVerBusca(p.buscaId!)}>
                            ver
                          </button>
                        )}
                      </>
                    )}
                    {p.mensagem && <span className={`block text-[12px] ${p.estado === "erro" ? "text-erro" : "text-tinta-3"}`}>{p.mensagem}</span>}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {!rodando && feitos.length > 0 && (
            <p className="border-t border-linha pt-2.5 text-[13px] text-tinta-2">
              <b className="num font-semibold text-tinta">{totalAchados}</b> lugares no raio, <b className="num font-semibold text-ok">{totalNovos}</b> que você ainda não tinha.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
