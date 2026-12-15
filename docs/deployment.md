# Deploying zetsite

How production is put together, what has to be set once on the server, and
how store addresses and merchant custom domains work.

## How it runs

One VPS runs `docker compose up -d --build` from this repo:

| Service       | Port (host:container) | Serves                                   |
| ------------- | --------------------- | ---------------------------------------- |
| caddy         | 80, 443               | TLS and routing for every hostname       |
| site          | none                  | The public page at `zetsite.com` (`www` redirects to it) |
| builder       | 3100:80               | Admin app: `admin.zetsite.com` (`app` redirects to it; so do the admin's old paths on `zetsite.com`) |
| storefront    | 3200:80               | Every store, on any other hostname       |
| storefront-ssr | none                 | Renders store pages to HTML for storefront |
| auth-service  | 4012:4002             | Accounts, stores, domains, TLS `ask` check |
| api-service   | 4011:4001             | Products, orders, themes, uploads        |
| mongo         | none                  | Database (volume `mongo-data`)           |

Pushing to `main` runs `.github/workflows/deploy.yml`. It pulls the repo on
the server, rebuilds, and waits up to 2 minutes each for auth-service,
api-service and storefront-ssr to report healthy. If they don't, the workflow fails and prints
their last 80 log lines, so a broken deploy shows up as a red run, not as a
silently broken site.

### How a store page is served

`storefront` (nginx) serves files and `/api` itself and asks `storefront-ssr`
for every page. That service fetches the store's data from api-service and
returns finished HTML, so shoppers see the page before any JavaScript loads.
If it is down, restarting or slower than 5 seconds, nginx sends the plain app
instead and the browser draws the page: slower, but nothing breaks.

To see which one a page got:

```sh
curl -sI https://<store>.zetsite.com/ | grep -i x-rendered   # "server" is the fast path
```

`browser` is normal for password-protected, preview and unknown-store pages.
No header at all means nginx fell back; check
`docker compose logs storefront-ssr`.

zetsite shares this VPS and its Caddy with zetsales. Read
[`infra/edge-ask-gateway/README.md`](../infra/edge-ask-gateway/README.md)
before changing `Caddyfile`, `on_demand_tls`, or anything certificate-related.

## One-time setup

### 1. DNS for the platform domain

At the registrar for `zetsite.com`, point all of these at the VPS IP:

| Type | Name  | Value       | Why                                          |
| ---- | ----- | ----------- | -------------------------------------------- |
| A    | `@`   | VPS IP      | Marketing site, and the target merchants' A records copy |
| A    | `*`   | VPS IP      | Every store address (`brownbazar.zetsite.com`) |
| A    | `www` | VPS IP      | Not needed if `*` exists, harmless to add    |
| A    | `admin` | VPS IP      | Not needed if `*` exists, harmless to add    |

The wildcard record is what makes a new store's address work the moment it
signs up, with no DNS change per store.

### 2. Server `.env`

Copy `.env.production.example` to `.env` next to `docker-compose.yml` and
fill it in. Two values are enforced:

- `NODE_ENV=production`
- `JWT_SECRET`: at least 32 characters, generated with `openssl rand -hex 32`.

With `NODE_ENV=production` and a placeholder or short secret, both services
refuse to start, and the deploy's health check fails. Set this **before** the
next push to `main`.

Leave `COOKIE_DOMAIN` empty. A `.zetsite.com` cookie would be sent to every
store subdomain, and stores can contain merchant-written HTML, so one store
could make admin API calls as any merchant who visits it.

`SITE_ROOT_DOMAIN` is also passed into the builder and storefront images at
build time (it is how the storefront reads the store from the hostname), so
change it in `.env` and rebuild if the platform domain ever changes.

## Store addresses

Every store gets a free address at signup: `https://<subdomain>.zetsite.com`.

- Signup suggests the subdomain from the store name and checks it live. The
  merchant can edit it. Rules: 3–40 characters, letters, numbers and hyphens,
  no leading/trailing/double hyphen, and not a reserved name (`www`, `app`,
  `api`, `admin`, `mail`, `shop`, ...; full list in
  `services/auth-service/src/utils/storeHosts.ts`).
- The merchant can change it later in **Settings > Domains > ... > Change
  address**. The old address keeps working and redirects to the store's
  primary address, so printed links and ads don't break. Old addresses stay
  reserved for that store and are never given to another store.

## Custom domains (merchant flow)

From **Settings > Domains > Connect existing domain**:

1. The merchant enters a domain they own.
2. The page shows the exact DNS records to add, compared live against the
   domain's current DNS:
   - Root domain (`brand.com`): an A record for `@` pointing at the VPS IP
     (read live from `zetsite.com`'s own A record) and a `www` CNAME to
     `zetsite.com`.
   - Subdomain (`shop.brand.com`): one CNAME to `zetsite.com`.
3. While anything is pending, the page rechecks every 15 seconds on its own
   (or at once with **Check now**). It asks the domain's own nameservers and
   four public resolvers, and shows each one's answer. One of them pointing
   here is enough. A Cloudflare-proxied record can't be matched, so the page
   asks the merchant to switch it to "DNS only".
4. Once DNS points here, the domain is **verified**. Caddy issues a
   certificate on the first HTTPS request (usually within a minute or two);
   until then the row shows **SSL pending**.
5. When the certificate is live, the store's first connected domain becomes
   its **primary** domain automatically. Every other address, including the
   free one, then redirects visitors to it. The merchant can switch the
   primary to any connected domain, or back to the free address, from the
   row menu.

Removing a domain that is primary switches the store back to its free
address.

Certificates are only issued for hostnames that are a real store's
subdomain (current or old) or a merchant's verified domain; anything else is
refused at the TLS handshake. That check is `GET /api/v1/auth/subdomains/allow`.

## Facebook & Instagram app (Meta catalogue)

Apps > Facebook & Instagram gives every store a product feed URL that Meta
can pull hourly. That part needs no setup. One-click **Connect with
Facebook** (zetsite creates, names, renames and refreshes the catalogue
itself) needs a Meta developer app owned by zetsite:

1. developers.facebook.com > Create app > type **Business**, then add the
   **Facebook Login for Business** and **Marketing API** products.
2. Facebook Login for Business > Settings > Valid OAuth Redirect URIs:
   `https://admin.zetsite.com/api/v1/meta/callback`.
3. Optional but recommended: create a Login configuration (system-user
   token, permissions `business_management`, `catalog_management`,
   `ads_management`) and put its id in `META_LOGIN_CONFIG_ID`. Tokens from
   it don't expire; without it, merchants reconnect every ~60 days.
4. Put `META_APP_ID` / `META_APP_SECRET` in the server `.env` and redeploy.

While the app is in **Development** mode only people with a role on the app
(you, testers) can connect, which is enough to try it on your own business.
For every merchant to use it, Meta requires **Business Verification** and
**App Review** for those three permissions (with a screencast of the flow),
plus a privacy policy URL on the app.

## Limits worth knowing

- **Let's Encrypt rate limit.** Each store subdomain gets its own
  certificate on demand, and Let's Encrypt issues at most 50 new
  certificates per registered domain per week. Past roughly 50 signups a week
  on `zetsite.com`, new stores would wait for a certificate. The fix is one
  wildcard certificate for `*.zetsite.com`, which requires a DNS challenge:
  a Caddy build with your DNS provider's plugin (for example Cloudflare) and
  an API token. Merchant custom domains are separate registered domains and
  are not affected.
- **eTLDs.** Custom-domain DNS instructions assume single-part TLDs
  (`.com`, `.net`, `.shop`). For `shop.brand.co.uk` the suggested record name
  is off by one label.

## Checking a deploy

```sh
docker compose ps                              # all services "healthy" / "running"
curl -s https://admin.zetsite.com/api/v1/auth/health
docker compose logs --tail=80 auth-service api-service storefront-ssr caddy
```
