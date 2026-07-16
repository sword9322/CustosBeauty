FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json client/package-lock.json ./client/

# Use npm install for client: lockfile can drift on optional/native deps across platforms
RUN npm ci && npm --prefix client install --no-audit --no-fund

COPY . .

RUN npm --prefix client run build

ENV NODE_ENV=production
ENV DATABASE_PATH=/data/cosmocontrol.sqlite

EXPOSE 3000

CMD ["npx", "tsx", "server/src/index.ts"]
