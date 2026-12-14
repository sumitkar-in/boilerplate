# syntax=docker/dockerfile:1

FROM node:26-alpine AS web-build
RUN apk add --no-cache python3 make g++ gcc
RUN npm i -g pnpm@11.10.0
WORKDIR /repo
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json
COPY packages/ui-common/package.json ./packages/ui-common/package.json
COPY packages/contracts ./packages/contracts
COPY tsconfig.base.json ./tsconfig.base.json
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
  pnpm config set store-dir /pnpm/store \
  && pnpm config set fetch-timeout 600000 \
  && pnpm install --frozen-lockfile
COPY . .
ENV VITE_API_URL=/api/v1
RUN pnpm --filter web... build

FROM nginx:1.31-alpine
# No certificate or key is baked into the image. The host mounts them at /etc/nginx/certs at run time
# (self-signed.crt and self-signed.key; setup.sh generates a locally-trusted pair for development). Without them
# nginx refuses to start, which is deliberate: a built-in key would be shared by every copy of the image.
RUN mkdir -p /etc/nginx/certs
COPY infra/docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY --from=web-build /repo/apps/web/dist /usr/share/nginx/html
