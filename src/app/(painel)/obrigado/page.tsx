import { EstrelasAoVivo } from "@/components/estrelas-ao-vivo";
import { lerAtualizacao, lerEstrelas } from "@/lib/comunidade";

export const metadata = { title: "Obrigado" };
export const dynamic = "force-dynamic";

export default async function Obrigado() {
  const [estrelas, atualizacao] = await Promise.all([lerEstrelas(), lerAtualizacao()]);
  return (
    <div className="mx-auto max-w-[980px]">
      <EstrelasAoVivo inicial={estrelas} atualizacaoInicial={atualizacao} />
    </div>
  );
}
