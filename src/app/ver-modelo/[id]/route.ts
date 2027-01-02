import { db } from "@/lib/db";
import { paginaSimples, respostaHtmlIsolada } from "@/lib/html-seguro";
import { montarPagina, ramoDoEstudio } from "@/lib/estudio/pagina";
import { aplicarTrocas, preencher, valoresDoNegocio, VARIAVEIS, type Troca } from "@/lib/modelos";
import { usuarioAtual } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Modelo preenchido com os valores de exemplo (só para quem está no painel). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await usuarioAtual())) return respostaHtmlIsolada(paginaSimples("Entre no painel", "Faça login para ver o modelo."), 401);
  const { id } = await params;
  const m = await db.modelo.findUnique({ where: { id } });
  if (!m) return respostaHtmlIsolada(paginaSimples("Modelo não encontrado", ""), 404);
  let trocas: Troca[] = [];
  try {
    trocas = JSON.parse(m.trocas);
  } catch {
    /* sem trocas */
  }
  let proprio: Record<string, string> = {};
  try {
    proprio = JSON.parse(m.exemplo);
  } catch {
    /* sem exemplo próprio */
  }
  const exemplo = { ...Object.fromEntries(VARIAVEIS.map((v) => [v.id, v.exemplo])), ...proprio };
  const ramo = ramoDoEstudio(m.html);
  if (ramo) return respostaHtmlIsolada(montarPagina(ramo, { ...valoresDoNegocio({ nome: "Seu negócio", whatsapp: "5547999990000" }), ...proprio }));
  const html = preencher(aplicarTrocas(m.html, trocas), new Proxy(exemplo as Record<string, string>, { get: (o, k: string) => o[k] ?? `[${k}]` }));
  return respostaHtmlIsolada(html);
}
