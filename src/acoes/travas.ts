"use server";

import { revalidatePath } from "next/cache";

import { mandarParaDono } from "@/lib/avisos";
import { bloquearContato } from "@/lib/bloqueios";
import { salvarAvisos } from "@/lib/config";
import { db } from "@/lib/db";
import { normalizarNumero } from "@/lib/telefone";
import type { Resultado } from "@/components/cliente";
import { lerPrecos, PRECOS_PADRAO, salvarPrecos, type Precos } from "@/lib/custos";
import { exigirUsuario } from "@/lib/sessao";
import { salvarTrava, type IdTrava, type Travas } from "@/lib/travas";

const IDS: IdTrava[] = ["pausa", "modoTeste", "limiteDia", "espacamento", "horario", "iaPorConversa", "iaPorDia", "iaAtraso", "teto"];

export async function ligarTrava(id: IdTrava, ligado: boolean) {
  await exigirUsuario();
  if (!IDS.includes(id)) throw new Error("Trava desconhecida.");
  await salvarTrava(id, { ligado } as Partial<Travas[typeof id]>);
  revalidatePath("/", "layout");
}

/** Salva só os valores de uma trava (o interruptor fica como está). */
export async function ajustarTrava(id: IdTrava, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  if (!IDS.includes(id)) return { ok: false, mensagem: "Trava desconhecida." };
  const n = (k: string) => Number(String(f.get(k) ?? "").replace(",", "."));
  const dados: Record<string, unknown> = {};
  if (id === "modoTeste") dados.numeros = String(f.get("numeros") ?? "").split(/[\s,;]+/).filter(Boolean);
  if (id === "limiteDia" || id === "iaPorConversa" || id === "iaPorDia") dados.valor = n("valor");
  if (id === "espacamento" || id === "iaAtraso") Object.assign(dados, { minSeg: n("minSeg"), maxSeg: n("maxSeg") });
  if (id === "horario") Object.assign(dados, { inicio: String(f.get("inicio")), fim: String(f.get("fim")), dias: f.getAll("dias").map(Number) });
  if (id === "teto") dados.reaisDia = n("reaisDia");
  await salvarTrava(id, dados as Partial<Travas[typeof id]>);
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Salvo." };
}

export async function ligarAvisos(ligado: boolean) {
  await exigirUsuario();
  await salvarAvisos({ ligado });
  revalidatePath("/travas");
}

export async function ajustarAvisos(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const numero = normalizarNumero(String(f.get("numero") ?? ""));
  if (!numero) return { ok: false, mensagem: "Número inválido. Use DDD + número." };
  await salvarAvisos({ numero });
  revalidatePath("/travas");
  if (f.get("testar") !== "1") return { ok: true, mensagem: "Salvo." };
  try {
    await mandarParaDono("Teste do Garimpo: os avisos vão chegar por aqui.");
    return { ok: true, mensagem: "Salvo, e o teste foi enviado." };
  } catch (e) {
    return { ok: false, mensagem: `Salvo, mas o teste não saiu: ${e instanceof Error ? e.message : e}` };
  }
}

export async function bloquearNumero(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const numero = normalizarNumero(String(f.get("numero") ?? ""));
  if (!numero) return { ok: false, mensagem: "Número inválido. Use DDD + número." };
  await bloquearContato({ whatsapp: numero }, "painel", "Incluído à mão");
  revalidatePath("/travas");
  return { ok: true, mensagem: "Incluído. Nada mais sai para este número." };
}

export async function liberarNumero(chave: string) {
  await exigirUsuario();
  await db.pediuParar.deleteMany({ where: { chave } });
  revalidatePath("/travas");
}

export async function salvarPrecosAcao(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const atual = await lerPrecos();
  const num = (v: FormDataEntryValue | null) => {
    const x = Number(String(v ?? "").replace(",", "."));
    return Number.isFinite(x) && x >= 0 ? x : null;
  };
  const novo: Precos = { dolar: num(f.get("dolar")) ?? atual.dolar, ia: {}, transcricao: { ...atual.transcricao }, voz: { ...atual.voz } };
  const modelos = f.getAll("ia_modelo").map(String);
  const entradas = f.getAll("ia_entrada");
  const saidas = f.getAll("ia_saida");
  modelos.forEach((m, i) => {
    const e = num(entradas[i]);
    const s = num(saidas[i]);
    if (m.trim() && e !== null && s !== null) novo.ia[m.trim()] = { entrada: e, saida: s };
  });
  for (const [k] of Object.entries(atual.transcricao)) {
    const v = num(f.get(`tr_${k}`));
    if (v !== null) novo.transcricao[k] = v;
  }
  for (const [k] of Object.entries(atual.voz)) {
    const v = num(f.get(`vz_${k}`));
    if (v !== null) novo.voz[k] = v;
  }
  await salvarPrecos(novo);
  revalidatePath("/custos");
  return { ok: true, mensagem: "Preços salvos. Valem para os próximos gastos." };
}

export async function restaurarPrecos() {
  await exigirUsuario();
  await salvarPrecos(PRECOS_PADRAO);
  revalidatePath("/custos");
}
