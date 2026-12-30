/** Estilos do Estúdio: cada um tem par de fontes, cores e cantos próprios. Os contrastes são conferidos em tests/estudio.test.mjs. */

export type Cores = {
  fundo: string;
  superficie: string;
  texto: string;
  suave: string;
  /** Bloco de cor cheia (capa, notas) e o texto em cima dele. */
  forte: string;
  noForte: string;
  /** Botão principal. */
  acao: string;
  naAcao: string;
  /** Cor viva em cima do bloco forte: estrelas, botão da capa. */
  realce: string;
};
export type Tema = { nome: string; titulo: Fonte; corpo: Fonte; peso: number; tamanho: number; entrelinha: number; raio: number; selo: "redondo" | "arco" | "quadrado"; cores: Cores };

/** arquivo em public/modelos/estudio/fontes, família e se é variável. */
export const FONTES = {
  gloock: ["Gloock", 0],
  "young-serif": ["Young Serif", 0],
  staatliches: ["Staatliches", 0],
  sansita: ["Sansita", 0],
  marcellus: ["Marcellus", 0],
  caprasimo: ["Caprasimo", 0],
  "bodoni-moda": ["Bodoni Moda", 1],
  "baloo-2": ["Baloo 2", 1],
  grandstander: ["Grandstander", 1],
  "big-shoulders-display": ["Big Shoulders", 1],
  mulish: ["Mulish", 1],
  "nunito-sans": ["Nunito Sans", 1],
  figtree: ["Figtree", 1],
} as const;
export type Fonte = keyof typeof FONTES;

const claro = { fundo: "#ffffff", texto: "#14181b", suave: "#4b555c" };

export const TEMAS = {
  // comida
  mare: { nome: "Maré", titulo: "young-serif", corpo: "mulish", peso: 400, tamanho: 1, entrelinha: 1.04, raio: 6, selo: "redondo", cores: { ...claro, superficie: "#e9f2f3", forte: "#0b3f4a", noForte: "#ffffff", acao: "#0b5f6e", naAcao: "#ffffff", realce: "#ffd95c" } },
  cantina: { nome: "Cantina", titulo: "gloock", corpo: "figtree", peso: 400, tamanho: 1.06, entrelinha: 1, raio: 0, selo: "arco", cores: { ...claro, superficie: "#eef3ee", forte: "#12402c", noForte: "#ffffff", acao: "#a3182b", naAcao: "#ffffff", realce: "#c9e7a8" } },
  azulejo: { nome: "Azulejo", titulo: "caprasimo", corpo: "nunito-sans", peso: 400, tamanho: 0.96, entrelinha: 1.02, raio: 18, selo: "redondo", cores: { ...claro, superficie: "#ecf1fb", forte: "#1c3fa0", noForte: "#ffffff", acao: "#1c3fa0", naAcao: "#ffffff", realce: "#ffe14d" } },
  noite: { nome: "Noite", titulo: "gloock", corpo: "mulish", peso: 400, tamanho: 1.06, entrelinha: 1, raio: 4, selo: "arco", cores: { fundo: "#10161a", superficie: "#1b2429", texto: "#f3f6f7", suave: "#b3c0c6", forte: "#1f3a36", noForte: "#ffffff", acao: "#ffd95c", naAcao: "#14181b", realce: "#ffd95c" } },
  brasa: { nome: "Brasa", titulo: "big-shoulders-display", corpo: "figtree", peso: 800, tamanho: 1.3, entrelinha: 0.92, raio: 0, selo: "quadrado", cores: { fundo: "#121314", superficie: "#1e2022", texto: "#f5f6f6", suave: "#b9bfc3", forte: "#8f1322", noForte: "#ffffff", acao: "#ffd23f", naAcao: "#14181b", realce: "#ffd23f" } },
  vinho: { nome: "Vinho", titulo: "young-serif", corpo: "figtree", peso: 400, tamanho: 1, entrelinha: 1.04, raio: 8, selo: "redondo", cores: { ...claro, superficie: "#f3edf0", forte: "#4a1027", noForte: "#ffffff", acao: "#8a1538", naAcao: "#ffffff", realce: "#ffc9d6" } },
  rotulo: { nome: "Rótulo", titulo: "caprasimo", corpo: "figtree", peso: 400, tamanho: 0.98, entrelinha: 1, raio: 14, selo: "quadrado", cores: { ...claro, superficie: "#eef0f1", forte: "#1d2326", noForte: "#ffffff", acao: "#c01f2e", naAcao: "#ffffff", realce: "#ffd23f" } },
  // padaria
  fornada: { nome: "Fornada", titulo: "sansita", corpo: "nunito-sans", peso: 800, tamanho: 1.04, entrelinha: 1, raio: 14, selo: "redondo", cores: { ...claro, superficie: "#e9f1fa", forte: "#16365c", noForte: "#ffffff", acao: "#1c4f8f", naAcao: "#ffffff", realce: "#ffe07a" } },
  confeito: { nome: "Confeito", titulo: "caprasimo", corpo: "nunito-sans", peso: 400, tamanho: 0.96, entrelinha: 1.02, raio: 22, selo: "redondo", cores: { ...claro, superficie: "#fceff4", forte: "#f9bfd2", noForte: "#4d0f28", acao: "#a81e52", naAcao: "#ffffff", realce: "#8d1743" } },
  emporio: { nome: "Empório", titulo: "young-serif", corpo: "nunito-sans", peso: 400, tamanho: 1, entrelinha: 1.04, raio: 4, selo: "arco", cores: { ...claro, superficie: "#edf4ef", forte: "#cfe5d3", noForte: "#123824", acao: "#1a5a39", naAcao: "#ffffff", realce: "#1a5a39" } },
  // barbearia
  navalha: { nome: "Navalha", titulo: "staatliches", corpo: "figtree", peso: 400, tamanho: 1.3, entrelinha: 0.92, raio: 0, selo: "quadrado", cores: { fundo: "#0f1418", superficie: "#1a2127", texto: "#f4f6f7", suave: "#b4bfc6", forte: "#b01b2b", noForte: "#ffffff", acao: "#ffffff", naAcao: "#14181b", realce: "#ffffff" } },
  oficina: { nome: "Oficina", titulo: "big-shoulders-display", corpo: "mulish", peso: 800, tamanho: 1.32, entrelinha: 0.92, raio: 6, selo: "quadrado", cores: { ...claro, superficie: "#e8eef0", forte: "#123a36", noForte: "#ffffff", acao: "#123a36", naAcao: "#ffffff", realce: "#9fe3c8" } },
  classico: { nome: "Clássico", titulo: "gloock", corpo: "figtree", peso: 400, tamanho: 1.04, entrelinha: 1, raio: 2, selo: "arco", cores: { fundo: "#101a2b", superficie: "#1a263a", texto: "#f3f5f9", suave: "#b5c0d2", forte: "#dfe6f2", noForte: "#101a2b", acao: "#a8c7ff", naAcao: "#101a2b", realce: "#1d428f" } },
  // salão
  espelho: { nome: "Espelho", titulo: "marcellus", corpo: "nunito-sans", peso: 400, tamanho: 1.02, entrelinha: 1.06, raio: 16, selo: "arco", cores: { ...claro, superficie: "#f4eff8", forte: "#3c1d52", noForte: "#ffffff", acao: "#6a2c91", naAcao: "#ffffff", realce: "#e8ccf5" } },
  vitrine: { nome: "Vitrine", titulo: "bodoni-moda", corpo: "figtree", peso: 500, tamanho: 1.06, entrelinha: 1, raio: 0, selo: "redondo", cores: { ...claro, superficie: "#f2f3f4", forte: "#f6cfd8", noForte: "#3b0d1c", acao: "#14181b", naAcao: "#ffffff", realce: "#8f1f45" } },
  jardim: { nome: "Jardim", titulo: "young-serif", corpo: "mulish", peso: 400, tamanho: 0.98, entrelinha: 1.06, raio: 24, selo: "redondo", cores: { ...claro, superficie: "#edf4f1", forte: "#1d4a42", noForte: "#ffffff", acao: "#1d5c50", naAcao: "#ffffff", realce: "#f8c9d8" } },
  // mercado
  feira: { nome: "Feira", titulo: "baloo-2", corpo: "nunito-sans", peso: 800, tamanho: 1.04, entrelinha: 0.98, raio: 18, selo: "redondo", cores: { ...claro, superficie: "#e9f5ec", forte: "#0a5c36", noForte: "#ffffff", acao: "#0a5c36", naAcao: "#ffffff", realce: "#ffe14d" } },
  sacola: { nome: "Sacola", titulo: "grandstander", corpo: "figtree", peso: 800, tamanho: 0.98, entrelinha: 1, raio: 12, selo: "quadrado", cores: { ...claro, superficie: "#eaf0fb", forte: "#ffd92e", noForte: "#14181b", acao: "#1740a8", naAcao: "#ffffff", realce: "#1740a8" } },
  venda: { nome: "Venda", titulo: "sansita", corpo: "mulish", peso: 800, tamanho: 1.02, entrelinha: 1, raio: 8, selo: "arco", cores: { ...claro, superficie: "#f0f2f6", forte: "#b3182a", noForte: "#ffffff", acao: "#b3182a", naAcao: "#ffffff", realce: "#ffe14d" } },
} satisfies Record<string, Tema>;
export type TemaId = keyof typeof TEMAS;

// ------------------------------------------------------------------ cor da marca do cliente

const canal = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luz = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => canal(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Contraste WCAG entre duas cores #rrggbb. */
export const contraste = (a: string, b: string) => {
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const misturar = (a: string, b: string, t: number) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;

/** Troca a cor da marca nos blocos e no botão, sem perder a leitura. Cor inválida é ignorada. */
export function comCor(c: Cores, cor: string | undefined): Cores {
  const m = /^#?([0-9a-f]{6})$/i.exec(cor?.trim() ?? "");
  if (!m) return c;
  const marca = `#${m[1].toLowerCase()}`;
  const escuro = luz(c.fundo) < 0.2;
  const sobre = (fundo: string) => (contraste(fundo, "#ffffff") >= 4.5 ? "#ffffff" : "#14181b");
  // Tons médios (vermelho puro, cinza) não dão leitura nem com branco nem com preto: escurecem um pouco.
  let forte = marca;
  while (contraste(forte, sobre(forte)) < 4.5) forte = misturar(forte, "#000000", 0.04);
  const noForte = sobre(forte);
  let acao = marca;
  for (let i = 0; i < 30 && (contraste(acao, c.fundo) < 4.5 || contraste(acao, sobre(acao)) < 4.5); i++) acao = misturar(acao, escuro ? "#ffffff" : "#000000", 0.08);
  return { ...c, forte, noForte, realce: noForte, acao, naAcao: sobre(acao) };
}
