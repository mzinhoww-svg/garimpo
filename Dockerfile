# Garimpo na Vertra Cloud: sistema (Next.js) + WhatsApp por QR code no mesmo contêiner.
# Na Vertra, /app é o disco persistente e esconde o que a imagem tiver lá:
# por isso o código fica em /srv/garimpo e só os dados ficam em /app.
FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /srv/garimpo
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
RUN npm ci --no-audit --no-fund
COPY servicos/whatsapp/package.json servicos/whatsapp/package-lock.json ./servicos/whatsapp/
RUN npm ci --prefix servicos/whatsapp --no-audit --no-fund
COPY . .
# O contêiner roda com um usuário comum: tudo que grava em tempo de execução aponta para /app ou /tmp.
RUN npm run build && rm -rf .next/cache dados && ln -s /app/dados dados && ln -s /tmp/garimpo-cache .next/cache

FROM base
WORKDIR /srv/garimpo
ENV NODE_ENV=production PORT=3000 HOME=/tmp
COPY --from=build /srv/garimpo ./
EXPOSE 3000
CMD ["node", "scripts/vertra.mjs"]
