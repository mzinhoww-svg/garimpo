"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export type Clique = { x: number; y: number; largura: number | null };

const VISTAS = {
  computador: { nome: "Computador", largura: 1280, icone: Monitor, cabe: (l: number | null) => (l ?? 1280) >= 640 },
  celular: { nome: "Celular", largura: 390, icone: Smartphone, cabe: (l: number | null) => (l ?? 1280) < 640 },
} as const;
type Vista = keyof typeof VISTAS;

/** Cores do calor: frio (azul) → quente (vermelho). */
function paleta() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 1;
  const g = c.getContext("2d")!;
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, "rgba(59,130,246,0)");
  gr.addColorStop(0.2, "#3b82f6");
  gr.addColorStop(0.45, "#22d3ee");
  gr.addColorStop(0.65, "#a3e635");
  gr.addColorStop(0.82, "#facc15");
  gr.addColorStop(1, "#ef4444");
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 1);
  return g.getImageData(0, 0, 256, 1).data;
}

function desenhar(canvas: HTMLCanvasElement, pontos: { x: number; y: number }[], raio: number) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!pontos.length) return;
  // Quanto mais clique no mesmo lugar, mais forte: cada um soma um pouco de opacidade.
  const forca = Math.min(0.5, Math.max(0.12, 3 / Math.sqrt(pontos.length + 4)));
  for (const p of pontos) {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, raio);
    g.addColorStop(0, `rgba(0,0,0,${forca})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(p.x - raio, p.y - raio, raio * 2, raio * 2);
  }
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cor = paleta();
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i];
    if (!a) continue;
    const k = a * 4;
    d[i - 3] = cor[k];
    d[i - 2] = cor[k + 1];
    d[i - 1] = cor[k + 2];
    d[i] = Math.min(235, 60 + a * 1.6);
  }
  ctx.putImageData(img, 0, 0);
}

/** A prévia de verdade, com o calor dos cliques por cima. */
export function MapaCalor({ html, cliques }: { html: string; cliques: Clique[] }) {
  const porVista = useMemo(() => ({ computador: cliques.filter((c) => VISTAS.computador.cabe(c.largura)).length, celular: cliques.filter((c) => VISTAS.celular.cabe(c.largura)).length }), [cliques]);
  const [vista, setVista] = useState<Vista>(porVista.celular > porVista.computador ? "celular" : "computador");
  const [altura, setAltura] = useState(900);
  const [caixaW, setCaixaW] = useState(800);
  const caixa = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLIFrameElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const v = VISTAS[vista];

  // A prévia roda isolada (sem acesso ao painel); só avisa a altura dela.
  const doc = useMemo(
    () =>
      html +
      `<script>(function(){function m(){parent.postMessage({garimpoAltura:Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0)},"*")}addEventListener("load",m);setTimeout(m,600);setTimeout(m,2000);try{new ResizeObserver(m).observe(document.documentElement)}catch(e){}})();</script>`,
    [html],
  );

  useEffect(() => {
    const ouvir = (e: MessageEvent) => {
      if (e.source !== quadro.current?.contentWindow) return;
      const h = Number((e.data as { garimpoAltura?: number })?.garimpoAltura);
      if (h > 100) setAltura(Math.min(h, 30000));
    };
    window.addEventListener("message", ouvir);
    return () => window.removeEventListener("message", ouvir);
  }, []);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCaixaW(el.clientWidth));
    ro.observe(el);
    setCaixaW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = tela.current;
    if (!c) return;
    c.width = v.largura;
    c.height = altura;
    const pontos = cliques.filter((p) => v.cabe(p.largura)).map((p) => ({ x: (p.x / 100) * v.largura, y: p.y }));
    desenhar(c, pontos, vista === "celular" ? 26 : 34);
  }, [cliques, altura, v, vista]);

  const escala = Math.min(1, caixaW / v.largura);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Tamanho da tela" className="inline-flex rounded-full border border-linha bg-rebaixo/60 p-1">
          {(Object.keys(VISTAS) as Vista[]).map((k) => {
            const I = VISTAS[k].icone;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={vista === k}
                onClick={() => setVista(k)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-colors ${vista === k ? "bg-superficie text-tinta shadow-[var(--sombra)]" : "text-tinta-3 hover:text-tinta"}`}
              >
                <I className="h-3.5 w-3.5" /> {VISTAS[k].nome} <span className="num text-tinta-3">{porVista[k]}</span>
              </button>
            );
          })}
        </div>
        <span className="flex items-center gap-2 text-[12px] text-tinta-3">
          pouco
          <span className="h-2 w-24 rounded-full" style={{ background: "linear-gradient(90deg,#3b82f6,#22d3ee,#a3e635,#facc15,#ef4444)" }} />
          muito
        </span>
      </div>
      <div ref={caixa} className="relative max-h-[760px] overflow-y-auto overflow-x-hidden rounded-[14px] border border-linha bg-rebaixo/40">
        <div className="relative mx-auto" style={{ width: v.largura * escala, height: altura * escala }}>
          <div className="absolute left-0 top-0 origin-top-left" style={{ width: v.largura, height: altura, transform: `scale(${escala})` }}>
            <iframe ref={quadro} title="Prévia" srcDoc={doc} sandbox="allow-scripts" className="pointer-events-none block border-0 bg-white" style={{ width: v.largura, height: altura }} />
            <canvas ref={tela} className="pointer-events-none absolute inset-0" style={{ width: v.largura, height: altura }} aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
}
