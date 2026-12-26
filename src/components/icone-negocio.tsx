import { desenhoDoIcone, tipoDoNegocio } from "@/lib/icones-negocio";

/** Selo com o ícone do tipo de negócio, na cor da categoria. */
export function IconeNegocio({ categoria, nome, tamanho = 32 }: { categoria?: string | null; nome?: string | null; tamanho?: number }) {
  const t = tipoDoNegocio(categoria, nome);
  const cor = t.id === "outro" ? "var(--tinta-3)" : t.cor;
  return (
    <span
      title={t.nome}
      className="grid shrink-0 place-items-center rounded-[9px]"
      style={{ width: tamanho, height: tamanho, background: `color-mix(in srgb, ${cor} 16%, transparent)`, color: `color-mix(in srgb, ${cor} 72%, var(--tinta))` }}
    >
      <svg
        width={tamanho * 0.56}
        height={tamanho * 0.56}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: desenhoDoIcone(t.icone) }}
      />
    </span>
  );
}
