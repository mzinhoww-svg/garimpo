import { ErroApi, ok, rota } from "@/lib/api";
import { fazerCopia, listarCopias } from "@/lib/copias";
import { ehSqlite } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = rota(async () => ok(await listarCopias()));

export const POST = rota(async () => {
  if (!ehSqlite()) throw new ErroApi(409, "sem_copia_local", "O banco é Postgres: use a cópia do provedor.");
  return ok({ copia: await fazerCopia() }, 201);
});
