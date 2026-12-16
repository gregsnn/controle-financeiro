# Imagem única: compila o app (modo com servidor, na raiz do endereço) e roda a API, que
# também entrega o app. Funciona em x86 e em Arm (VM grátis da Oracle).

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN VITE_BACKEND=api VITE_BASE=/ npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server/src ./server/src
COPY server/migrations ./server/migrations
COPY server/tsconfig.json ./server/tsconfig.json
COPY src/shared/api ./src/shared/api
COPY --from=build /app/dist ./dist
ENV STATIC_DIR=/app/dist PORT=8787
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8787/api/v1/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node_modules/.bin/tsx", "server/src/index.ts"]
