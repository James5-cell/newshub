FROM node:22-alpine AS builder
WORKDIR /usr/src
RUN apk add --no-cache python3 make g++
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build

FROM node:22-alpine
WORKDIR /usr/app
RUN mkdir -p /usr/app/.data && chown -R node:node /usr/app
COPY --from=builder --chown=node:node /usr/src/dist/output ./output
ENV HOST=0.0.0.0 PORT=4444 NODE_ENV=production
EXPOSE 4444
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4444/api/health || exit 1
CMD ["node", "output/server/index.mjs"]
