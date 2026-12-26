import "server-only";

import { configConversa, salvarConversa } from "@/lib/config";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { lerAgente, salvarAgente } from "@/lib/ia/config";

/**
 * Travas: cada uma liga, desliga e se ajusta sozinha (página Travas e
 * /api/v1/travas). Os valores antigos continuam onde estavam (config
 * "conversa" e "agenteIa"); aqui ficam os interruptores e as travas novas.
 */

export type Travas = {
  pausa: { ligado: boolean };
  modoTeste: { ligado: boolean; numeros: string[] };
  limiteDia: { ligado: boolean; valor: number };
  espacamento: { ligado: boolean; minSeg: number; maxSeg: number };
  horario: { ligado: boolean; inicio: string; fim: string; dias: number[] };
  iaPorConversa: { ligado: boolean; valor: number };
  iaPorDia: { ligado: boolean; valor: number };
  iaAtraso: { ligado: boolean; minSeg: number; maxSeg: number };
  teto: { ligado: boolean; reaisDia: number };
};

export type IdTrava = keyof Travas;

type Extras = {
  limiteDia: boolean;
  espacamento: boolean;
  horario: Travas["horario"];
  iaPorConversa: boolean;
  iaPorDia: boolean;
  iaAtraso: boolean;
  teto: Travas["teto"];
};

const EXTRAS_PADRAO: Extras = {
  limiteDia: true,
  espacamento: true,
  horario: { ligado: false, inicio: "08:00", fim: "20:00", dias: [1, 2, 3, 4, 5, 6] },
  iaPorConversa: true,
  iaPorDia: true,
  iaAtraso: true,
  teto: { ligado: false, reaisDia: 10 },
};

type Cliente = Prisma.TransactionClient | typeof db;

/** Só os interruptores do envio, lidos também de dentro de uma transação. */
export async function lerExtras(c: Cliente = db): Promise<Extras> {
  const v = (await c.config.findUnique({ where: { chave: "travas" } }))?.valor;
  if (!v) return EXTRAS_PADRAO;
  try {
    const x = JSON.parse(v) as Partial<Extras>;
    return { ...EXTRAS_PADRAO, ...x, horario: { ...EXTRAS_PADRAO.horario, ...x.horario }, teto: { ...EXTRAS_PADRAO.teto, ...x.teto } };
  } catch {
    return EXTRAS_PADRAO;
  }
}

async function gravarExtras(x: Extras) {
  await db.config.upsert({ where: { chave: "travas" }, update: { valor: JSON.stringify(x) }, create: { chave: "travas", valor: JSON.stringify(x) } });
}

export async function lerTravas(): Promise<Travas> {
  const [c, a, x] = await Promise.all([configConversa(), lerAgente(), lerExtras()]);
  return {
    pausa: { ligado: c.pausado },
    modoTeste: { ligado: c.somenteTeste, numeros: c.numerosTeste },
    limiteDia: { ligado: x.limiteDia, valor: c.limiteDia },
    espacamento: { ligado: x.espacamento, minSeg: c.intervaloMinSeg, maxSeg: c.intervaloMaxSeg },
    horario: x.horario,
    iaPorConversa: { ligado: x.iaPorConversa, valor: a.limitePorConversa },
    iaPorDia: { ligado: x.iaPorDia, valor: a.limiteDia },
    iaAtraso: { ligado: x.iaAtraso, minSeg: a.atrasoMinSeg, maxSeg: a.atrasoMaxSeg },
    teto: x.teto,
  };
}

const inteiro = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};
const hora = (v: unknown, padrao: string) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : padrao);

/** Muda uma trava só. `dados` traz o que mudou (ligado e/ou os valores dela). */
export async function salvarTrava<K extends IdTrava>(id: K, dados: Partial<Travas[K]>) {
  const atual = await lerTravas();
  const t = { ...atual[id], ...dados } as Travas[K];
  const x = await lerExtras();
  switch (id) {
    case "pausa":
      await salvarConversa({ pausado: !!(t as Travas["pausa"]).ligado });
      break;
    case "modoTeste": {
      const m = t as Travas["modoTeste"];
      await salvarConversa({ somenteTeste: !!m.ligado, numerosTeste: (m.numeros ?? []).map((n) => String(n).replace(/\D/g, "")).filter((n) => n.length >= 10).slice(0, 50) });
      break;
    }
    case "limiteDia": {
      const m = t as Travas["limiteDia"];
      await salvarConversa({ limiteDia: inteiro(m.valor, 1, 1000, 20) });
      await gravarExtras({ ...x, limiteDia: !!m.ligado });
      break;
    }
    case "espacamento": {
      const m = t as Travas["espacamento"];
      const min = inteiro(m.minSeg, 30, 7200, 180);
      await salvarConversa({ intervaloMinSeg: min, intervaloMaxSeg: inteiro(m.maxSeg, min, 14400, Math.max(min, 480)) });
      await gravarExtras({ ...x, espacamento: !!m.ligado });
      break;
    }
    case "horario": {
      const m = t as Travas["horario"];
      const dias = [...new Set((m.dias ?? []).map(Number).filter((d) => d >= 0 && d <= 6))].sort();
      await gravarExtras({ ...x, horario: { ligado: !!m.ligado, inicio: hora(m.inicio, "08:00"), fim: hora(m.fim, "20:00"), dias: dias.length ? dias : [1, 2, 3, 4, 5] } });
      break;
    }
    case "iaPorConversa": {
      const m = t as Travas["iaPorConversa"];
      await salvarAgente({ limitePorConversa: inteiro(m.valor, 1, 50, 6) });
      await gravarExtras({ ...x, iaPorConversa: !!m.ligado });
      break;
    }
    case "iaPorDia": {
      const m = t as Travas["iaPorDia"];
      await salvarAgente({ limiteDia: inteiro(m.valor, 1, 1000, 60) });
      await gravarExtras({ ...x, iaPorDia: !!m.ligado });
      break;
    }
    case "iaAtraso": {
      const m = t as Travas["iaAtraso"];
      await salvarAgente({ atrasoMinSeg: inteiro(m.minSeg, 5, 600, 25), atrasoMaxSeg: inteiro(m.maxSeg, 5, 900, 90) });
      await gravarExtras({ ...x, iaAtraso: !!m.ligado });
      break;
    }
    case "teto": {
      const m = t as Travas["teto"];
      await gravarExtras({ ...x, teto: { ligado: !!m.ligado, reaisDia: Math.max(0.5, Math.min(100_000, Number(m.reaisDia) || 10)) } });
      break;
    }
  }
  return (await lerTravas())[id];
}

/** Agora está dentro do horário de envio? (fuso do negócio, padrão São Paulo) */
export function dentroDoHorario(h: Travas["horario"], agora = new Date(), fuso = process.env.TZ_NEGOCIO || "America/Sao_Paulo") {
  if (!h.ligado) return true;
  const partes = new Intl.DateTimeFormat("en-US", { timeZone: fuso, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(agora);
  const dia = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(partes.find((p) => p.type === "weekday")!.value);
  const hm = `${partes.find((p) => p.type === "hour")!.value.replace("24", "00")}:${partes.find((p) => p.type === "minute")!.value}`;
  if (!h.dias.includes(dia)) return false;
  return h.inicio <= h.fim ? hm >= h.inicio && hm < h.fim : hm >= h.inicio || hm < h.fim;
}
