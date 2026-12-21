# Imagem de produção: compila o cliente e roda o servidor (que serve o cliente, a API e o WebSocket).
# docker build -t seawar .
# docker run -p 3000:3000 -v seawar-data:/data seawar
# No Railway: railway.json (raiz) e um Volume montado em /data.
FROM node:24-slim

WORKDIR /app

# dependências primeiro (camada reaproveitada enquanto os package.json não mudam)
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

ENV NODE_ENV=production \
    PORT=3000 \
    DB_FILE=/data/seawar.db
RUN mkdir -p /data && chown node:node /data && chmod +x /app/docker-entrypoint.sh
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

# a entrada acerta o dono do volume /data e troca para o usuário "node";
# depois roda node direto (sem npm no meio) para o SIGTERM chegar ao servidor, que salva o progresso antes de sair
WORKDIR /app/server
ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "--import", "tsx", "src/index.ts", "--production"]
