# Cloud Run · contexto de build = raíz del monorepo:
#   docker build -f services/api/Dockerfile -t servipagos-api .
FROM node:24-slim
ENV NODE_ENV=production PORT=8080
WORKDIR /app

# Monorepo mínimo: raíz + guardián + API (sin apps/ ni el resto).
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/guardian/package.json packages/guardian/tsconfig.json packages/guardian/
COPY services/api/package.json services/api/tsconfig.json services/api/
RUN npm ci --workspace services/api --include-workspace-root=false --omit=dev --no-audit --no-fund

COPY packages/guardian/src packages/guardian/src
COPY services/api/src services/api/src

USER node
EXPOSE 8080
WORKDIR /app/services/api
# Sin paso de build: tsx ejecuta el TypeScript directamente.
CMD ["npx", "--no-install", "tsx", "src/server.ts"]
