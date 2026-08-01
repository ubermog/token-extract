# token-extract

A command-line tool that measures the **design primitives of a public website** and writes them out
as design tokens: colours in **OKLCH**, font families, type sizes, spacing, radii and shadows.

```bash
npm install
npm run extract -- https://tailwindcss.com --dark
```

Output goes to `out/<host>/`:

| File | Content |
|------|---------|
| `raw.json` | the raw measurement of every visible element |
| `tokens.json` | clustered, weighted tokens with guessed roles (surface, text, border, accent) |
| `tokens.css` | the same as CSS custom properties on `:root` |

> **This is a starting point, not a design system.** You get what was measured. The roles are
> guesses, the names are generic and contrast is not checked. Review before you adopt anything.

## Why I built it

I wanted to pull tokens from reference sites. An existing agent skill already did this, but it ran
through `npx` (auto-updating, so a review is worthless the next day) and depended on a scraper
package nobody had audited. This is the small, reviewable replacement: one runtime dependency
(Playwright), no network calls besides the page you point it at.

## Options

| Option | Effect |
|--------|--------|
| `--out <dir>` | output directory (default `out/<host>`) |
| `--dark` | load the page with `prefers-color-scheme: dark` |
| `--mobile` | 390×844 viewport instead of 1440×900 |
| `--browser <name>` | `chromium` \| `msedge` \| `chrome` |
| `--timeout <ms>` | load timeout (default 30000) |
| `--allow-file` | also accept `file://` URLs (local fixtures) |

**Browser:** uses Playwright's bundled Chromium if present, otherwise the installed Edge or Chrome.
Only if both are missing: `npx playwright install chromium` (~130 MB).

## How it weighs what it finds

Counting alone would crown the most deeply nested `<div>`. So:

- **Surface colours** are weighted by painted area, **text colours** by amount of text × font size,
  **border colours** by edge length, **sizes** by frequency.
- **Alpha counts.** A 5 % tint over half the page is not a surface colour. Only colours with
  alpha ≥ 0.5 can get a role.
- **The accent** is not the most frequent colour but the most noticeable one: chroma at full weight,
  frequency damped (`C × √weight`).
- Perceptually equal colours (same alpha) are merged by their Euclidean distance in **OKLab**
  (Δ < 0.02).
- Modern colour syntax returned by `getComputedStyle` (`oklch()`, `oklab()`, `lab()`, `lch()`,
  `color(srgb …)`) is parsed, not dropped. Browsers return it for modern stylesheets, and missing it
  was the first bug in real-world use.

## Deliberate limits

- **One page is not a system.** Run subpages separately and compare.
- **Percentage radii are skipped** (`50%` is a circle, not a step). `rounded-full` shows up as
  `--radius-full`, not as `33554400px`.
- **`display-p3` and other wide-gamut spaces are not guessed.** Only sRGB, hex, hsl, oklch, oklab,
  lab, lch.
- Gradients, images, pseudo-elements and canvas content are ignored.
- The target page is **untrusted input**: look at the result before you paste it into a project.

## Development

```bash
npm test            # 38 unit tests, no browser needed
npm run typecheck   # tsc --noEmit, strict
TOKEN_EXTRACT_E2E=1 npm test   # + real-browser test against tests/fixtures/sample.html
```

```
src/
  cli.ts          argument parsing, writes the three files
  collect.ts      launches the browser (bundled → Edge → Chrome fallback)
  dom-collect.ts  runs in the page: reads computed styles and geometry
  color.ts        CSS colour parsing and conversion to OKLab / OKLCH
  aggregate.ts    perceptual clustering and weighting
  scale.ts        turns measured values into a size scale
  emit.ts         builds tokens.json and tokens.css
```

## Licence

MIT
