/**
 * Novidades do Garimpo: o que mudou em cada versão, em português de gente.
 * A mais nova primeiro. O topo do painel avisa quando tem uma que você ainda não viu.
 */
export type Novidade = { versao: string; data: string; titulo: string; itens: string[] };

export const NOVIDADES: Novidade[] = [
  {
    versao: "0.3",
    data: "2026-12-03",
    titulo: "O Garimpo foi aprimorado: território, mira e prévias no ar",
    itens: [
      "Todas as fontes buscam juntas (Rastro, Google Places, Serper e OpenStreetMap) e o repetido vira um lugar só.",
      "Toda busca fica guardada em Oportunidades, com o mapa de calor e o raio-x de quem ainda ninguém abordou.",
      "Garimpar ao redor: clique num negócio, escolha 5, 10, 20 ou 50 km e os nichos, e o Garimpo varre a área.",
      "O Rastro ficou bem mais rápido: lê a lista do Maps direto do JSON, sem abrir lugar por lugar.",
      "Prévias no Cloudflare Pages: cada prévia vira um site próprio, no ar mesmo com o seu computador desligado.",
      "Vende qualquer coisa: diga o que você vende (site, marketing, produto, serviço…) e a chance no mapa e a IA se ajustam.",
      "Topo novo com o tema claro/escuro numa pílula, e a troca de tema sem piscar (inclusive no mapa).",
      "Ícones de cada tipo de negócio e de cada fonte de busca.",
      "Rastreamento: veja quem abriu cada prévia, onde clicou (mapa de calor), até onde rolou e quem foi pro WhatsApp.",
      "Visão geral nova: números, caminho das etapas com os rostos de cada negócio e o painel dos mais quentes.",
    ],
  },
  {
    versao: "0.2",
    data: "2026-11-30",
    titulo: "IA, voz, áudio, travas e custos",
    itens: ["IA que conversa no WhatsApp (ou só sugere).", "Áudio: transcreve o que chega e responde em voz.", "Travas de segurança e o módulo de Custos."],
  },
];

export const NOVIDADE_ATUAL = NOVIDADES[0].versao;
