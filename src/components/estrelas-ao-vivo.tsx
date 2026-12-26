"use client";

import { ArrowUpRight, GitFork, RefreshCw, Sparkles, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { Atualizacao, Estrelas } from "@/lib/comunidade";
import { NOVIDADE_ATUAL, NOVIDADES } from "@/lib/novidades";

const A_CADA = 30_000;

function haQuanto(iso: string | null) {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

/** Número que anda até o valor novo, em vez de pular. */
function useContador(alvo: number) {
  const [v, setV] = useState(alvo);
  const atual = useRef(alvo);
  useEffect(() => {
    const de = atual.current;
    if (de === alvo) return;
    const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzir) {
      atual.current = alvo;
      setV(alvo);
      return;
    }
    const t0 = performance.now();
    const dur = Math.min(1400, 300 + Math.abs(alvo - de) * 40);
    let raf = 0;
    const passo = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const n = Math.round(de + (alvo - de) * (1 - Math.pow(1 - p, 3)));
      atual.current = n;
      setV(n);
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [alvo]);
  return v;
}

export function EstrelasAoVivo({ inicial, atualizacaoInicial }: { inicial: Estrelas | null; atualizacaoInicial: Atualizacao }) {
  const [dados, setDados] = useState(inicial);
  const [atualizacao, setAtualizacao] = useState(atualizacaoInicial);
  const [novas, setNovas] = useState(0);
  const [lendo, setLendo] = useState(false);
  // Começa do zero e sobe até o total: a primeira contagem já é "ao vivo".
  const [alvo, setAlvo] = useState(0);
  const contador = useContador(alvo);

  useEffect(() => {
    if (dados) setAlvo(dados.total);
  }, [dados]);

  useEffect(() => {
    try {
      localStorage.setItem("garimpo:novidade-vista", NOVIDADE_ATUAL);
      window.dispatchEvent(new Event("garimpo:novidade"));
    } catch {
      /* sem armazenamento */
    }
    let parado = false;
    const ler = async () => {
      if (document.hidden) return;
      setLendo(true);
      try {
        const r = await fetch("/api/comunidade", { cache: "no-store" });
        if (!r.ok) return;
        const j = (await r.json()) as { estrelas: Estrelas | null; atualizacao: Atualizacao };
        if (parado || !j.estrelas) return;
        setDados((antes) => {
          if (antes && j.estrelas!.total > antes.total) setNovas((n) => n + j.estrelas!.total - antes.total);
          return j.estrelas;
        });
        setAtualizacao(j.atualizacao);
      } catch {
        /* sem internet: tenta na próxima */
      } finally {
        setLendo(false);
      }
    };
    const t = setInterval(ler, A_CADA);
    document.addEventListener("visibilitychange", ler);
    return () => {
      parado = true;
      clearInterval(t);
      document.removeEventListener("visibilitychange", ler);
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Agradecimento + contador */}
      <section className="caixa hachura relative overflow-hidden px-6 py-10 text-center sm:px-10 sm:py-14">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-linha bg-superficie px-3 py-1 text-[12px] font-medium text-tinta-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-ok" />
          </span>
          ao vivo · atualiza a cada 30 s {lendo && <RefreshCw className="h-3 w-3 animate-spin text-tinta-3" />}
        </p>
        <h2 className="mx-auto mt-5 max-w-[22ch] text-[30px] leading-[1.05] sm:text-[42px]">Obrigado a cada pessoa que deu uma estrela.</h2>
        <p className="mx-auto mt-3 max-w-[54ch] text-[15px] text-tinta-3">O Garimpo é aberto e grátis. Cada estrela faz mais gente achar o projeto e é o que mantém ele andando.</p>
        {dados ? (
          <>
            <p className="num mt-8 flex items-center justify-center gap-3 text-[64px] font-semibold leading-none tracking-[-0.04em] sm:text-[88px]" aria-live="polite" aria-label={`${dados.total} estrelas`}>
              <Star className="h-12 w-12 fill-[#e3ad35] text-[#e3ad35] sm:h-16 sm:w-16" aria-hidden />
              {contador.toLocaleString("pt-BR")}
            </p>
            <p className="mt-2 text-[14px] text-tinta-3">
              estrelas no GitHub · <GitFork className="inline h-3.5 w-3.5" /> <span className="num">{dados.forks.toLocaleString("pt-BR")}</span> forks
              {novas > 0 && <span className="entra ml-2 rounded-full bg-ok-suave px-2 py-0.5 font-semibold text-ok">+{novas} desde que você abriu</span>}
            </p>
            <a href={dados.url} target="_blank" rel="noreferrer" className="btn btn-acao mt-6">
              <Star className="h-4 w-4" /> Dar uma estrela <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </>
        ) : (
          <p className="mt-8 text-[14px] text-tinta-3">Não consegui falar com o GitHub agora. Tento de novo em 30 s.</p>
        )}
      </section>

      {/* Cafezinho */}
      <a
        href="https://deidegraca.com.br"
        target="_blank"
        rel="noreferrer"
        className="cafe-cartao caixa group flex flex-col items-center gap-5 overflow-hidden p-6 text-center transition-transform hover:-translate-y-0.5 sm:flex-row sm:p-7 sm:text-left"
      >
        <span className="cafe" aria-hidden>
          <span className="cafe-vapor" />
          <span className="cafe-vapor" />
          <span className="cafe-vapor" />
          <span className="cafe-xicara">
            <span className="cafe-liquido" />
          </span>
          <span className="cafe-asa" />
          <span className="cafe-pires" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[20px] font-semibold tracking-[-0.02em]">Se o Garimpo te ajudou, me paga um cafezinho? ☕</span>
          <span className="mt-1.5 block text-[14px] text-tinta-3">Cada café mantém o projeto aberto, grátis e recebendo novidades. Qualquer valor ajuda.</span>
        </span>
        {/* Cor em style: o botão aparece mesmo se o CSS do dev chegar velho no navegador. */}
        <span
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-5 text-[14px] font-semibold shadow-[var(--sombra)] transition-[filter] group-hover:brightness-90"
          style={{ background: "#6f4e37", color: "#ffffff", display: "inline-flex", alignItems: "center", gap: 8, height: 44, paddingInline: 20, borderRadius: 999 }}
        >
          Pagar um café em deidegraca.com.br <ArrowUpRight className="h-4 w-4" />
        </span>
      </a>

      {/* Quem chegou por último */}
      {dados && dados.recentes.length > 0 && (
        <section className="caixa p-5 sm:p-6">
          <h2 className="text-[16px]">Quem chegou por último</h2>
          <p className="mt-1 text-[13px] text-tinta-3">As estrelas mais recentes. Valeu demais!</p>
          <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {dados.recentes.map((p, i) => (
              <li key={p.login}>
                <a href={`https://github.com/${p.login}`} target="_blank" rel="noreferrer" className={`flex items-center gap-2.5 rounded-[12px] border border-linha p-2 transition-colors hover:bg-rebaixo ${i === 0 && novas ? "entra border-[#e3ad35]/60" : ""}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.avatar} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 shrink-0 rounded-full bg-rebaixo" />
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] font-medium">{p.login}</span>
                    <span className="block text-[11px] text-tinta-3">{haQuanto(p.quando)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Novidades */}
      <section id="novidades" className="scroll-mt-6 space-y-4">
        <h2 className="flex items-center gap-2 text-[18px]">
          <Sparkles className="h-4 w-4 text-[#e3ad35]" /> Novidades
        </h2>
        {atualizacao && atualizacao.novos > 0 && (
          <div className="rounded-[14px] border border-acao/30 bg-acao-suave p-4 text-[14px]">
            <p className="font-semibold text-acao">
              Saiu atualização: {atualizacao.novos} {atualizacao.novos === 1 ? "mudança" : "mudanças"} no GitHub que ainda não estão aqui.
            </p>
            <ul className="mt-2 space-y-1 text-[13px] text-tinta-2">
              {atualizacao.commits.map((c) => (
                <li key={c.sha}>
                  <span className="num text-tinta-3">{c.sha}</span> {c.titulo}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] text-tinta-3">
              Para atualizar: <code className="num rounded bg-superficie px-1.5 py-0.5 text-tinta">git pull && npm install</code> e reinicie.{" "}
              <a href={atualizacao.url} target="_blank" rel="noreferrer" className="link">
                Ver no GitHub
              </a>
            </p>
          </div>
        )}
        {NOVIDADES.map((n) => (
          <article key={n.versao} className="caixa p-5 sm:p-6">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-tinta-3">
              Versão {n.versao} · <span className="num">{new Date(`${n.data}T12:00:00`).toLocaleDateString("pt-BR")}</span>
            </p>
            <h3 className="mt-1 text-[17px]">{n.titulo}</h3>
            <ul className="mt-3 space-y-1.5 text-[14px] text-tinta-2">
              {n.itens.map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-tinta-3" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
    </div>
  );
}
