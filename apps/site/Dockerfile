FROM node:20-alpine AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/site/package.json ./apps/site/package.json

RUN pnpm install --no-frozen-lockfile

COPY apps/site ./apps/site

WORKDIR /app/apps/site
# Where signup and login live; written into the page's links at build time.
ARG VITE_ADMIN_URL=https://admin.zetsite.com
ENV VITE_ADMIN_URL=$VITE_ADMIN_URL
RUN pnpm run build

FROM nginx:1.27-alpine

COPY apps/site/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/site/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
