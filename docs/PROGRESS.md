# Status

**Complete:** all **23 of 23 works** are open across all **5 halls** (`infinity`, `chaos`, `harmony`, `space`, `flows`), bilingual RU/EN, backed by 134 Vitest mathematical tests, clean TypeScript/ESLint, generated thumbnails, and Playwright visual verification on desktop and mobile viewports.

## Verification summary

| Check | Result |
|-------|--------|
| TypeScript (`npx tsc`) | 0 errors |
| ESLint (`npx eslint src`) | 0 errors, 0 warnings |
| Unit tests (`npx vitest run`) | 25 test files, 134 / 134 passing |
| Production build (`npm run build`) | clean static `dist/` |
| Thumbnails (`public/thumbs/*.jpg`) | 23 / 23 generated |
| Visual QA (Playwright + Chrome, desktop & phone) | 0 console/page errors across all halls & exhibits |

## Engineering notes & known limits

1. **Float render targets** — `gray-scott`, `physarum`, `fluid`, and `caustics` require WebGL2 `EXT_color_buffer_float`; unsupported browsers receive a clean localized message via `ArtworkError`.
2. **df64 Mandelbrot zoom** — practical floor ≈ `4·10⁻¹¹` before double-float mantissa limits appear.
3. **Gyroid approximation** — uses the classic trigonometric level set `sin x cos y + sin y cos z + sin z cos x = t` (explicitly labeled as an approximation, not the exact Weierstrass minimal surface).
4. **Chladni sand pacing** — uses a small Γ-acceleration factor toward nodal lines for crisp visual settling while keeping nodal zeroes exact.
5. **Retired exhibit** — `/work/hopf` redirects gracefully with a retired-work notice pointing to Hall IV (`space`), and `/hall/dimensions` resolves as an alias to `/hall/space`.
