"use client";

import { Headphones, Mic, SendHorizontal, Sparkles, Square, Trash2, Volume2 } from "lucide-react";
import { useActionState, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";

import { enviarGravacao, iaEscreveEManda, ouvirPrevia, sugerirComIa } from "@/acoes/conversas";
import type { Resultado } from "@/components/cliente";
import { mmss, Ondas, useGravador } from "@/components/gravador";

/** Rola a conversa até a última mensagem. */
export function RolarFim({ chave }: { chave: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.scrollIntoView({ block: "end" });
  }, [chave]);
  return <div ref={ref} />;
}

type Modo = "escrever" | "ia";

/**
 * Caixa de mensagem com três jeitos de mandar:
 *  - Escrever: texto (ou, com "como voz" ligado, a Voz ligada fala o texto).
 *  - Microfone: grava a sua voz e manda como nota de voz.
 *  - Pedir para a IA: você diz o que quer ("confirma o preço e pede um horário"),
 *    a IA escreve no tom da conversa e já manda, em texto ou em voz.
 */
export function Escrever({
  acao,
  negocioId,
  conversaId,
  sugestao,
  bloqueio,
  temVoz = false,
  temIa = false,
}: {
  acao: (antes: Resultado, f: FormData) => Promise<Resultado>;
  negocioId?: string;
  conversaId?: string;
  sugestao?: string;
  bloqueio?: string | null;
  temVoz?: boolean;
  temIa?: boolean;
}) {
  const podeIa = temIa && !!negocioId;
  const [modo, setModo] = useState<Modo>("escrever");
  const [rEscrever, enviar] = useActionState(acao, null);
  const [rIa, pedirIa] = useActionState(negocioId ? iaEscreveEManda.bind(null, negocioId) : async () => null, null);
  const [texto, setTexto] = useState("");
  const [forcar, setForcar] = useState(false);
  const [comoVoz, setComoVoz] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [ouvir, setOuvir] = useState<string | null>(null);
  const [ocupado, iniciar] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const g = useGravador();
  const r = modo === "ia" ? rIa : rEscrever;

  useEffect(() => {
    if (r?.ok) {
      setTexto("");
      setForcar(false);
      setOuvir(null);
      if (modo === "ia" && r.mensagem) setAviso({ ok: true, texto: r.mensagem });
      router.refresh();
    }
  }, [r, router, modo]);
  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "0px";
    a.style.height = `${Math.min(160, a.scrollHeight)}px`;
  }, [texto]);

  async function mandarGravacao() {
    const b = await g.parar();
    if (!b) return;
    const f = new FormData();
    f.append("gravacao", new File([b], `voz.${b.type.includes("ogg") ? "ogg" : b.type.includes("mp4") ? "m4a" : "webm"}`, { type: b.type }));
    iniciar(async () => {
      setAviso(null);
      const res = await enviarGravacao({ negocioId, conversaId }, null, f);
      if (res?.ok) router.refresh();
      else setAviso({ ok: false, texto: res?.mensagem ?? "O áudio não saiu." });
    });
  }

  const erro = r && !r.ok ? r.mensagem : null;
  const vazio = !texto.trim();

  return (
    <div className="border-t border-linha bg-[var(--wa-selecionado)] px-3 py-3 sm:px-4">
      {podeIa && (
        <div className="mb-2 flex gap-1" role="tablist" aria-label="Como mandar">
          {(
            [
              { id: "escrever", nome: "Escrever" },
              { id: "ia", nome: "Pedir para a IA" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={modo === m.id}
              onClick={() => {
                setModo(m.id);
                setAviso(null);
                area.current?.focus();
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold ${modo === m.id ? (m.id === "ia" ? "bg-[var(--wa-ia-fundo)] text-[var(--wa-ia)]" : "bg-superficie text-tinta shadow-sm") : "text-tinta-3 hover:bg-black/5"}`}
            >
              {m.id === "ia" && <Sparkles className="h-3.5 w-3.5" />}
              {m.nome}
            </button>
          ))}
        </div>
      )}

      {erro || bloqueio || aviso || g.erro ? (
        <p className={`mb-2 rounded-lg px-3 py-2 text-[13px] ${erro || g.erro || (aviso && !aviso.ok) ? "bg-erro-suave text-erro" : aviso?.ok ? "bg-ok-suave text-ok" : "bg-alerta-suave text-alerta"}`}>{erro ?? g.erro ?? aviso?.texto ?? bloqueio}</p>
      ) : null}
      {ouvir && (
        <div className="mb-2 flex items-center gap-2 rounded-lg bg-superficie px-3 py-2">
          <Headphones className="h-4 w-4 text-tinta-3" />
          <audio src={ouvir} controls autoPlay className="h-8 min-w-0 flex-1" />
        </div>
      )}

      {g.gravando ? (
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={g.cancelar} aria-label="Descartar gravação" className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-erro hover:bg-erro-suave">
            <Trash2 className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-3 rounded-[22px] bg-superficie px-4 py-2.5">
            <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-erro" />
            <span className="num w-10 shrink-0 text-[14px] tabular-nums">{mmss(g.segundos)}</span>
            <Ondas nivel={g.nivel} />
          </div>
          <button type="button" onClick={mandarGravacao} aria-label="Enviar áudio" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--wa-verde)] text-[var(--wa-verde-texto)] active:scale-95">
            <SendHorizontal className="h-[18px] w-[18px]" />
          </button>
        </div>
      ) : (
        <form ref={form} action={modo === "ia" ? pedirIa : enviar}>
          <input type="hidden" name="audio" value={comoVoz ? "1" : ""} />
          <div className="flex items-end gap-2">
            {modo === "escrever" && podeIa && (
              <button
                type="button"
                disabled={ocupado}
                title="Sugerir resposta com IA (não envia)"
                aria-label="Sugerir resposta com IA"
                onClick={() =>
                  iniciar(async () => {
                    setAviso(null);
                    const s = await sugerirComIa(negocioId!);
                    if (s?.ok && typeof s.dados?.texto === "string") setTexto(s.dados.texto);
                    else setAviso({ ok: false, texto: s?.mensagem ?? "A IA não respondeu." });
                    area.current?.focus();
                  })
                }
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--wa-ia)] hover:bg-[var(--wa-ia-fundo)] disabled:opacity-60"
              >
                <Sparkles className={`h-5 w-5 ${ocupado ? "animate-pulse" : ""}`} />
              </button>
            )}
            <div className={`flex min-w-0 flex-1 items-end rounded-[22px] bg-superficie px-4 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.1)] ${modo === "ia" ? "focus-within:shadow-[0_0_0_2px_var(--wa-ia)]" : "focus-within:shadow-[0_0_0_2px_var(--wa-verde)]"}`}>
              <textarea
                ref={area}
                name={modo === "ia" ? "instrucao" : "texto"}
                rows={1}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (texto.trim()) form.current?.requestSubmit();
                  }
                }}
                placeholder={modo === "ia" ? `Diga o que falar. Ex.: confirma o valor e pergunta se dá pra ligar amanhã${comoVoz ? " (vai em áudio)" : ""}` : comoVoz ? "Escreva o que a voz vai falar" : (sugestao ?? "Mensagem")}
                className="max-h-40 min-h-[24px] w-full resize-none bg-transparent text-[15px] leading-6 outline-none placeholder:text-tinta-3"
              />
            </div>
            {temVoz && (
              <button
                type="button"
                onClick={() => setComoVoz((v) => !v)}
                title={comoVoz ? "Vai como áudio (voz da Conexão). Toque para voltar a texto." : "Mandar como áudio, na voz da Conexão"}
                aria-pressed={comoVoz}
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${comoVoz ? "bg-[var(--wa-ok)]/15 text-[var(--wa-ok)]" : "text-tinta-3 hover:bg-black/5"}`}
              >
                <Volume2 className="h-5 w-5" />
              </button>
            )}
            {vazio && modo === "escrever" ? (
              <button type="button" onClick={() => void g.iniciar()} disabled={ocupado} aria-label="Gravar áudio" title="Gravar áudio" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--wa-verde)] text-[var(--wa-verde-texto)] active:scale-95 disabled:opacity-50">
                {ocupado ? <Square className="h-4 w-4 animate-pulse" /> : <Mic className="h-[19px] w-[19px]" />}
              </button>
            ) : (
              <BotaoEnviar ia={modo === "ia"} />
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 pl-2 text-[12px] text-tinta-3">
            {modo === "escrever" ? (
              <label className="flex items-center gap-2">
                <input type="checkbox" name="forcar" value="1" checked={forcar} onChange={(e) => setForcar(e.target.checked)} className="accent-[var(--wa-verde)]" />
                enviar mesmo com termo da lista negra
              </label>
            ) : (
              <span>A IA escreve no tom da conversa, passa pela lista negra e já manda{comoVoz ? " em áudio" : ""}.</span>
            )}
            {comoVoz && modo === "escrever" && (
              <button
                type="button"
                disabled={vazio || ocupado}
                onClick={() =>
                  iniciar(async () => {
                    const o = await ouvirPrevia(texto);
                    if (o?.ok && typeof o.dados?.url === "string") setOuvir(o.dados.url);
                    else setAviso({ ok: false, texto: o?.mensagem ?? "Não deu para gerar a voz." });
                  })
                }
                className="inline-flex items-center gap-1 font-semibold text-[var(--wa-link)] disabled:opacity-50"
              >
                <Headphones className="h-3.5 w-3.5" /> ouvir antes de mandar
              </button>
            )}
            {vazio && modo === "escrever" && <span>🎤 toque no microfone para gravar</span>}
          </div>
        </form>
      )}
    </div>
  );
}

function BotaoEnviar({ ia }: { ia: boolean }) {
  return (
    <BotaoFormStatus>
      {(pendente) => (
        <button type="submit" disabled={pendente} aria-label={ia ? "A IA escreve e manda" : "Enviar"} className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform active:scale-95 disabled:opacity-50 ${ia ? "bg-[var(--wa-ia)] text-white" : "bg-[var(--wa-verde)] text-[var(--wa-verde-texto)]"}`}>
          {ia ? <Sparkles className={`h-[18px] w-[18px] ${pendente ? "animate-spin" : ""}`} /> : <SendHorizontal className={`h-[18px] w-[18px] ${pendente ? "animate-pulse" : ""}`} />}
        </button>
      )}
    </BotaoFormStatus>
  );
}

function BotaoFormStatus({ children }: { children: (pendente: boolean) => React.ReactNode }) {
  const { pending } = useFormStatus();
  return <>{children(pending)}</>;
}
