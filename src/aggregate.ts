import { deltaOklch, formatOklch, parseCssColor, rgbToOklch } from "./color.js";
import type { ColorCluster, ColorRole, WeightedColor, WeightedValue } from "./types.js";

const DEFAULT_COLOR_THRESHOLD = 0.02;
const ALPHA_THRESHOLD = 0.05;

/** Descending by weight; items of equal weight keep their order. */
export function rankByWeight<T extends { weight: number }>(items: readonly T[]): T[] {
  return [...items].sort((first, second) => second.weight - first.weight);
}

/** Merge identical values, then sort by weight. */
export function mergeWeightedValues(values: readonly WeightedValue[]): WeightedValue[] {
  const totals = new Map<string, number>();

  for (const entry of values) {
    if (entry.value === "") continue;
    totals.set(entry.value, (totals.get(entry.value) ?? 0) + entry.weight);
  }

  return rankByWeight([...totals].map(([value, weight]) => ({ value, weight })));
}

/**
 * Groups perceptually identical colors into clusters. The heaviest sample
 * sets the color value; per-role weights are preserved, which later decides
 * what counts as surface, text or border.
 */
export function clusterColors(
  samples: readonly WeightedColor[],
  threshold: number = DEFAULT_COLOR_THRESHOLD
): ColorCluster[] {
  const parsed = samples
    .map((sample) => ({ sample, rgba: parseCssColor(sample.value) }))
    .filter((entry) => entry.rgba !== null && entry.rgba.a > 0 && entry.sample.weight > 0)
    .map((entry) => ({ sample: entry.sample, rgba: entry.rgba as NonNullable<typeof entry.rgba> }));

  const ordered = [...parsed].sort(
    (first, second) => second.sample.weight * second.rgba.a - first.sample.weight * first.rgba.a
  );
  const clusters: ColorCluster[] = [];

  for (const { sample, rgba } of ordered) {
    // Semi-transparent colors contribute only proportionally: a 5% tint over
    // half the page is not a surface color, even if it covers many pixels.
    const weight = sample.weight * rgba.a;
    const oklch = rgbToOklch(rgba);
    const match = clusters.find(
      (cluster) =>
        Math.abs(cluster.rgba.a - rgba.a) < ALPHA_THRESHOLD && deltaOklch(cluster.oklch, oklch) < threshold
    );

    if (match) {
      match.weight += weight;
      match.roles[sample.role] += weight;
      continue;
    }

    const roles: Record<ColorRole, number> = { text: 0, background: 0, border: 0 };
    roles[sample.role] = weight;

    clusters.push({
      rgba,
      oklch,
      css: formatOklch(oklch, rgba.a),
      weight,
      roles
    });
  }

  return rankByWeight(clusters);
}
