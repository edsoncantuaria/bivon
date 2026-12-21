FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
ENV NODE_ENV=production PORT=8787 BIVON_DB=/app/data/bivon.db
VOLUME ["/app/data"]
EXPOSE 8787
CMD ["npx", "tsx", "server/index.ts"]
