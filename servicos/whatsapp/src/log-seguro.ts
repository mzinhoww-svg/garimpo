/**
 * A libsignal imprime no console as sessões que abre e fecha, com as chaves privadas dentro.
 * Aqui só texto, número e o erro em si chegam ao log: qualquer outro objeto fica oculto.
 */
export const semSegredo = (v: unknown): unknown =>
  v instanceof Error ? (v.stack ?? v.message) : (typeof v === "object" && v !== null) || typeof v === "function" ? "[oculto]" : v;

for (const nivel of ["log", "info", "warn", "error", "debug", "trace", "dir"] as const) {
  const original = console[nivel].bind(console);
  console[nivel] = (...args: unknown[]) => original(...args.map(semSegredo));
}
