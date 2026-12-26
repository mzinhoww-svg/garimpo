FROM node:22-bookworm-slim
# tar + bzip2 para abrir as vozes baixadas na primeira vez
RUN apt-get update && apt-get install -y --no-install-recommends bzip2 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY . .
ENV VOZ_HOST=0.0.0.0
EXPOSE 4330
CMD ["npm", "start"]
