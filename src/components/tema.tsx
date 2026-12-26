"use client";

import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export type Tema = "claro" | "escuro";

/** Tema que está valendo agora: o escolhido ou, sem escolha, o do sistema. */
export function temaAtual(): Tema {
  if (typeof document === "undefined") return "claro";
  const t = document.documentElement.dataset.tema;
  if (t === "claro" || t === "escuro") return t;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

/**
 * Troca o tema sem piscar: desliga as transições de cor (senão cada elemento muda num ritmo)
 * e, onde o navegador deixa, faz um fade único da tela inteira.
 */
export function aplicarTema(t: Tema) {
  const raiz = document.documentElement;
  const trocar = () => {
    raiz.dataset.tema = t;
    try {
      localStorage.setItem("garimpo:tema", t);
    } catch {
      /* sem armazenamento */
    }
    window.dispatchEvent(new CustomEvent("garimpo:tema", { detail: t }));
  };
  raiz.classList.add("sem-transicao");
  const doc = document as Document & { startViewTransition?: (f: () => void) => { finished: Promise<void> } };
  const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fim = () => requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.remove("sem-transicao")));
  if (doc.startViewTransition && !reduzir) doc.startViewTransition(trocar).finished.finally(fim);
  else {
    trocar();
    fim();
  }
}

/** Acompanha o tema (troca pelo botão, por outra aba ou pelo sistema). */
export function useTema(): Tema {
  const [tema, setTema] = useState<Tema>("claro");
  useEffect(() => {
    const ler = () => setTema(temaAtual());
    ler();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    window.addEventListener("garimpo:tema", ler);
    window.addEventListener("storage", ler);
    mq.addEventListener("change", ler);
    return () => {
      window.removeEventListener("garimpo:tema", ler);
      window.removeEventListener("storage", ler);
      mq.removeEventListener("change", ler);
    };
  }, []);
  return tema;
}

/** Pílula de tema: lua e sol, o ativo preenchido. */
export function PilulaTema({ className = "inline-flex", style }: { className?: string; style?: React.CSSProperties }) {
  const tema = useTema();
  return (
    <div role="radiogroup" aria-label="Tema" className={`items-center gap-1 rounded-full border border-linha bg-superficie p-1 shadow-[var(--sombra)] ${className}`} style={style}>
      {(
        [
          ["escuro", "Tema escuro", Moon],
          ["claro", "Tema claro", Sun],
        ] as const
      ).map(([id, nome, Ic]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={tema === id}
          aria-label={nome}
          title={nome}
          onClick={() => tema !== id && aplicarTema(id)}
          className={`grid h-8 w-8 place-items-center rounded-full transition-colors ${tema === id ? "bg-acao text-acao-texto" : "text-tinta-3 hover:text-tinta"}`}
        >
          <Ic className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}
