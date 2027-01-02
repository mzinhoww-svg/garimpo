"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Grava o microfone no navegador. Prefere Ogg/Opus (Firefox) e WebM/Opus
 * (Chrome, Edge): o servidor troca a caixa para Ogg e o WhatsApp recebe como
 * nota de voz. O Safari grava em MP4 (vai como arquivo de áudio).
 */
export function useGravador() {
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [nivel, setNivel] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const partes = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const relogio = useRef<number | null>(null);
  const quadro = useRef<number | null>(null);
  const contexto = useRef<AudioContext | null>(null);
  const fim = useRef<((b: Blob | null) => void) | null>(null);

  const limpar = useCallback(() => {
    if (relogio.current) window.clearInterval(relogio.current);
    if (quadro.current) cancelAnimationFrame(quadro.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    void contexto.current?.close().catch(() => {});
    stream.current = null;
    contexto.current = null;
    setGravando(false);
    setNivel(0);
  }, []);

  useEffect(() => limpar, [limpar]);

  const iniciar = useCallback(async () => {
    setErro(null);
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setErro("Este navegador não grava áudio. Use Chrome, Edge, Firefox ou Safari recentes.");
      return false;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      stream.current = s;
      const tipo = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(s, tipo ? { mimeType: tipo, audioBitsPerSecond: 32000 } : undefined);
      partes.current = [];
      r.ondataavailable = (e) => e.data.size && partes.current.push(e.data);
      r.onstop = () => {
        const b = partes.current.length ? new Blob(partes.current, { type: r.mimeType || tipo || "audio/webm" }) : null;
        fim.current?.(b);
        fim.current = null;
      };
      r.start();
      rec.current = r;
      setSegundos(0);
      setGravando(true);
      const ini = Date.now();
      relogio.current = window.setInterval(() => setSegundos(Math.floor((Date.now() - ini) / 1000)), 250);
      // Medidor de volume
      const ctx = new AudioContext();
      contexto.current = ctx;
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const passo = () => {
        an.getByteTimeDomainData(buf);
        let soma = 0;
        for (const v of buf) soma += (v - 128) ** 2;
        setNivel(Math.min(1, Math.sqrt(soma / buf.length) / 40));
        quadro.current = requestAnimationFrame(passo);
      };
      passo();
      return true;
    } catch (e) {
      limpar();
      setErro(e instanceof DOMException && e.name === "NotAllowedError" ? "O navegador bloqueou o microfone. Libere no cadeado da barra de endereço." : "Não consegui abrir o microfone.");
      return false;
    }
  }, [limpar]);

  const parar = useCallback(
    () =>
      new Promise<Blob | null>((ok) => {
        const r = rec.current;
        if (!r || r.state === "inactive") return ok(null);
        fim.current = (b) => {
          limpar();
          ok(b);
        };
        r.stop();
      }),
    [limpar],
  );

  const cancelar = useCallback(() => {
    fim.current = null;
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
    limpar();
  }, [limpar]);

  return { gravando, segundos, nivel, erro, iniciar, parar, cancelar };
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Barrinhas de volume enquanto grava. */
export function Ondas({ nivel, barras = 22 }: { nivel: number; barras?: number }) {
  return (
    <span className="flex h-6 flex-1 items-center gap-[3px]" aria-hidden>
      {Array.from({ length: barras }, (_, i) => {
        const fase = Math.sin(i * 1.7 + nivel * 9) * 0.5 + 0.5;
        return <span key={i} className="w-[3px] rounded-full bg-[var(--wa-ok)] transition-[height] duration-75" style={{ height: `${Math.max(12, Math.min(100, (0.2 + nivel * 1.6 * fase) * 100))}%` }} />;
      })}
    </span>
  );
}
