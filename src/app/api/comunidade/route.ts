import { lerAtualizacao, lerEstrelas } from "@/lib/comunidade";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Estrelas e atualizações do repositório, para a página de agradecimento (só para quem está logado). */
export async function GET() {
  if (!(await usuarioAtual())) return Response.json({ erro: "sem_sessao" }, { status: 401 });
  const [estrelas, atualizacao] = await Promise.all([lerEstrelas(), lerAtualizacao()]);
  return Response.json({ estrelas, atualizacao }, { headers: { "cache-control": "no-store" } });
}
