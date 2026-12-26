import "server-only";

import { execSync } from "node:child_process";

/**
 * Comunidade do Garimpo no GitHub (só leitura, API pública): estrelas, quem deu as últimas
 * e se saiu atualização no repositório desde a versão que está rodando aqui.
 */

export const REPO = (process.env.GARIMPO_REPO || "matheusmongarde/garimpo").replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "");
const API = "https://api.github.com";
// A lista de quem deu estrela agora pede login no GitHub: com GITHUB_TOKEN (só leitura pública) ela aparece.
const CABECALHOS: Record<string, string> = {
  accept: "application/vnd.github+json",
  "user-agent": "garimpo-painel",
  "x-github-api-version": "2022-11-28",
  ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

export type Estrelas = { total: number; forks: number; url: string; recentes: { login: string; avatar: string; quando: string | null }[]; lidoEm: string };
export type Atualizacao = { local: string | null; novos: number; commits: { sha: string; titulo: string; quando: string }[]; url: string } | null;

// A API pública deixa 60 pedidos por hora por IP: guarda a resposta por um minuto.
let cacheEstrelas: { em: number; dado: Estrelas } | null = null;
let cacheAtualizacao: { em: number; dado: Atualizacao } | null = null;

export async function lerEstrelas(): Promise<Estrelas | null> {
  if (cacheEstrelas && Date.now() - cacheEstrelas.em < 60_000) return cacheEstrelas.dado;
  try {
    const r = await fetch(`${API}/repos/${REPO}`, { headers: CABECALHOS, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!r.ok) return cacheEstrelas?.dado ?? null;
    const repo = (await r.json()) as { stargazers_count: number; forks_count: number; html_url: string };
    // As estrelas vêm da mais antiga para a mais nova: a última página tem as recentes.
    const ultima = Math.max(1, Math.ceil(repo.stargazers_count / 100));
    const s = await fetch(`${API}/repos/${REPO}/stargazers?per_page=100&page=${ultima}`, { headers: { ...CABECALHOS, accept: "application/vnd.github.star+json" }, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    const lista = s.ok ? ((await s.json()) as { starred_at?: string; user?: { login: string; avatar_url: string } }[]) : [];
    const recentes = lista
      .filter((x) => x.user)
      .reverse()
      .slice(0, 30)
      .map((x) => ({ login: x.user!.login, avatar: `${x.user!.avatar_url}${x.user!.avatar_url.includes("?") ? "&" : "?"}s=80`, quando: x.starred_at ?? null }));
    const dado: Estrelas = { total: repo.stargazers_count, forks: repo.forks_count, url: repo.html_url, recentes, lidoEm: new Date().toISOString() };
    cacheEstrelas = { em: Date.now(), dado };
    return dado;
  } catch {
    return cacheEstrelas?.dado ?? null;
  }
}

function commitLocal(): string | null {
  try {
    return execSync("git rev-parse HEAD", { cwd: process.cwd(), stdio: ["ignore", "pipe", "ignore"], timeout: 3_000 }).toString().trim() || null;
  } catch {
    return null;
  }
}

/** Commits que já estão no GitHub e ainda não estão aqui. */
export async function lerAtualizacao(): Promise<Atualizacao> {
  if (cacheAtualizacao && Date.now() - cacheAtualizacao.em < 10 * 60_000) return cacheAtualizacao.dado;
  const local = commitLocal();
  try {
    if (!local) return null;
    const r = await fetch(`${API}/repos/${REPO}/compare/${local}...main`, { headers: CABECALHOS, signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!r.ok) return null;
    const c = (await r.json()) as { ahead_by: number; html_url: string; commits: { sha: string; commit: { message: string; author?: { date?: string } } }[] };
    const dado: Atualizacao = {
      local: local.slice(0, 7),
      novos: c.ahead_by,
      url: c.html_url,
      commits: c.commits
        .slice(-8)
        .reverse()
        .map((x) => ({ sha: x.sha.slice(0, 7), titulo: x.commit.message.split("\n")[0].slice(0, 140), quando: x.commit.author?.date ?? "" })),
    };
    cacheAtualizacao = { em: Date.now(), dado };
    return dado;
  } catch {
    return null;
  }
}
