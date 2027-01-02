import { ArrowUpRight, Check, MousePointerClick } from "lucide-react";

/**
 * Passo a passo do token do Cloudflare Pages, com um "print" desenhado do formulário do Cloudflare
 * mostrando exatamente o que marcar. O botão abre a criação de token já com a permissão certa
 * (template de token da conta: permissionGroupKeys = Cloudflare Pages · Edit).
 */
const PERMISSOES = encodeURIComponent(JSON.stringify([{ key: "page", type: "edit" }]));
export const LINK_TOKEN_CLOUDFLARE = `https://dash.cloudflare.com/?to=/:account/api-tokens&permissionGroupKeys=${PERMISSOES}&name=${encodeURIComponent("Garimpo - prévias")}`;

function Seletor({ valor, destaque = false }: { valor: string; destaque?: boolean }) {
  return (
    <span
      className={`inline-flex h-8 min-w-0 items-center justify-between gap-2 rounded-[6px] border px-2.5 text-[12px] ${destaque ? "border-[#f38020] bg-[#f38020]/10 font-semibold text-tinta" : "border-linha bg-superficie text-tinta-2"}`}
    >
      <span className="truncate">{valor}</span>
      <span aria-hidden className="text-[9px] opacity-60">▼</span>
    </span>
  );
}

export function GuiaTokenCloudflare() {
  const passos = [
    <>
      Clique em <b>Criar o token no Cloudflare</b> (abaixo). Entre na sua conta, e se tiver mais de uma, escolha a conta onde as prévias vão ficar.
    </>,
    <>
      A tela já vem com a permissão marcada. Confira se está igual ao desenho: <b>Account → Cloudflare Pages → Edit</b>. Se abrir em branco, clique em <b>Create Custom Token</b> e marque assim.
    </>,
    <>
      Em <b>Account Resources</b>, deixe <b>Include</b> e a sua conta. Não precisa mexer em IP nem em validade.
    </>,
    <>
      <b>Continue to summary → Create Token</b>. O Cloudflare mostra o token <b>uma vez só</b>: copie e cole no campo <b>API token</b> aqui.
    </>,
    <>
      O <b>Account ID</b> fica na página inicial da conta (menu <b>⋯</b> ao lado do nome → <b>Copy account ID</b>) ou na lateral de <b>Workers &amp; Pages</b>.
    </>,
  ];
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div>
        <ol className="space-y-3">
          {passos.map((p, i) => (
            <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-tinta-2">
              <span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-rebaixo text-[12px] font-semibold text-tinta">{i + 1}</span>
              <span className="min-w-0 pt-0.5">{p}</span>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a href={LINK_TOKEN_CLOUDFLARE} target="_blank" rel="noreferrer" className="btn btn-acao">
            Criar o token no Cloudflare <ArrowUpRight className="h-4 w-4" />
          </a>
          <span className="text-[12px] text-tinta-3">Abre já com Cloudflare Pages · Edit marcado.</span>
        </div>
      </div>

      {/* "Print" desenhado do formulário do Cloudflare */}
      <figure className="overflow-hidden rounded-[14px] border border-linha bg-rebaixo/60" aria-label="Como fica o formulário do token no Cloudflare">
        <div className="flex items-center gap-1.5 border-b border-linha bg-superficie px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="ml-2 truncate text-[11px] text-tinta-3">dash.cloudflare.com · Create API Token</span>
        </div>
        <div className="space-y-4 p-4">
          <div>
            <p className="text-[11px] font-semibold text-tinta-3">Token name</p>
            <span className="mt-1 flex h-8 items-center rounded-[6px] border border-linha bg-superficie px-2.5 text-[12px] text-tinta">Garimpo - prévias</span>
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-tinta-3">
              Permissions <MousePointerClick className="h-3.5 w-3.5 text-[#f38020]" />
            </p>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              <Seletor valor="Account" destaque />
              <Seletor valor="Cloudflare Pages" destaque />
              <Seletor valor="Edit" destaque />
            </div>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-tinta-3">Account Resources</p>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <Seletor valor="Include" />
              <Seletor valor="Sua conta" />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-linha pt-3">
            <span className="rounded-[6px] px-2.5 py-1.5 text-[12px] text-tinta-3">Cancel</span>
            <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#f38020] px-2.5 py-1.5 text-[12px] font-semibold text-white">
              <Check className="h-3 w-3" /> Continue to summary
            </span>
          </div>
        </div>
        <figcaption className="border-t border-linha px-4 py-2 text-[11px] text-tinta-3">Desenho do formulário: os nomes podem mudar um pouco no Cloudflare, mas os três campos em laranja são os que importam.</figcaption>
      </figure>
    </div>
  );
}
