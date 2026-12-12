# Easy Rule / «Простое правило»

An interactive online exhibition on the beauty of mathematics. **All 23 works are open across 5 themed halls**, bilingual in Russian and English. Each exhibit is a live real-time mathematical computation: fractals, strange attractors, reaction–diffusion, differential growth, Lenia, Physarum, Chladni plates, Penrose tilings, Poincaré hyperbolic geometry, ceramic minimal-surface approximations, Boy’s surface, E₈ root symmetry, 4D cross-sections, Navier–Stokes marbling, and Snell ray-splatted water caustics.

The site runs locally with Vite and builds to a static `dist/` ready for Vercel, Netlify, or GitHub Pages.

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # dist/
npm run preview      # verify production build
```

## Checks

```bash
npm test             # 134 math & model tests across 25 Vitest suites
npm run typecheck    # strict tsc --noEmit
npm run lint         # ESLint (0 errors, 0 warnings)
npm run shots        # screenshots via Playwright + system Chrome
                     # PW_CHANNEL=chrome npm run shots -- --only=fluid,caustics --vp=desktop,phone
```

Hall thumbnails: `node scripts/thumbs.mjs` (requires `npm run dev` running).

## Deploy

Build output is a static `dist/`. SPA routing is configured:

| Platform | Configuration |
|----------|---------------|
| **Vercel** | `vercel.json` rewrites all paths to `index.html` |
| **Netlify** | `public/_redirects` → `/* /index.html 200` |
| **GitHub Pages** | publish `dist/`; set `base` in `vite.config.ts` for a subpath |

## Layout

```
src/
  app/           # lobby, halls, room shell, composition zone, router
  exhibits/      # 23 self-contained exhibit folders + registry.ts
  gl/            # WebGL2 utilities, df64 double-float, matrices, plane view
  hooks/         # frame loop, URL state codecs, pan/zoom, reduced motion
  i18n/          # RU/EN localization and locale number formatting
  theme/         # 5 hall material palettes (Print, Charcoal, Indigo, Concrete, Depth)
  ui/            # LiveNumber, controls, language switcher
  styles/        # global, lobby, room
scripts/         # screenshots.mjs, thumbs.mjs
docs/            # CONCEPT, EXHIBITS, PROGRESS
public/thumbs/   # 23 generated work previews + og.jpg
```

## Docs

- [docs/CONCEPT.md](docs/CONCEPT.md) — curatorial architecture and five-hall design
- [docs/EXHIBITS.md](docs/EXHIBITS.md) — all 23 open exhibits and their mathematics
- [docs/PROGRESS.md](docs/PROGRESS.md) — verification status, tests, and known nuances
