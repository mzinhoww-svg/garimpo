import { EstrelasAoVivo } from "@/components/estrelas-ao-vivo";
import { lerAtualizacao, lerEstrelas } from "@/lib/comunidade";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Obrigado" };
export const dynamic = "force-dynamic";

export default async function Obrigado() {
  await exigirUsuario();
  const [estrelas, atualizacao] = await Promise.all([lerEstrelas(), lerAtualizacao()]);
  return (
    <div className="mx-auto max-w-[980px]">
      <EstrelasAoVivo inicial={estrelas} atualizacaoInicial={atualizacao} />
    </div>
  );
}
