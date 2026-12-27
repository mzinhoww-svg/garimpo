"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { Resultado } from "@/components/cliente";
import { avulsaParaNegocio, EnvioBloqueado, enviarAvulsa, enviarMensagem, retranscrever } from "@/lib/conversa";
import { db } from "@/lib/db";
import { responderAgora } from "@/lib/ia/agente";
import { salvarAgente, type ConfigAgente } from "@/lib/ia/config";
import { ehOgg, ehWebm, webmParaOgg } from "@/lib/ogg";
import { exigirUsuario } from "@/lib/sessao";
import { clonarVoz, falar, transcrever } from "@/lib/voz";

const eu = async () => {
  const u = await exigirUsuario();
  return { agente: "VOCE", agenteNome: u.nome };
};
const falha = (e: unknown): Resultado => ({ ok: false, mensagem: e instanceof Error ? e.message : String(e) });

/** "Sugerir com IA": escreve a próxima mensagem, sem enviar. */
export async function sugerirComIa(negocioId: string): Promise<Resultado> {
  await exigirUsuario();
  try {
    const r = await responderAgora(negocioId, { forcarRascunho: true });
    return { ok: !!r.texto, mensagem: r.mensagem, dados: { texto: r.texto ?? "" } };
  } catch (e) {
    return falha(e);
  }
}

/** Rascunho da IA: enviar (com o texto que ficou, talvez editado) ou descartar. */
export async function decidirRascunho(eventoId: string, acao: "enviar" | "descartar", _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const r = await db.evento.findUnique({ where: { id: eventoId } });
  if (!r || r.tipo !== "RASCUNHO_IA") return { ok: false, mensagem: "Rascunho não existe mais." };
  if (acao === "descartar") {
    await db.evento.delete({ where: { id: eventoId } });
    revalidatePath("/conversas");
    return { ok: true };
  }
  const texto = String(f.get("texto") ?? r.texto).trim();
  try {
    await enviarMensagem(r.negocioId, texto, { ...autor, agenteNome: `${autor.agenteNome} (rascunho da IA)` }, { manual: true, porIa: texto === r.texto, tokens: r.tokens, objecao: r.objecao, emAudio: f.get("audio") === "1" });
    await db.evento.delete({ where: { id: eventoId } });
    revalidatePath("/conversas");
    return { ok: true, mensagem: "Enviada." };
  } catch (e) {
    return falha(e);
  }
}

export async function transcreverDeNovo(eventoId: string): Promise<Resultado> {
  await exigirUsuario();
  try {
    const t = await retranscrever(eventoId);
    revalidatePath("/conversas");
    return { ok: true, mensagem: t || "(áudio sem fala)" };
  } catch (e) {
    return falha(e);
  }
}

/** Ouvir antes de mandar: devolve o áudio em data URL. */
export async function ouvirPrevia(texto: string): Promise<Resultado> {
  await exigirUsuario();
  try {
    const f = await falar(texto.slice(0, 1500));
    return { ok: true, dados: { url: `data:audio/ogg;base64,${f.audio.toString("base64")}` } };
  } catch (e) {
    return falha(e);
  }
}

export async function salvarIa(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const n = (k: string) => Number(f.get(k));
  const modo = String(f.get("modo")) as ConfigAgente["modo"];
  const voz = String(f.get("voz")) as ConfigAgente["voz"];
  void n;
  await salvarAgente({
    modo: ["desligado", "rascunho", "automatico"].includes(modo) ? modo : "desligado",
    voz: ["nunca", "espelhar", "sempre"].includes(voz) ? voz : "nunca",
    instrucoes: String(f.get("instrucoes") ?? ""),
  });
  revalidatePath("/conversas");
  return { ok: true, mensagem: modo === "automatico" ? "IA ligada: responde sozinha dentro das travas." : modo === "rascunho" ? "IA em rascunho: escreve e você aprova." : "IA desligada." };
}

// ------------------------------------------------------------------ avulsas

export async function enviarNaAvulsa(conversaId: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const t = String(f.get("texto") ?? "").trim();
  if (!t) return { ok: false, mensagem: "Escreva a mensagem." };
  try {
    await enviarAvulsa(conversaId, t, { ignorarListaNegra: f.get("forcar") === "1", emAudio: f.get("audio") === "1" });
    revalidatePath("/conversas");
    return { ok: true, mensagem: "Enviada." };
  } catch (e) {
    if (e instanceof EnvioBloqueado && e.motivo === "lista_negra") return { ok: false, mensagem: `${e.message} Reescreva, ou marque "enviar mesmo assim".` };
    return falha(e);
  }
}

export async function virarNegocio(conversaId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  let id: string;
  try {
    id = await avulsaParaNegocio(conversaId, String(f.get("nome") ?? "").trim() || null, autor);
  } catch (e) {
    return falha(e);
  }
  revalidatePath("/conversas");
  redirect(`/conversas?n=${id}`);
}

export async function apagarAvulsa(conversaId: string) {
  await exigirUsuario();
  await db.conversaAvulsa.delete({ where: { id: conversaId } }).catch(() => null);
  revalidatePath("/conversas");
  redirect("/conversas?ver=todas");
}

// ------------------------------------------------------------------ áudio gravado, IA escreve e manda, clonar

/** Gravação do navegador → Ogg/Opus (nota de voz). Chrome manda WebM, Firefox já manda Ogg, Safari manda MP4. */
async function lerGravacao(f: FormData) {
  const arq = f.get("gravacao");
  if (!(arq instanceof File) || arq.size < 500) throw new Error("A gravação veio vazia. Segure o microfone um pouco mais.");
  if (arq.size > 16_000_000) throw new Error("Gravação grande demais (máx. ~10 min).");
  const bruto = new Uint8Array(await arq.arrayBuffer());
  if (ehWebm(bruto)) return { audio: Buffer.from(webmParaOgg(bruto)), mime: "audio/ogg; codecs=opus" };
  if (ehOgg(bruto)) return { audio: Buffer.from(bruto), mime: "audio/ogg; codecs=opus" };
  return { audio: Buffer.from(bruto), mime: arq.type || "audio/mp4" };
}

export async function enviarGravacao(alvo: { negocioId?: string; conversaId?: string }, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  try {
    const g = await lerGravacao(f);
    // O que você falou também vira texto (se houver Transcrição): a IA e o histórico entendem.
    const transcricao = await transcrever(g.audio, g.mime, { tipo: "transcricao", negocioId: alvo.negocioId ?? null }).catch(() => null);
    if (alvo.negocioId) await enviarMensagem(alvo.negocioId, transcricao ?? "", autor, { manual: true, ignorarListaNegra: true, audioPronto: { ...g, transcricao } });
    else if (alvo.conversaId) await enviarAvulsa(alvo.conversaId, "", { ignorarListaNegra: true, audioPronto: { ...g, transcricao } });
    revalidatePath("/conversas");
    return { ok: true, mensagem: "Áudio enviado." };
  } catch (e) {
    return falha(e);
  }
}

/** "Pede para a IA": você diz o que quer, ela escreve no tom da conversa e já manda (texto ou voz). */
export async function iaEscreveEManda(negocioId: string, _: Resultado, f: FormData): Promise<Resultado> {
  const autor = await eu();
  const instrucao = String(f.get("instrucao") ?? "").trim();
  const emAudio = f.get("audio") === "1";
  if (instrucao.length < 3) return { ok: false, mensagem: "Diga para a IA o que ela deve falar." };
  try {
    const r = await responderAgora(negocioId, { forcarRascunho: true, instrucao, veioDeAudio: emAudio });
    if (!r.texto) return { ok: false, mensagem: r.mensagem };
    await enviarMensagem(negocioId, r.texto, { ...autor, agenteNome: `${autor.agenteNome} + IA` }, { manual: true, porIa: true, emAudio });
    revalidatePath("/conversas");
    return { ok: true, mensagem: `${emAudio ? "Áudio" : "Mensagem"} enviado: “${r.texto}”`, dados: { texto: r.texto } };
  } catch (e) {
    if (e instanceof EnvioBloqueado && e.motivo === "lista_negra") return { ok: false, mensagem: `A IA escreveu termo da lista negra e nada saiu. ${e.message}` };
    return falha(e);
  }
}

export async function clonarMinhaVoz(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const nome = String(f.get("nome") ?? "").trim() || "Minha voz";
  const amostras: { dados: Buffer; mime: string }[] = [];
  for (const a of f.getAll("amostras")) {
    if (!(a instanceof File) || a.size < 1000) continue;
    amostras.push({ dados: Buffer.from(await a.arrayBuffer()), mime: a.type || "audio/webm" });
  }
  if (!amostras.length) return { ok: false, mensagem: "Grave (ou envie) pelo menos uma amostra da sua voz." };
  try {
    const r = await clonarVoz(nome, amostras.slice(0, 5));
    revalidatePath("/", "layout");
    return { ok: true, mensagem: `Pronto! A voz "${nome}" foi clonada e já está ligada (id ${r.id}).` };
  } catch (e) {
    return falha(e);
  }
}
