"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { configPrecos, salvarPrecos, salvarRegua } from "@/lib/config";
import { aprovarTexto, devolverNegocio, ligarRegua, pausarNegocio, pularPasso } from "@/lib/regua";
import { ehSequencia, SEQUENCIAS } from "@/lib/regua-regras";
import { aprovarSugestao, ehVersao, escreverVersao, pedirVersao, recusarSugestao, salvarTexto } from "@/lib/regua-textos";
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

const lugarExiste = (s: string, passo: number, versao: string) => ehSequencia(s) && Number.isInteger(passo) && passo >= 1 && passo <= SEQUENCIAS[s].passos.length && ehVersao(versao);
const SEM_LUGAR = { ok: false, mensagem: "Este passo não existe." };

/** Texto escrito por você no lugar de uma versão que saiu do ar. */
export async function escreverNova(sequencia: string, passo: number, versao: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  if (!lugarExiste(sequencia, passo, versao) || !ehVersao(versao)) return SEM_LUGAR;
  const problema = await escreverVersao(sequencia, passo, versao, String(f.get("texto") ?? ""));
  if (problema) return { ok: false, mensagem: problema };
  revalidatePath("/regua");
  return { ok: true, mensagem: "No ar. Vale para as próximas." };
}

export async function pedirNova(sequencia: string, passo: number, versao: string): Promise<Resultado> {
  await exigirUsuario();
  if (!lugarExiste(sequencia, passo, versao) || !ehSequencia(sequencia) || !ehVersao(versao)) return SEM_LUGAR;
  const problema = await pedirVersao(sequencia, passo, versao);
  if (problema) return { ok: false, mensagem: problema };
  revalidatePath("/regua");
  return { ok: true, mensagem: "Sugestão pronta. Ela só sai com o seu sim." };
}

export async function aprovarNova(id: string, _: Resultado, f: FormData): Promise<Resultado> {
  await exigirUsuario();
  const problema = await aprovarSugestao(id, String(f.get("texto") ?? ""));
  if (problema) return { ok: false, mensagem: problema };
  revalidatePath("/regua");
  return { ok: true, mensagem: "No ar. Vale para as próximas." };
}

export async function recusarNova(id: string) {
  await exigirUsuario();
  await recusarSugestao(id);
  revalidatePath("/regua");
}
