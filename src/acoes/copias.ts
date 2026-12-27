"use server";

import { revalidatePath } from "next/cache";

import type { Resultado } from "@/components/cliente";
import { fazerCopia } from "@/lib/copias";
import { exigirUsuario } from "@/lib/sessao";

export async function copiarAgora(_: Resultado, _f: FormData): Promise<Resultado> {
  await exigirUsuario();
  try {
    const c = await fazerCopia();
    revalidatePath("/conta");
    return { ok: true, mensagem: `Cópia feita e conferida${c.negocios === null ? "" : `, com ${c.negocios} negócios`}.` };
  } catch (e) {
    return { ok: false, mensagem: `A cópia não saiu: ${e instanceof Error ? e.message : e}` };
  }
}
