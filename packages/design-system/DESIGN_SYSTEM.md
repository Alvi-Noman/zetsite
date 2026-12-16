# zetsite Design System

zetsite sells extremely fast storefronts, so the admin has to feel fast too.
The look is near-black panels with one electric-lime accent. The feeling comes
from behaviour: pages answer on the same frame, and the admin shows its own
speed and the store's.

## Where it lives

- [`tokens.css`](./tokens.css): every colour, radius, shadow and font. **The
  only file where a raw colour may appear.** Type sizes and weights still come
  from `@shopify/polaris-tokens`.
- [`tailwind-preset.js`](./tailwind-preset.js): maps the tokens to Tailwind
  classes (`bg-surface`, `text-ink`, ...).
- [`apps/builder/src/components/ui`](../../apps/builder/src/components/ui):
  the shared primitives. If a second frontend app needs them, promote the
  folder to `packages/ui`; don't fork it.
- [`apps/builder/src/index.css`](../../apps/builder/src/index.css): base styles
  and the light reset for store previews (see below).

A new app uses `presets: [require('@zetsite/design-system/tailwind-preset')]`
and imports `@zetsite/design-system/tokens.css` before the Tailwind directives.

## Colour

| Token | Use |
|---|---|
| `canvas` | Page background, and the inside of fields |
| `surface` | Cards, tables, modals |
| `surface-secondary` | Panels inside a card, secondary buttons, quiet chips |
| `surface-hover` | Row and item hover |
| `surface-selected` | Selected tab, avatar or track background |
| `border` / `border-strong` | Dividers / hovered fields and floating panels |
| `ink` / `ink-secondary` / `ink-tertiary` | Main text / supporting text / placeholders and timestamps |
| `accent` / `accent-hover` | Lime fill: the main action, counts that need attention |
| `accent-ink` | Text or icons **on** lime. Never white on lime |
| `link` / `link-hover` / `link-subtle` | Links, focus, the current page, selected rows |
| `danger` `success` `warning` `info` (+ `-subtle`) | Status |
| `chart-1` ... `chart-4`, `chart-muted` | Chart fills, in this order; `chart-muted` is the earlier period |
| `photo` | Behind product photos, which may have transparent parts |

Rules:

- Never use a Tailwind palette colour (`slate-500`) or a raw hex value.
- Lime is for what matters now. If everything on a page is lime, nothing is.
- Opacity modifiers (`border-link/40`) don't work on these tokens. For a glow,
  use `rgb(var(--accent-rgb)_/_0.3)`.
- Status is never colour alone: always with a word.

## Fonts

- **Geist** for all interface text, upright.
- **Noto Sans Bengali** is the fallback for Bangla.
- **Archivo expanded extra-bold italic** (`font-speed`) is for the logo and the
  storefront speed number only. Its file holds just the characters
  `zetsi0123456789.` to stay at 8 KB, so any other text in it will fall back.

Fonts are bundled with the app; don't add Google Fonts links.

## Speed as a feature

- **No transitions.** `--motion-duration` is 0, so `transition-*` classes do
  nothing. There are two animations, both still for people who prefer reduced
  motion: the speed band on the home page, which plays once per visit, and the
  lanes in `components/DnsProgress`, which sweep while we wait on DNS servers
  outside our control. Each lane is a real server's latest answer.
- **Show cached data first.** Use the hooks in `lib/queries.ts`; they keep
  lists between pages and refresh behind. Don't blank a page to reload it.
- **Change the screen first, save after.** Follow `useSetOrderStatus`: update
  at once, offer Undo, and put it back with a message if saving fails.
- **`<PageLoading />`** for a page's first load. It stays hidden for 200 ms, and
  the header's "opened in N ms" timer waits for it, so always use it rather
  than "Loading..." text.
- **Pages are separate downloads.** Register new ones in `App.tsx` with
  `page(() => import(...))`.
- **Only real figures.** The store's speed is measured from shoppers' visits
  (`services/api-service/src/utils/storefrontSpeed.ts`). Never show a made-up
  or sample number; show an empty state.

## Components

- **Button**: `primary` (lime, one per view or per row's next step),
  `secondary`, `ghost`, `danger`; sizes `md` and `sm`.
- **Input / Textarea / Select**: `canvas` inside, lime border and ring on focus.
- **PasswordInput**: every password field. Adds the show/hide eye and a Caps Lock
  warning.
- **Card**: `surface`, 1px border, `rounded-xl`.
- **Badge**: tinted chip; `dot` gives a quiet chip with a coloured dot for
  statuses repeated down a table.
- **Tabs**: segmented filters with optional counts.
- **StatTiles**: headline figures above a list.
- **PageLoading**, **IconButton**, **ResponsiveImage**.
- **Login and signup** share `pages/auth/AuthLayout`: one open page with the
  form in the middle and the speed track along the bottom. The track is `components/speed/useSpeedReplay`.
- **Pictures and files**: `ImageField` for one picture, `components/media/MediaPicker`
  to choose several. Both upload and open the store's Files library.
- Outside `ui`: `OrderStatusBadge`, `Avatar`, `Logo`, `Modal`, and
  `showToast()` from `lib/toast.ts`. Format money and times with
  `lib/format.ts`.

Icons are `lucide-react` only. Panels use borders; shadows are for things that
float (menus, modals, toasts).

## zetsite.com

`apps/site` is one static page with no framework: `index.html`, repeated parts
in `content.ts`, and a little TypeScript. It uses the same tokens and fonts,
with these differences:

- **The page is the proof.** CSS and JavaScript are built into the HTML, photos
  are AVIF and load as they come near. Don't add libraries, trackers or video.
- **Headlines are Geist**, very large and tight. `font-speed` is still for the
  logo and seconds only.
- **The 11 degree lean** of the track's ticks is the recurring shape (store
  windows, slider handle, race bars). Use it for things about speed.
- **Movement follows the visitor's scroll** or a button they pressed, never a
  timer, and stops for people who prefer reduced motion.
- **Every figure has a source**: measured on this visit, measured by us (say
  how), or linked. When themes change, measure `OURS_KB` in `main.ts` again.
- Pictures in `src/img` are real screenshots; say so when the data is a sample.

## Store previews stay light

Theme cards, previews and the editor canvas render a merchant's real store
inside the admin. Wrap any such render in `zs-canvas` or `store-surface`: both
put back the storefront's own light defaults, so the admin's colours, font and
sizes don't leak in.

## Layout

Phones get a bottom bar, tablets an icon rail, desktops the full sidebar. Let
headers and toolbars wrap (`flex-wrap gap-3`), and check pages at 390, 820 and
1440 px wide. Forms use `max-w-3xl`; lists use the full width.
