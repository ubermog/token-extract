import { clusterColors, mergeWeightedValues } from "./aggregate.js";
import { isNeutral } from "./color.js";
import { buildNumericScale } from "./scale.js";
import type { ColorCluster, DesignTokens, RawExtraction } from "./types.js";

const MAX_PALETTE = 8;
const MAX_FAMILIES = 3;
const MAX_SHADOWS = 4;
/** Below this, a color is too faint to count as an accent. */
const MIN_ACCENT_CHROMA = 0.04;
/**
 * Anything above this is not a radius value but the intent of a "pill".
 * Chrome meldet `rounded-full` (`calc(infinity * 1px)`) als 33554400px.
 */
const PILL_RADIUS = 400;
/**
 * Roles (surface, text, border, accent) are only assigned to colors that are
 * actually visible. Otherwise large tints with alpha 0.05 would accumulate
 * more weight than the real page background.
 */
const MIN_ROLE_ALPHA = 0.5;

function heaviestByRole(clusters: readonly ColorCluster[], role: keyof ColorCluster["roles"]): ColorCluster | null {
  let winner: ColorCluster | null = null;

  for (const cluster of clusters) {
    if (cluster.roles[role] <= 0 || cluster.rgba.a < MIN_ROLE_ALPHA) continue;
    if (!winner || cluster.roles[role] > winner.roles[role]) winner = cluster;
  }

  return winner;
}

/**
 * The accent is not the most frequent color but the most striking one:
 * chroma counts fully, frequency only dampened.
 */
function pickAccent(clusters: readonly ColorCluster[], taken: ReadonlySet<string>): ColorCluster | null {
  let winner: ColorCluster | null = null;
  let bestScore = 0;

  for (const cluster of clusters) {
    if (taken.has(cluster.css) || cluster.rgba.a < MIN_ROLE_ALPHA) continue;
    if (isNeutral(cluster.oklch) || cluster.oklch.c < MIN_ACCENT_CHROMA) continue;

    const score = cluster.oklch.c * Math.sqrt(cluster.weight);
    if (score > bestScore) {
      bestScore = score;
      winner = cluster;
    }
  }

  return winner;
}

export function buildTokens(raw: RawExtraction): DesignTokens {
  const clusters = clusterColors(raw.colors);

  const surface = heaviestByRole(clusters, "background");
  const text = heaviestByRole(clusters, "text");
  const border = heaviestByRole(clusters, "border");
  const taken = new Set([surface?.css, text?.css, border?.css].filter((css): css is string => css !== undefined));
  const accent = pickAccent(clusters, taken);

  return {
    source: {
      url: raw.url,
      title: raw.title,
      scannedAt: raw.scannedAt,
      viewport: raw.viewport,
      colorScheme: raw.colorScheme,
      elements: raw.elements
    },
    color: {
      surface: surface?.css ?? null,
      text: text?.css ?? null,
      border: border && border.css !== surface?.css ? border.css : null,
      accent: accent?.css ?? null,
      palette: clusters.slice(0, MAX_PALETTE).map((cluster) => cluster.css)
    },
    typography: {
      families: mergeWeightedValues(raw.fontFamilies)
        .slice(0, MAX_FAMILIES)
        .map((entry) => entry.value),
      sizes: buildNumericScale(raw.fontSizes, { tolerance: 1, maxSteps: 8 }),
      weights: buildNumericScale(raw.fontWeights, { precision: 100, tolerance: 0, maxSteps: 4 }),
      lineHeights: buildNumericScale(raw.lineHeights, { precision: 0.05, tolerance: 0.05, maxSteps: 4 })
    },
    space: buildNumericScale(raw.spacing, { tolerance: 1, maxSteps: 8 }),
    radius: buildNumericScale(
      raw.radii.filter((entry) => entry.value <= PILL_RADIUS),
      { tolerance: 1, maxSteps: 5 }
    ),
    radiusFull: raw.radii.some((entry) => entry.value > PILL_RADIUS && entry.weight > 0),
    shadow: mergeWeightedValues(raw.shadows)
      .slice(0, MAX_SHADOWS)
      .map((entry) => entry.value)
  };
}

function quoteFamily(family: string): string {
  return /^[a-z][a-z0-9-]*$/i.test(family) ? family : `"${family.replace(/"/g, "")}"`;
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length === 0 ? [] : [`  /* ${title} */`, ...lines, ""];
}

/** Custom properties ready to copy — deliberately without inventing semantics. */
export function renderCss(tokens: DesignTokens): string {
  const { source, color, typography } = tokens;
  const date = source.scannedAt.slice(0, 10);

  const colorLines = [
    color.surface ? `  --color-surface: ${color.surface};` : null,
    color.text ? `  --color-text: ${color.text};` : null,
    color.border ? `  --color-border: ${color.border};` : null,
    color.accent ? `  --color-accent: ${color.accent};` : null,
    ...color.palette.map((value, index) => `  --color-palette-${index + 1}: ${value};`)
  ].filter((line): line is string => line !== null);

  const typeLines = [
    ...typography.families.map((family, index) => `  --font-${index + 1}: ${quoteFamily(family)};`),
    ...typography.sizes.map((size, index) => `  --text-${index + 1}: ${size}px;`),
    ...typography.weights.map((weight, index) => `  --weight-${index + 1}: ${weight};`),
    ...typography.lineHeights.map((ratio, index) => `  --leading-${index + 1}: ${ratio};`)
  ];

  const body = [
    ...section("Colors", colorLines),
    ...section("Typography", typeLines),
    ...section(
      "Spacing",
      tokens.space.map((value, index) => `  --space-${index + 1}: ${value}px;`)
    ),
    ...section("Radii", [
      ...tokens.radius.map((value, index) => `  --radius-${index + 1}: ${value}px;`),
      ...(tokens.radiusFull ? ["  --radius-full: 9999px;"] : [])
    ]),
    ...section(
      "Shadows",
      tokens.shadow.map((value, index) => `  --shadow-${index + 1}: ${value};`)
    )
  ];

  while (body.at(-1) === "") body.pop();

  return [
    `/* Design tokens extracted from ${source.url} (${source.title})`,
    `   on ${date} · viewport ${source.viewport.width}×${source.viewport.height} · scheme ${source.colorScheme} · ${source.elements} elements.`,
    "   A starting point, not a finished system: check roles, recompute contrast, choose your own names. */",
    "",
    ":root {",
    ...body,
    "}",
    ""
  ].join("\n");
}
