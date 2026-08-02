# Blindtest

A zero-backend blind test game for Twitch streamers. Build a playlist, read your
chat **anonymously** (no token, no login), and let viewers guess songs live —
scoring, an OBS overlay, and animations all run **100% in the browser**.

🎮 Live: https://destynyle.github.io/twitchmultigame/
Made by [destynyle_s](https://twitch.tv/destynyle_s).

## How it works

- **No server, no database.** Everything runs client-side and persists to
  `localStorage`. Hosting is a static bundle on GitHub Pages.
- **Anonymous chat reading.** Connects to Twitch IRC over WebSocket as a
  `justinfan` guest — no account or token needed to read a channel's chat.
- **Music, whatever you subscribe to.** Search the catalogue straight from the
  app — **iTunes needs no account, key or setup from anyone**, so a streamer on
  Deezer, or on nothing at all, can build and run a blindtest. It plays 30s
  previews through an `<audio>` element the round controls directly. Spotify
  appears alongside it once you connect your own app (client-side PKCE) and adds
  your library plus full songs via the **Spotify desktop app** (Connect mode).
  You can also paste YouTube, Spotify or Apple Music links; YouTube plays in
  full.
- **Overlay ↔ control sync** over `BroadcastChannel` (same browser, same PC) —
  no server in between. Add the overlay as an OBS Browser Source.

## Scoring

- **Title** and **Artist** are independent targets, each with its own 5s decay
  window (first finder gets the most, 3 → 1 over the window).
- **Combo**: naming title **and** artist in the same message → `(title + artist) × 1.5`.
- **Featuring**: +1 each, revealed on the overlay as soon as found.
- **Malus**: forbidden terms cost points (−1, −2, −3…).
- **Streak**: consecutive rounds with a find grow a multiplier.

## Stack

Turborepo monorepo:

- `apps/app` — Vite + React 18 + Tailwind CSS v4 SPA (the whole game)
- `packages/game-engine` — pure scoring engine (`BlindtestPlugin`), framework-agnostic, tested with Vitest
- `packages/game-types` — shared TypeScript interfaces

### Graphics

Two separate engines, deliberately kept apart.

**Ambient background** (`components/ShaderBackground.tsx`) — one hand-written
WebGL fragment shader, no dependencies, ~4 kB. Used behind the control panels.
Rendered at half resolution, capped at 30 fps, paused when the tab is hidden.

**Overlay cover art** (`components/CoverStage.tsx`) — three renderers, chosen
from the Config page:

| Mode | What it costs | What it is |
|---|---|---|
| `image` *(default)* | nothing | The plain `<img>`. No 3D engine is downloaded. |
| `studio` | ~238 kB gzip, `/overlay` only | Bevelled sleeve, `RoomEnvironment` reflections, ACES tone mapping, max anisotropy. |
| `ps2` *(theme)* | same chunk | Vertex snapping, affine texture warping, 0.22 DPR upscaled with `image-rendering: pixelated`, dithered colour quantisation. |

Notes that cost time to rediscover:

- three + `@react-three/fiber` load through `lazy()`, so the default overlay
  never fetches them. Pinned to **fiber v8**: v9 requires React 19.
- No `drei`. The CSP forbids CDN fetches, so its `Environment`/HDRI presets
  would be blocked; `RoomEnvironment` and `RoundedBoxGeometry` ship inside three
  itself and need no network.
- **Size the cover box from `vh`, never from percentages.** R3F sizes its canvas
  by measuring the parent, so a percentage height resolving against a
  content-sized ancestor feeds back into layout — the canvas once reached
  63000px square. For the same reason the blurred state scales the 3D group
  in-scene rather than applying a CSS transform: `getBoundingClientRect`
  includes ancestor transforms and a scale corrupts the measurement.
- Dragging the sleeve needs pointer events, which an **OBS browser source does
  not receive** unless you right-click the source → Interact. The auto-spin is
  the baseline.

Every path degrades to CSS/`<img>` without WebGL or on any 3D error, and all of
them honour `prefers-reduced-motion`.

## Local development

```bash
pnpm install
pnpm dev
```

The dev server runs on **https://127.0.0.1:5173** (HTTPS on the loopback IP).
This is required for OAuth: Spotify rejects the `localhost` hostname and Twitch
requires HTTPS — only `https://127.0.0.1` satisfies both. Accept the self-signed
certificate on first load.

```bash
pnpm build        # production build (apps/app → dist/, with SPA 404 fallback)
pnpm test         # run the game-engine test suite
pnpm type-check   # TypeScript check
pnpm lint         # lint
```

## OAuth setup (optional)

Reading chat needs **nothing**, and neither does searching or playing music —
that runs on iTunes out of the box. Only importing a Spotify playlist (and the
optional Twitch login that auto-fills your channel name) needs a one-time setup,
done with **your own** OAuth apps — there are no shared secrets in this repo.

The exact **Redirect URI** to register is shown (with a copy button) in the app
under **Connexions → Réglages**; it adapts automatically to dev
(`https://127.0.0.1:5173/…`) and prod (`…github.io/…`). See the in-app **Guide**
for the step-by-step. Spotify dev mode whitelists up to 25 accounts per app, so
each player uses their own Spotify app.

## Deployment (GitHub Pages)

Pushing to `master` triggers `.github/workflows/deploy.yml` (build + deploy via
GitHub Actions). One-time setup: repo **Settings → Pages → Source = GitHub
Actions**.

The Vite `base` is set to the repository name (`/twitchmultigame/` in
`apps/app/vite.config.ts`) so assets and routes resolve under the project-site
path. **If you fork/rename the repo, update `base` to match.**

## Security notes

Zero-backend keeps the attack surface small (no server, no DB, no stored PII;
React escapes all chat/user text — no XSS sinks). The main residual considerations:

- OAuth tokens live in `localStorage`. On GitHub Pages, all of a user's project
  sites share the `*.github.io` origin (and thus `localStorage`) — a custom
  domain isolates them.
- OAuth uses PKCE (Spotify) / implicit with empty scope (Twitch login) — no
  client secret is ever exposed.
