/** Roda uma vez quando o servidor sobe: confere a cada minuto quem a IA marcou para retomar. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  let rodando = false;
  setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try {
      const { retomarMarcados } = await import("@/lib/ia/agente");
      await retomarMarcados();
    } catch (e) {
      console.error("[ia] retomada:", e instanceof Error ? e.message : e);
    } finally {
      rodando = false;
    }
  }, Number(process.env.RETOMADA_MS) || 60_000).unref();
}
