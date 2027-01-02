/** Roda uma vez quando o servidor sobe: a cada minuto, retoma quem a IA marcou, confere os Pix em aberto, anda a régua, manda o resumo da semana e faz a cópia do dia. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  let rodando = false;
  let corrigido = false;
  setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try {
      if (!corrigido) {
        const { corrigirRobosAntigos } = await import("@/lib/conversa");
        await corrigirRobosAntigos().then(() => (corrigido = true)).catch((e) => console.error("[conversa] correção:", e instanceof Error ? e.message : e));
      }
      const { retomarMarcados } = await import("@/lib/ia/agente");
      await retomarMarcados().catch((e) => console.error("[ia] retomada:", e instanceof Error ? e.message : e));
      const { andarCobrancas } = await import("@/lib/cobrancas");
      await andarCobrancas().catch((e) => console.error("[cobrancas]", e instanceof Error ? e.message : e));
      const { andarRegua } = await import("@/lib/regua");
      await andarRegua().catch((e) => console.error("[regua]", e instanceof Error ? e.message : e));
      const { mandarResumoDaSemana } = await import("@/lib/vendas");
      await mandarResumoDaSemana().catch((e) => console.error("[resumo]", e instanceof Error ? e.message : e));
    } catch (e) {
      console.error("[relogio]", e instanceof Error ? e.message : e);
    } finally {
      rodando = false;
    }
  }, Number(process.env.RETOMADA_MS) || 60_000).unref();
  // Relógio próprio: a cópia do banco não espera a régua nem a IA.
  setInterval(async () => {
    try {
      const { cuidarDasCopias } = await import("@/lib/copias");
      await cuidarDasCopias();
    } catch (e) {
      console.error("[copias]", e instanceof Error ? e.message : e);
    }
  }, Number(process.env.RETOMADA_MS) || 60_000).unref();
}
