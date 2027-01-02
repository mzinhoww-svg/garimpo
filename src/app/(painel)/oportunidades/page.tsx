import Link from "next/link";

import { PainelOportunidades } from "@/components/painel-oportunidades";
import { configOferta } from "@/lib/config";
import { pesoDoSite } from "@/lib/oferta";
import { carregarOportunidades } from "@/lib/oportunidades";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Oportunidades" };
export const dynamic = "force-dynamic";

export default async function Oportunidades({ searchParams }: { searchParams: Promise<{ busca?: string }> }) {
  await exigirUsuario();
  const { busca } = await searchParams;
  const [{ pistas, buscas, total, cortado }, oferta] = await Promise.all([carregarOportunidades(), configOferta()]);
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-[760px]">
          <p className="text-[15px] text-tinta-3">
            Tudo o que o Rastro já achou, de todas as buscas e fontes, num mapa só. O calor mostra onde ainda tem gente para abordar e onde você já passou. Clique num negócio e garimpe em volta dele.
          </p>
        </div>
        <Link href="/rastro" className="btn btn-linha btn-sm">
          Buscar por cidade
        </Link>
      </header>
      <PainelOportunidades pistas={pistas} buscas={buscas} total={total} cortado={cortado} pesoSite={pesoDoSite(oferta.tipo)} buscaInicial={busca} />
    </>
  );
}
