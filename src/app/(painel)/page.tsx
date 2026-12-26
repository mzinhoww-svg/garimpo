import { PainelVisaoGeral } from "@/components/visao-geral";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Visão geral" };

export default async function VisaoGeral({ searchParams }: { searchParams: Promise<{ aba?: string; n?: string }> }) {
  const [sp, eu] = await Promise.all([searchParams, exigirUsuario()]);
  return <PainelVisaoGeral nome={eu.nome} aba={sp.aba} n={sp.n} />;
}
