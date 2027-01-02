import { ok, rota } from "@/lib/api";
import { quadroDeTextos } from "@/lib/regua-textos";

export const dynamic = "force-dynamic";

/** Só leitura: pôr texto no ar é do dono, no painel. */
export const GET = rota(async () => ok({ textos: await quadroDeTextos() }));
