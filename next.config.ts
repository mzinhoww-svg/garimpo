import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "@prisma/adapter-better-sqlite3", "pg"],
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // Permite rodar uma segunda cópia (testes) sem brigar com a pasta .next da principal.
  distDir: process.env.GARIMPO_DIST || ".next",
  // Áudio gravado no navegador e amostras para clonar a voz passam por server actions.
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
  // Prévias rodam isoladas (origem "null"): as fontes dos modelos prontos precisam de CORS.
  async headers() {
    return [{ source: "/modelos/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "public, max-age=604800" }] }];
  },
};

export default config;
