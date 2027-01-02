"use client";

import { Check, Mic, Pause, Play, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";

import { decidirRascunho, transcreverDeNovo } from "@/acoes/conversas";

const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00");

/** Player de nota de voz no jeito do WhatsApp: play, barrinha, duração. */
export function PlayerAudio({ src, nossa }: { src: string; nossa: boolean }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [tocando, setTocando] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [erro, setErro] = useState(false);
  const [vel, setVel] = useState(1);

  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    const t = () => setPos(a.currentTime);
    const d = () => {
      // ogg às vezes chega com duração Infinity: força o navegador a medir.
      if (a.duration === Infinity) {
        a.currentTime = 1e9;
        a.ondurationchange = () => {
          a.ondurationchange = null;
          a.currentTime = 0;
          setDur(a.duration);
        };
      } else setDur(a.duration);
    };
    const fim = () => {
      setTocando(false);
      setPos(0);
    };
    a.addEventListener("timeupdate", t);
    a.addEventListener("loadedmetadata", d);
    // Metadados já carregados antes do efeito (cache): mede agora.
    if (a.readyState >= 1) d();
    a.addEventListener("ended", fim);
    a.addEventListener("error", () => setErro(true));
    return () => {
      a.removeEventListener("timeupdate", t);
      a.removeEventListener("loadedmetadata", d);
      a.removeEventListener("ended", fim);
    };
  }, []);

  const alternar = () => {
    const a = ref.current;
    if (!a) return;
    if (a.paused) void a.play().then(() => setTocando(true)).catch(() => setErro(true));
    else {
      a.pause();
      setTocando(false);
    }
  };
  const pct = dur > 0 ? Math.min(100, (pos / dur) * 100) : 0;

  return (
    <div className="flex w-[min(260px,62vw)] items-center gap-2.5 px-1 py-1">
      <audio ref={ref} src={src} preload="metadata" />
      <button type="button" onClick={alternar} disabled={erro} aria-label={tocando ? "Pausar áudio" : "Ouvir áudio"} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--wa-selo-texto)] transition-transform active:scale-95 disabled:opacity-40">
        {tocando ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 translate-x-px fill-current" />}
      </button>
      <div className="min-w-0 flex-1">
        <div
          className="relative h-1 cursor-pointer rounded-full bg-[var(--wa-borda)]"
          onClick={(e) => {
            const a = ref.current;
            if (!a || !dur) return;
            const r = e.currentTarget.getBoundingClientRect();
            a.currentTime = ((e.clientX - r.left) / r.width) * dur;
          }}
        >
          <div className={`absolute inset-y-0 left-0 rounded-full ${nossa ? "bg-[var(--wa-check)]" : "bg-[var(--wa-ok)]"}`} style={{ width: `${pct}%` }} />
          <div className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${nossa ? "bg-[var(--wa-check)]" : "bg-[var(--wa-ok)]"}`} style={{ left: `${pct}%` }} />
        </div>
        <p className="num mt-1.5 flex justify-between text-[11px] text-[var(--wa-meta)]">
          <span>{erro ? "arquivo indisponível" : mmss(tocando || pos ? pos : dur)}</span>
          <button
            type="button"
            className="rounded px-1 font-semibold hover:bg-black/5"
            onClick={() => {
              const n = vel === 1 ? 1.5 : vel === 1.5 ? 2 : 1;
              setVel(n);
              if (ref.current) ref.current.playbackRate = n;
            }}
          >
            {vel}×
          </button>
        </p>
      </div>
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${nossa ? "bg-[var(--wa-ok)]/15 text-[var(--wa-ok)]" : "bg-[var(--wa-borda)]/40 text-[var(--wa-selo-texto)]"}`}>
        <Mic className="h-4 w-4" />
      </span>
    </div>
  );
}

export function BotaoTranscrever({ eventoId }: { eventoId: string }) {
  const [r, setR] = useState<string | null>(null);
  const [rodando, iniciar] = useTransition();
  const router = useRouter();
  return (
    <span className="flex flex-wrap items-center gap-2 px-1.5 pt-1 text-[12px]">
      <button
        type="button"
        disabled={rodando}
        className="inline-flex items-center gap-1 font-semibold text-[var(--wa-link)] disabled:opacity-60"
        onClick={() =>
          iniciar(async () => {
            const x = await transcreverDeNovo(eventoId);
            setR(x?.ok ? null : (x?.mensagem ?? "Falhou."));
            if (x?.ok) router.refresh();
          })
        }
      >
        <RefreshCw className={`h-3 w-3 ${rodando ? "animate-spin" : ""}`} />
        {rodando ? "Transcrevendo…" : "Transcrever"}
      </button>
      {r && <span className="text-erro">{r}</span>}
    </span>
  );
}

/** Rascunho da IA: o dono lê, edita se quiser e envia (ou descarta). */
export function Rascunho({ id, texto, motivo, tokens, temVoz }: { id: string; texto: string; motivo: string | null; tokens: number | null; temVoz: boolean }) {
  const [enviarR, enviar] = useActionState(decidirRascunho.bind(null, id, "enviar"), null);
  const [, descartar] = useActionState(decidirRascunho.bind(null, id, "descartar"), null);
  const [valor, setValor] = useState(texto);
  const router = useRouter();
  useEffect(() => {
    if (enviarR?.ok) router.refresh();
  }, [enviarR, router]);
  return (
    <div className="flex justify-end">
      <form action={enviar} className="w-[min(440px,88%)] rounded-[10px] rounded-tr-none border-2 border-dashed border-[var(--wa-ia)] bg-[var(--wa-recebida)] p-2 text-[var(--wa-recebida-texto)] shadow-sm">
        <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[12px] font-semibold text-[var(--wa-ia)]">
          <Sparkles className="h-3.5 w-3.5" /> Rascunho da IA{tokens ? <span className="num font-normal opacity-70">· {tokens.toLocaleString("pt-BR")} tokens</span> : null}
        </p>
        <textarea name="texto" value={valor} onChange={(e) => setValor(e.target.value)} rows={Math.min(8, Math.max(2, Math.ceil(valor.length / 46)))} className="w-full resize-none rounded-md bg-transparent px-1 text-[14.5px] leading-snug outline-none focus:bg-black/[0.03]" />
        {motivo && <p className="px-1 text-[12px] text-[var(--wa-meta)]">{motivo}</p>}
        {enviarR && !enviarR.ok && <p className="px-1 pt-1 text-[12px] text-erro">{enviarR.mensagem}</p>}
        <div className="mt-2 flex items-center gap-2">
          <button className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--wa-verde)] text-[14px] font-bold text-[var(--wa-verde-texto)] hover:brightness-95">
            <Check className="h-4 w-4" /> Enviar
          </button>
          {temVoz && (
            <label className="flex items-center gap-1.5 text-[12px] text-[var(--wa-selo-texto)]">
              <input type="checkbox" name="audio" value="1" className="accent-[var(--wa-verde)]" /> em áudio
            </label>
          )}
          <button formAction={descartar} aria-label="Descartar rascunho" className="grid h-9 w-9 place-items-center rounded-full border border-[var(--wa-borda)] text-[var(--wa-selo-texto)] hover:bg-black/5">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
