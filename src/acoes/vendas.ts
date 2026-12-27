"use server";

import { revalidatePath } from "next/cache";

import { salvarResumo } from "@/lib/config";
import { exigirUsuario } from "@/lib/sessao";

export async function ligarResumo(ligado: boolean) {
  await exigirUsuario();
  await salvarResumo(ligado);
  revalidatePath("/vendas");
}
