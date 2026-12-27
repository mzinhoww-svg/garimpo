"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { configPrecos, salvarPrecos, salvarRegua } from "@/lib/config";
import { aprovarTexto, devolverNegocio, ligarRegua, pausarNegocio, pularPasso, salvarTexto } from "@/lib/regua";
import { exigirUsuario } from "@/lib/sessao";

const inteiro = (f: FormData, k: string, min: number, max: number) => {
  const n = Math.round(Number(f.get(k)));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};

export async function ligar(ligada: boolean) {
  await exigirUsuario();
  await ligarRegua(ligada);
  revalidatePath("/", "layout");
}

export async function ajustar(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const min = inteiro(f, "minMin", 1, 120);
  await salvarRegua({ revisar: inteiro(f, "revisar", 0, 500), novosPct: inteiro(f, "novosPct", 0, 100), intervaloMinSeg: min * 60, intervaloMaxSeg: Math.max(min, inteiro(f, "maxMin", 1, 240)) * 60 });
  revalidatePath("/regua");
  return { ok: true, mensagem: "Salvo." };
}

/** Preço cheio, descontos e prazos. O que já foi oferecido não muda. */
export async function ajustarPrecos(_: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const atual = await configPrecos();
  const degraus = atual.degraus.map((d, i) => ({ valor: inteiro(f, `valor${i}`, 1, 1_000_000) * 100, horas: i ? inteiro(f, `horas${i}`, 1, 720) : null }));
  if (degraus.some((d, i) => i > 0 && d.valor >= degraus[i - 1].valor)) return { ok: false, mensagem: "Cada desconto precisa ser menor que o valor de cima." };
  await salvarPrecos({ degraus, prazoDias: inteiro(f, "prazoDias", 1, 90), ligado: f.get("ligado") === "on" });
  revalidatePath("/regua");
  return { ok: true, mensagem: "Salvo. Vale para as próximas ofertas." };
}

export async function pausar(id: string) {
  await exigirUsuario();
  await pausarNegocio(id);
  revalidatePath("/regua");
}

export async function devolver(id: string) {
  await exigirUsuario();
  await devolverNegocio(id);
  revalidatePath("/regua");
}

export async function pular(id: string) {
  await exigirUsuario();
  await pularPasso(id);
  revalidatePath("/regua");
}

export async function aprovar(id: string, chave: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const problema = await aprovarTexto(id, chave, String(f.get("texto") ?? ""));
  if (problema) return { ok: false, mensagem: problema };
  revalidatePath("/regua");
  return { ok: true, mensagem: "Aprovada. Sai na vez dela." };
}

export async function editarTexto(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const problema = await salvarTexto(id, String(f.get("texto") ?? ""));
  if (problema) return { ok: false, mensagem: problema };
  revalidatePath("/regua");
  return { ok: true, mensagem: "Salvo. Vale para as próximas." };
}
