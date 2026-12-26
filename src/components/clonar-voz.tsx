"use client";

import { Mic, Square, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { clonarMinhaVoz } from "@/acoes/conversas";
import { mmss, Ondas, useGravador } from "@/components/gravador";

const ROTEIRO = `Oi, tudo bem? Aqui é quem cuida dos sites. Eu vi o seu negócio no Google e achei o trabalho de vocês muito bonito, então montei uma prévia de como ficaria uma página só sua, com os horários, as fotos e o botão do WhatsApp.

Se fizer sentido, eu te mando o link agora. Leva um minutinho para olhar. Qualquer dúvida, pode me chamar por aqui mesmo, tá? Obrigado e até já!`;

type Amostra = { id: number; arquivo: File; url: string; segundos: number | null };

/**
 * Clonar a própria voz (ElevenLabs, Instant Voice Cloning). Grave lendo o
 * roteiro (1 a 2 minutos, lugar quieto) ou envie áudios seus. A voz nova
 * vira a voz da conexão ElevenLabs e já fica ligada.
 */
export function ClonarVoz({ temElevenlabs }: { temElevenlabs: boolean }) {
  const g = useGravador();
  const [amostras, setAmostras] = useState<Amostra[]>([]);
  const [nome, setNome] = useState("Minha voz");
  const [r, setR] = useState<{ ok: boolean; mensagem?: string } | null>(null);
  const [enviando, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const adicionar = (arquivo: File, segundos: number | null) => setAmostras((a) => [...a, { id: Date.now() + Math.random(), arquivo, url: URL.createObjectURL(arquivo), segundos }].slice(-5));
  const total = amostras.reduce((n, a) => n + (a.segundos ?? 0), 0);

  return (
    <section className="caixa p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[20px]">Clonar a minha voz</h3>
          <p className="mt-1 max-w-[68ch] text-[14px] text-tinta-3">
            Grave você lendo o texto abaixo (1 a 2 minutos, num lugar quieto) e a ElevenLabs cria uma voz igual à sua. Depois, tudo que a IA ou você escrever pode sair em áudio com a sua voz.
          </p>
        </div>
        {!temElevenlabs && <span className="selo selo-alerta">conecte a ElevenLabs acima</span>}
      </div>

      <blockquote className="mt-4 whitespace-pre-line rounded-xl border-l-4 border-[var(--wa-ok)] bg-rebaixo/60 px-4 py-3 text-[15px] leading-relaxed">{ROTEIRO}</blockquote>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {g.gravando ? (
          <div className="flex min-w-[280px] flex-1 items-center gap-3 rounded-full border border-linha bg-superficie px-4 py-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-erro" />
            <span className="num w-10 text-[14px]">{mmss(g.segundos)}</span>
            <Ondas nivel={g.nivel} barras={28} />
            <button
              type="button"
              className="btn btn-acao btn-sm"
              onClick={async () => {
                const s = g.segundos;
                const b = await g.parar();
                if (b) adicionar(new File([b], `amostra.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, { type: b.type }), s);
              }}
            >
              <Square className="h-3.5 w-3.5" /> Parar
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-acao" onClick={() => void g.iniciar()} disabled={enviando}>
            <Mic className="h-4 w-4" /> {amostras.length ? "Gravar outra amostra" : "Gravar lendo o texto"}
          </button>
        )}
        <button type="button" className="btn btn-linha" onClick={() => entrada.current?.click()} disabled={g.gravando || enviando}>
          <Upload className="h-4 w-4" /> Enviar áudios meus
        </button>
        <input
          ref={entrada}
          type="file"
          accept="audio/*"
          multiple
          hidden
          onChange={(e) => {
            for (const f of Array.from(e.target.files ?? [])) adicionar(f, null);
            e.target.value = "";
          }}
        />
      </div>
      {g.erro && <p className="mt-2 text-[13px] text-erro">{g.erro}</p>}

      {amostras.length > 0 && (
        <ul className="mt-4 grid gap-2">
          {amostras.map((a, i) => (
            <li key={a.id} className="flex items-center gap-3 rounded-xl border border-linha px-3 py-2">
              <span className="num w-6 text-[12px] text-tinta-3">{i + 1}</span>
              <audio src={a.url} controls className="h-8 min-w-0 flex-1" />
              <span className="num w-12 text-right text-[12px] text-tinta-3">{a.segundos !== null ? mmss(a.segundos) : "arquivo"}</span>
              <button type="button" aria-label="Tirar esta amostra" className="grid h-8 w-8 place-items-center rounded-full text-tinta-3 hover:bg-erro-suave hover:text-erro" onClick={() => setAmostras((x) => x.filter((y) => y.id !== a.id))}>
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
          {total > 0 && total < 45 && <li className="text-[13px] text-alerta">Com menos de ~1 minuto a voz fica menos parecida. Grave mais uma amostra se puder.</li>}
        </ul>
      )}

      <div className="mt-5 flex flex-wrap items-end gap-3 border-t border-linha pt-4">
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-tinta-2">
          Nome da voz
          <input value={nome} onChange={(e) => setNome(e.target.value)} className="campo w-[240px]" />
        </label>
        <button
          type="button"
          className="btn btn-acao"
          disabled={!amostras.length || enviando || g.gravando || !temElevenlabs}
          onClick={() =>
            iniciar(async () => {
              const f = new FormData();
              f.append("nome", nome);
              for (const a of amostras) f.append("amostras", a.arquivo);
              const x = await clonarMinhaVoz(null, f);
              setR(x);
              if (x?.ok) {
                setAmostras([]);
                router.refresh();
              }
            })
          }
        >
          {enviando ? "Clonando… (até 1 min)" : "Clonar a minha voz"}
        </button>
        <p className="text-[12px] text-tinta-3">A ElevenLabs só clona em plano pago (Starter ou acima). A voz fica na sua conta de lá.</p>
      </div>
      {r && <p className={`mt-3 text-[14px] ${r.ok ? "text-ok" : "text-erro"}`}>{r.mensagem}</p>}
    </section>
  );
}
