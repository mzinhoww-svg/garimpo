import { Bot, Check, CheckCheck, Mic, Sparkles } from "lucide-react";
import { FUSO } from "@/lib/regras";
import { Fragment, type ReactNode } from "react";

import { BotaoTranscrever, PlayerAudio } from "@/components/whatsapp-cliente";

/**
 * Peças da conversa no formato do WhatsApp (o mesmo do pega-oferta): fundo
 * bege/escuro, balão verde para o que saiu, branco para o que chegou, hora e
 * ✓✓ no canto, nota de voz com player e a transcrição embaixo. Resposta
 * automática ganha a etiqueta da Korely; o que a IA escreveu ganha a dela.
 */


/** *negrito*, _itálico_, ~riscado~ e links, como o WhatsApp mostra. */
export function TextoWhatsapp({ texto }: { texto: string }) {
  const linhas = texto.split("\n");
  return (
    <>
      {linhas.map((linha, i) => (
        <Fragment key={i}>
          {linha.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|https?:\/\/\S+)/g).map((parte, j) => {
            if (/^\*[^*]+\*$/.test(parte)) return <strong key={j}>{parte.slice(1, -1)}</strong>;
            if (/^_[^_]+_$/.test(parte)) return <em key={j}>{parte.slice(1, -1)}</em>;
            if (/^~[^~]+~$/.test(parte)) return <s key={j}>{parte.slice(1, -1)}</s>;
            if (/^https?:\/\//.test(parte))
              return (
                <a key={j} href={parte} target="_blank" rel="noreferrer" className="break-all text-[var(--wa-link)] underline">
                  {parte}
                </a>
              );
            return <Fragment key={j}>{parte}</Fragment>;
          })}
          {i < linhas.length - 1 && <br />}
        </Fragment>
      ))}
    </>
  );
}

export const hora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: FUSO });
const dia = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: FUSO });

export function rotuloDia(d: Date) {
  const hoje = new Date();
  const ontem = new Date(Date.now() - 86_400_000);
  if (dia(d) === dia(hoje)) return "Hoje";
  if (dia(d) === dia(ontem)) return "Ontem";
  const dias = (hoje.getTime() - d.getTime()) / 86_400_000;
  if (dias < 7) return d.toLocaleDateString("pt-BR", { weekday: "long", timeZone: FUSO });
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: FUSO });
}

export const mesmoDia = (a: Date, b: Date) => dia(a) === dia(b);

export function Selo({ children, forte = false }: { children: ReactNode; forte?: boolean }) {
  return <p className={`mx-auto my-2 w-fit max-w-[85%] rounded-[8px] bg-[var(--wa-selo)] px-3 py-1 text-center text-[12.5px] text-[var(--wa-selo-texto)] shadow-sm ${forte ? "font-semibold uppercase tracking-wide" : ""}`}>{children}</p>;
}

export function EtiquetaAutomatica() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--wa-auto-fundo)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wa-auto)]">
      <Bot className="h-3 w-3" /> Resposta automática
    </span>
  );
}

export function EtiquetaIa({ titulo }: { titulo?: string }) {
  return (
    <span title={titulo} className="inline-flex items-center gap-1 rounded-full bg-[var(--wa-ia-fundo)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wa-ia)]">
      <Sparkles className="h-3 w-3" /> IA
    </span>
  );
}

export type MsgTela = {
  id: string;
  nossa: boolean;
  texto: string;
  em: Date;
  midia?: string | null;
  midiaUrl?: string | null;
  transcricao?: string | null;
  automatica?: boolean;
  porIa?: boolean;
  autor?: string | null;
  tokens?: number | null;
  /** Mostra o botão "Transcrever" quando falta a transcrição (só eventos da esteira). */
  podeTranscrever?: boolean;
};

export function Balao({ m, primeiraDoGrupo }: { m: MsgTela; primeiraDoGrupo: boolean }) {
  const audio = m.midia === "audio";
  const rabo = primeiraDoGrupo ? (m.nossa ? "rounded-tr-none" : "rounded-tl-none") : "";
  const cor = m.nossa ? "bg-[var(--wa-enviada)] text-[var(--wa-enviada-texto)]" : "bg-[var(--wa-recebida)] text-[var(--wa-recebida-texto)]";
  return (
    <div className={`flex ${m.nossa ? "justify-end" : "justify-start"} ${primeiraDoGrupo ? "mt-2.5" : "mt-0.5"}`}>
      <div className={`max-w-[min(480px,86%)] rounded-[10px] ${rabo} ${cor} p-1.5 text-[14.5px] leading-snug shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]`}>
        {(m.automatica || m.porIa || (m.nossa && m.autor && primeiraDoGrupo)) && (
          <p className="flex flex-wrap items-center gap-1.5 px-1.5 pb-1 pt-0.5 text-[11.5px] font-semibold text-[var(--wa-meta)]">
            {m.automatica && <EtiquetaAutomatica />}
            {m.porIa && <EtiquetaIa titulo={m.tokens ? `${m.tokens.toLocaleString("pt-BR")} tokens` : undefined} />}
            {m.nossa && m.autor && <span className="truncate">{m.autor}</span>}
          </p>
        )}
        {audio ? (
          <>
            {m.midiaUrl ? (
              <PlayerAudio src={m.midiaUrl} nossa={m.nossa} />
            ) : (
              <p className="flex items-center gap-1.5 px-1.5 py-1 text-[var(--wa-meta)]">
                <Mic className="h-4 w-4" /> áudio
              </p>
            )}
            {m.transcricao ? (
              <p className="mx-1 mb-0.5 mt-1 border-l-2 border-[var(--wa-borda)] pl-2 text-[13.5px] italic leading-snug opacity-90">
                <TextoWhatsapp texto={m.transcricao} />
              </p>
            ) : m.podeTranscrever && m.midiaUrl ? (
              <BotaoTranscrever eventoId={m.id} />
            ) : (
              <p className="px-1.5 text-[12px] text-[var(--wa-meta)]">Sem transcrição. Ligue em Conexões → Transcrição.</p>
            )}
          </>
        ) : (
          <div className="whitespace-pre-wrap break-words px-1.5 pt-0.5">
            <TextoWhatsapp texto={m.texto} />
          </div>
        )}
        <p className="mt-0.5 flex items-center justify-end gap-1 px-1.5 text-[11px] text-[var(--wa-meta)]">
          {hora(m.em)}
          {m.nossa && (m.automatica ? <Check className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5 text-[var(--wa-check)]" />)}
        </p>
      </div>
    </div>
  );
}

/** Lista de mensagens com separador de dia e agrupamento por autor. */
export function Linha({ itens, extra }: { itens: (MsgTela | { id: string; nota: string; em: Date })[]; extra?: ReactNode }) {
  return (
    <div className="flex flex-col">
      {itens.map((x, i) => {
        const ant = itens[i - 1];
        const novoDia = !ant || !mesmoDia(ant.em, x.em);
        const primeira = novoDia || !ant || "nota" in ant || ("nossa" in x && "nossa" in ant && ant.nossa !== x.nossa);
        return (
          <Fragment key={x.id}>
            {novoDia && <Selo forte>{rotuloDia(x.em)}</Selo>}
            {"nota" in x ? <Selo>{x.nota}</Selo> : <Balao m={x} primeiraDoGrupo={primeira} />}
          </Fragment>
        );
      })}
      {extra}
    </div>
  );
}
