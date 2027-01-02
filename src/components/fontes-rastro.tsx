import { Map as MapaIc, MapPin, Radar, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";

/** Cada jeito de achar negócios, com o ícone dele (o mesmo em todo o Garimpo). */
export const FONTES: Record<string, { nome: string; Ic: LucideIcon; cor: string; como: string }> = {
  rastro: { nome: "Rastro", Ic: Radar, cor: "#22c55e", como: "Navegador de verdade no Google Maps" },
  google_places: { nome: "Google Places", Ic: MapPin, cor: "#3b82f6", como: "API oficial do Google" },
  serper: { nome: "Serper", Ic: Search, cor: "#f59e0b", como: "Resultados do Maps por API" },
  osm: { nome: "OpenStreetMap", Ic: MapaIc, cor: "#a78bfa", como: "Mapa aberto, grátis" },
};

export function IconeFonte({ id, tamanho = 14 }: { id: string; tamanho?: number }) {
  const f = FONTES[id];
  if (!f) return null;
  return (
    <span title={f.nome} className="inline-grid shrink-0 place-items-center rounded-full" style={{ width: tamanho + 8, height: tamanho + 8, background: `${f.cor}22`, color: f.cor }}>
      <f.Ic style={{ width: tamanho, height: tamanho }} aria-hidden />
      <span className="sr-only">{f.nome}</span>
    </span>
  );
}

/** Fileira das fontes: as ligadas acesas, as outras com o atalho para ligar. */
export function FileiraFontes({ ligadas }: { ligadas: string[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Fontes de busca">
      {Object.entries(FONTES).map(([id, f]) => {
        const on = ligadas.includes(id);
        return (
          <li key={id}>
            <Link
              href={`/conexoes?g=rastro&p=${id}`}
              className={`flex h-full items-center gap-3 rounded-[14px] border p-3 transition-colors ${on ? "border-linha bg-superficie" : "border-dashed border-linha bg-transparent opacity-70 hover:opacity-100"}`}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px]" style={{ background: on ? `${f.cor}22` : "var(--rebaixo)", color: on ? f.cor : "var(--tinta-3)" }}>
                <f.Ic className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                  {f.nome}
                  <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-ok" : "bg-tinta-3/40"}`} aria-hidden />
                </span>
                <span className="block truncate text-[12px] text-tinta-3">{on ? f.como : "Desligada · ligar"}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
