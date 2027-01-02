import { FUSO } from "./regras.ts";

/**
 * Regras puras da cópia do banco: nome dos arquivos, quando fazer e o que apagar.
 *   garimpo-2026-12-27.db          a cópia do dia
 *   garimpo-2026-12-27-143205.db   feita à mão, no horário do negócio
 */

const NOME = /^garimpo-(\d{4}-\d{2}-\d{2})(-\d{6})?\.db$/;
/** A cópia do dia sai a partir desta hora (fuso do negócio), de madrugada, sem envios. */
export const HORA_COPIA = 3;
export const DIARIAS = 7;
export const MANUAIS = 5;

export const nomeDeCopia = (n: string) => NOME.test(n);
export const ehDiaria = (n: string) => NOME.exec(n)?.[2] === undefined && nomeDeCopia(n);

function local(agora: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(agora).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), relogio: `${p.hour}${p.minute}${p.second}` };
}

export function nomeNovo(agora: Date, diaria: boolean): string {
  const { dia, relogio } = local(agora);
  return `garimpo-${dia}${diaria ? "" : `-${relogio}`}.db`;
}

/** Falta a cópia do dia? Se o sistema ficou fora do ar na hora marcada, ela sai assim que ele volta. */
export function faltaCopia(agora: Date, nomes: string[]): boolean {
  const { hora } = local(agora);
  const devida = nomeNovo(hora >= HORA_COPIA ? agora : new Date(agora.getTime() - 86_400_000), true);
  return !nomes.some((n) => ehDiaria(n) && n >= devida);
}

/** Guarda por quantidade, não por idade: se as cópias pararem de sair, as últimas boas continuam lá. */
export function sobrando(nomes: string[]): string[] {
  const novas = nomes.filter(nomeDeCopia).sort().reverse();
  return [...novas.filter(ehDiaria).slice(DIARIAS), ...novas.filter((n) => !ehDiaria(n)).slice(MANUAIS)];
}
