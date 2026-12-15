FROM node:20-alpine AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/storefront/package.json ./apps/storefront/package.json

RUN pnpm install --no-frozen-lockfile

COPY apps/storefront ./apps/storefront

WORKDIR /app/apps/storefront
# Root domain stores live under (<store>.<root>); baked into the bundle at build time.
ARG VITE_SITE_ROOT_DOMAIN=zetsite.com
ENV VITE_SITE_ROOT_DOMAIN=$VITE_SITE_ROOT_DOMAIN
RUN pnpm run build

# Renders pages to HTML (the storefront-ssr service in docker-compose.yml).
# The bundle has no dependencies beyond Node itself.
FROM node:20-alpine AS ssr

WORKDIR /app
# package.json is what marks the built .js files as ES modules.
COPY --from=build /app/apps/storefront/package.json ./package.json
COPY --from=build /app/apps/storefront/dist ./dist
COPY --from=build /app/apps/storefront/dist-ssr ./dist-ssr
COPY --from=build /app/apps/storefront/server/server.mjs ./server/server.mjs

ENV NODE_ENV=production
EXPOSE 3000
USER node
CMD ["node", "server/server.mjs"]

# Serves the built files and sends page requests to the renderer. Both images
# come from the same build stage, so their asset names always match.
FROM nginx:1.27-alpine AS web

COPY apps/storefront/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/storefront/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
