# zetsite

A monorepo (pnpm + turbo) building toward a Shopify-style multi-tenant
e-commerce platform. Structure: `services/*` (Express + MongoDB backends:
`auth-service`, `api-service`), `apps/*` (frontends: `builder`, the admin
app; `storefront`, the stores; `site`, the zetsite.com page), `packages/*` (shared code/config).

## Design system — required for all UI work

Every page or component added to `apps/builder` (or any future frontend
app in this repo) **must** follow the design system defined in
[`packages/design-system/DESIGN_SYSTEM.md`](packages/design-system/DESIGN_SYSTEM.md).
This applies regardless of which conversation or session is doing the
work — read that file before building or restyling any UI.

In short:

- Use the Tailwind tokens (`bg-canvas`, `bg-surface`, `text-ink`,
  `bg-accent` with `text-accent-ink`, etc.) from `@zetsite/design-system` —
  never hardcode a Tailwind palette color (`slate-500`, `gray-200`, ...) or a
  raw hex value. Raw colors live only in its `tokens.css`.
- Reuse the shared primitives in `apps/builder/src/components/ui`
  (`Button`, `Input`, `Textarea`, `Select`, `Card`, `Badge`, `IconButton`,
  `Tabs`, `StatTiles`, `PageLoading`) instead of writing new
  `<button>`/`<input>` markup from scratch.
- Follow the visual language described there: near-black panels, one lime
  accent, Geist typeface, borders over shadows, and no transitions. The
  product is sold on speed, so the admin must feel instant: cached data
  first, optimistic saves with Undo, no "Loading..." text.
- Anything that renders a merchant's store inside the admin goes in
  `zs-canvas` or `store-surface`, which keep it light.
- If a new app is added to `apps/*`, wire it to the same preset
  (`presets: [require('@zetsite/design-system/tailwind-preset')]` in its
  `tailwind.config.js`, `@import '@zetsite/design-system/tokens.css'` in
  its root CSS) rather than reinventing tokens.
- If a second frontend app needs the same primitives, promote
  `apps/builder/src/components/ui` into a `packages/ui` workspace package
  so both apps share it — don't fork the components.

## Architecture notes

- Multi-tenancy: a `store` is created at signup (see `auth-service`'s
  signup flow) and every JWT carries `storeId`. All tenant-scoped data
  (products, collections, etc. in `api-service`) is filtered by
  `storeId` from the authenticated request — never trust a client-supplied
  tenant id.
- Shopper recordings: stores record visits (`apps/storefront/src/lib/recorder.ts`)
  for the admin's Recordings page, and the database deletes them after 7 days
  (`services/api-service/src/utils/recordings.ts`). Form fields are always
  masked. Any storefront UI that shows a shopper's name, phone, address or
  note back as text **must** put `data-private` on that element, or it ends up
  in the recording. `recordings` and `recording_chunks` must stay out of
  server backups, which are kept for longer than 7 days.
- Themes made with AI ("coded themes"): a merchant can import one HTML file
  from Claude or Gemini as the whole store theme (Themes > Create with AI,
  `apps/builder/src/pages/storefront/imported/Theme*`). It is split into
  `data-zs-part` parts (`CodedTheme` in `@zetsite/shared`) and kept in the
  `store_themes` doc as `coded.draft`/`coded.published`, with `codedActive`
  saying the store uses it; `activeThemeId` stays as the fallback. The store
  fills its `data-zs` tags with live products (`packages/theme-kit/src/coded.ts`,
  run on the server with linkedom in `entry-server.tsx`) and puts its own buy
  box, cart and checkout in (`apps/storefront/src/components/CodedStorePage.tsx`).
  The store itself adds "See all" under homepage lists and page numbers
  (`?page=N`) on collection pages; `/collections/all` is every product.
  The tag list is the contract with the AI prompt (`themePrompt.ts`): change
  both together.
- Checkout fraud protection: every order goes through `assessOrder`
  (`services/api-service/src/utils/fraud.ts`) before stock is reserved:
  blocklist, Cloudflare Turnstile bot check, per-phone/device velocity limits,
  then a 0–100 risk score with reasons, saved on the order as `risk`/`signals`.
  The browser half (device id, form timing, Turnstile token) is added in
  `submitStorefrontOrder` (`packages/theme-kit/src/checkoutProtection.ts`), so
  any new order form must submit through it. Merchants manage it in
  Settings > Fraud protection; defaults apply to every store with no setup.
- Analytics and Marketing: the store's own visit tracker
  (`packages/theme-kit/src/storeAnalytics.ts`, no cookies, nothing personal)
  writes one `analytics_sessions` doc per visit (`services/api-service/src/utils/analytics.ts`):
  channel (Facebook, Google, Direct...), utm tags, device, and whether it reached
  cart, checkout and an order. Cart and checkout are counted inside the Meta Pixel
  functions every theme already calls (`trackPixelAddToCart`,
  `trackPixelInitiateCheckout`), and `submitStorefrontOrder` sends the visit id,
  so each order gets an `attribution`. Sales figures always come from orders.
- Discounts: codes in `discounts` (`services/api-service/src/utils/discounts.ts`).
  The order route works the amount out again from the code and never trusts
  the browser; an order stores `discount` and `discountTotal`, and
  `total = subtotal - discountTotal + shippingCost`. Only the cart checkout
  (`apps/storefront/src/pages/CheckoutPage.tsx`) has a code field so far;
  `?discount=CODE` links fill it in.
- Local dev: `docker compose up -d --build` runs the full stack (mongo,
  auth-service, api-service, builder, caddy). `apps/builder`'s nginx
  proxies `/api/v1/auth/*` to `auth-service` and `/api/*` to
  `api-service`.
- Image storage: currently local disk in `api-service`, with a full
  sharp-based pipeline (WebP+AVIF variants, content-hash filenames,
  immutable caching). Migrating to R2 + ImageKit (or equivalent CDN) is a
  deliberately deferred decision, not a gap — see
  [`docs/image-storage-cdn.md`](docs/image-storage-cdn.md) before doing
  that migration or touching `services/api-service/src/services/fileService.ts`'s
  storage layer.
- File library: every upload is listed per store in the `media` collection
  (`services/api-service/src/utils/media.ts`) and shown on the admin's Files
  page. Any new image setting uses `ImageField`, or `MediaPicker` for several
  files; don't post to `/uploads` directly. Deleting a library entry never
  deletes the file, since pages and other stores may share it.
- Production deploy: zetsite shares one VPS and one Caddy instance with a
  separate product (zetsales) — see
  [`infra/edge-ask-gateway/README.md`](infra/edge-ask-gateway/README.md)
  before touching custom domains, `on_demand_tls`, or anything cert/TLS
  related. That gateway is what makes merchant custom domains (Settings >
  Domains) actually get a certificate in production; it isn't part of this
  repo's own `docker-compose.yml` or deploy workflow, so it's easy to forget
  it exists.
