/** Roda uma vez quando o servidor sobe: a cada minuto, retoma quem a IA marcou e anda a régua. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  let rodando = false;
  setInterval(async () => {
    if (rodando) return;
    rodando = true;
    try {
      const { retomarMarcados } = await import("@/lib/ia/agente");
      await retomarMarcados().catch((e) => console.error("[ia] retomada:", e instanceof Error ? e.message : e));
      const { andarRegua } = await import("@/lib/regua");
      await andarRegua();
    } catch (e) {
      console.error("[regua]", e instanceof Error ? e.message : e);
    } finally {
      rodando = false;
    }
  }, Number(process.env.RETOMADA_MS) || 60_000).unref();
}
