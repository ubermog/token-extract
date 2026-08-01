import type { WeightedNumber } from "./types.js";

export interface ScaleOptions {
  /** Grid step to round to (px: 0.5, ratios: 0.05). */
  precision?: number;
  /** Distance within which two steps count as the same. */
  tolerance?: number;
  /** More steps than this is noise — the lightest ones are dropped. */
  maxSteps?: number;
}

function roundTo(value: number, precision: number): number {
  return Number((Math.round(value / precision) * precision).toFixed(4));
}

/**
 * Turns measured pixel values into a scale: round, merge nearby values,
 * keep the heaviest steps, output in ascending order.
 */
export function buildNumericScale(values: readonly WeightedNumber[], options: ScaleOptions = {}): number[] {
  const { precision = 0.5, tolerance = 1, maxSteps = 8 } = options;

  const totals = new Map<number, number>();
  for (const entry of values) {
    if (!Number.isFinite(entry.value) || entry.value <= 0 || entry.weight <= 0) continue;
    const rounded = roundTo(entry.value, precision);
    totals.set(rounded, (totals.get(rounded) ?? 0) + entry.weight);
  }

  const ascending = [...totals].sort((first, second) => first[0] - second[0]);
  const clusters: { representative: number; weight: number; last: number; best: number }[] = [];

  for (const [value, weight] of ascending) {
    const current = clusters.at(-1);

    if (current && value - current.last <= tolerance) {
      current.weight += weight;
      current.last = value;
      if (weight > current.best) {
        current.best = weight;
        current.representative = value;
      }
      continue;
    }

    clusters.push({ representative: value, weight, last: value, best: weight });
  }

  return clusters
    .sort((first, second) => second.weight - first.weight)
    .slice(0, maxSteps)
    .map((cluster) => cluster.representative)
    .sort((first, second) => first - second);
}
