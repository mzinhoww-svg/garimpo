import "server-only";

import { after } from "next/server";

import { configAvisos, configGeral } from "@/lib/config";
import { db } from "@/lib/db";
import { numeroLegivel } from "@/lib/telefone";
import { whatsapp } from "@/lib/whatsapp";

/**
 * Aviso na hora, no WhatsApp pessoal do dono, quando uma conversa precisa dele.
 * Não passa pelas travas de prospecção: é uma mensagem para o próprio dono.
 */

export type CodigoAviso = "passou_para_voce" | "ia_parou" | "ia_desligada" | "aprovar" | "duvida" | "escreveu_de_novo" | "conferir_envio" | "regua_revisao" | "regua_parou" | "regua_texto" | "pix_caiu" | "pix_venceu" | "aviso_ia" | "quer_fechar" | "copia_falhou" | "resumo_semana" | "teste";

const REPETE_MS = 30 * 60_000;
const VALIDADE_MS = 6 * 3_600_000;
const TENTATIVAS = 5;

/** Guarda o aviso e manda por trás. Nunca derruba quem chamou. */
export async function avisarDono(negocioId: string, codigo: CodigoAviso, motivo: string) {
  try {
    const cfg = await configAvisos();
    if (!cfg.ligado || !cfg.numero) return;
    // "Escreveu de novo" espera se já houve qualquer aviso desta conversa; os outros, só se forem iguais.
    const recente = await db.aviso.findFirst({ where: { negocioId, criadoEm: { gte: new Date(Date.now() - REPETE_MS) }, ...(codigo === "escreveu_de_novo" ? {} : { codigo }) }, select: { id: true } });
    if (recente) return;
    const n = await db.negocio.findUnique({
      where: { id: negocioId },
      select: { nome: true, whatsapp: true, eventos: { where: { tipo: "RESPOSTA_RECEBIDA" }, orderBy: { criadoEm: "desc" }, take: 1, select: { texto: true } } },
    });
    if (!n) return;
    const base = ((await configGeral()).appUrl || process.env.APP_URL || "").replace(/\/+$/, "");
    const ultima = n.eventos[0]?.texto.replace(/\s+/g, " ").slice(0, 300);
    const texto = [`*Garimpo: ${n.nome} precisa de você*`, motivo.slice(0, 400), ultima && `Última mensagem: "${ultima}"`, n.whatsapp && `WhatsApp: ${numeroLegivel(n.whatsapp)}`, base && `Abrir a conversa: ${base}/negocios/${negocioId}`].filter(Boolean).join("\n\n");
    await db.aviso.create({ data: { negocioId, codigo, texto } });
    porTras(despacharAvisos);
  } catch (e) {
    console.error("[avisos]", e instanceof Error ? e.message : e);
  }
}

/** Aviso sobre o sistema, sem negócio. O mesmo código não se repete em `repeteMs`. */
export async function avisarSistema(codigo: CodigoAviso, texto: string, repeteMs = REPETE_MS) {
  try {
    const cfg = await configAvisos();
    if (!cfg.ligado || !cfg.numero) return;
    if (await db.aviso.findFirst({ where: { codigo, criadoEm: { gte: new Date(Date.now() - repeteMs) } }, select: { id: true } })) return;
    await db.aviso.create({ data: { codigo, texto } });
    porTras(despacharAvisos);
  } catch (e) {
    console.error("[avisos]", e instanceof Error ? e.message : e);
  }
}

export function porTras(tarefa: () => Promise<void>) {
  const segura = () => tarefa().catch((e) => console.error("[avisos]", e instanceof Error ? e.message : e));
  try {
    after(segura);
  } catch {
    void segura();
  }
}

export async function mandarParaDono(texto: string) {
  const { numero } = await configAvisos();
  const cliente = await whatsapp();
  if (!cliente) throw new Error("Nenhum WhatsApp ligado.");
  const destino = await cliente.verificar(numero);
  if (!destino) throw new Error("O número dos avisos não foi encontrado no WhatsApp.");
  await cliente.enviar(destino, texto, { primeira: false });
}

let despachando = false;
let deNovo = false;
/** Manda o que está na fila, inclusive o que ficou de antes de um reinício. */
export async function despacharAvisos(): Promise<void> {
  deNovo = true;
  if (despachando) return;
  despachando = true;
  try {
    while (deNovo) {
      deNovo = false;
      for (let volta = 0; volta < TENTATIVAS; volta++) {
        const fila = await db.aviso.findMany({ where: { status: "PENDENTE", criadoEm: { gte: new Date(Date.now() - VALIDADE_MS) } }, orderBy: { criadoEm: "asc" }, take: 20 });
        if (!fila.length || !(await configAvisos()).ligado) break;
        if (volta) await new Promise((r) => setTimeout(r, 15_000 * volta));
        for (const a of fila) {
          try {
            await mandarParaDono(a.texto);
            await db.aviso.update({ where: { id: a.id }, data: { status: "ENVIADO", enviadoEm: new Date(), tentativas: { increment: 1 }, erro: null } });
          } catch (e) {
            const erro = (e instanceof Error ? e.message : String(e)).slice(0, 300);
            await db.aviso.update({ where: { id: a.id }, data: { tentativas: { increment: 1 }, erro, ...(a.tentativas + 1 >= TENTATIVAS ? { status: "FALHOU" } : {}) } });
          }
        }
      }
    }
  } finally {
    despachando = false;
  }
}
