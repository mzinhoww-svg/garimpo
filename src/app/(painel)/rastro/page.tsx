import Link from "next/link";

import { BuscaRastro } from "@/components/busca-rastro";
import { FileiraFontes } from "@/components/fontes-rastro";
import { configOferta } from "@/lib/config";
import { db } from "@/lib/db";
import { fontesLigadas, NOME_FONTE } from "@/lib/rastro";
import { exigirUsuario } from "@/lib/sessao";

export const metadata = { title: "Rastro" };

export default async function Rastro() {
  await exigirUsuario();
  const [fontes, achados, oferta] = await Promise.all([fontesLigadas(), db.achado.count(), configOferta()]);
  return (
    <>
      <header className="mb-8 max-w-[720px]">
        <h1 className="text-[34px] leading-[1.02] sm:text-[44px]">O que vamos garimpar hoje?</h1>
        <p className="mt-3 text-[16px] text-tinta-3">
          {fontes.length > 1 ? `Procura ao mesmo tempo em ${fontes.map((f) => NOME_FONTE[f.id]).join(", ")} e junta os repetidos.` : "Procura no Google Maps com um navegador de verdade."}{oferta.tipo === "site" ? " Sem site, nota alta e celular é o alvo mais quente." : " Nota alta, movimento e celular é o alvo mais quente."}
          {achados > 0 && (
            <>
              {" "}Já garimpou <b className="font-semibold text-tinta">{achados.toLocaleString("pt-BR")}</b> lugares,{" "}
              <Link href="/oportunidades" className="link">
                todos em Oportunidades
              </Link>
              .
            </>
          )}
        </p>
      </header>
      <div className="mb-6">
        <FileiraFontes ligadas={fontes.map((f) => f.id)} />
      </div>
      {!fontes.length && (
        <div className="mb-6 rounded-[14px] border border-alerta/30 bg-alerta-suave px-5 py-4 text-[14px] text-alerta">
          Nenhuma fonte do Rastro ligada.{" "}
          <Link href="/conexoes?g=rastro" className="link text-alerta">
            Ligar em Conexões
          </Link>
          .
        </div>
      )}
      <BuscaRastro />
    </>
  );
}
