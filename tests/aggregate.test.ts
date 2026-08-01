import { describe, expect, it } from "vitest";
import { clusterColors, mergeWeightedValues, rankByWeight } from "../src/aggregate.js";
import type { WeightedColor } from "../src/types.js";

const sample = (value: string, weight: number, role: WeightedColor["role"] = "background"): WeightedColor => ({
  value,
  weight,
  role
});

describe("clusterColors", () => {
  it("merges perceptually identical colors and sums their weights", () => {
    const clusters = clusterColors([
      sample("rgb(20, 20, 20)", 100),
      sample("rgb(21, 21, 21)", 50),
      sample("rgb(255, 255, 255)", 10)
    ]);

    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.weight).toBe(150);
    // The heaviest sample sets the color, not the one seen last
    expect(clusters[0]?.rgba).toEqual({ r: 20, g: 20, b: 20, a: 1 });
  });

  it("keeps clearly different colors apart", () => {
    const clusters = clusterColors([sample("rgb(255, 0, 0)", 10), sample("rgb(0, 0, 255)", 10)]);
    expect(clusters).toHaveLength(2);
  });

  it("ignores fully transparent and unparseable values", () => {
    const clusters = clusterColors([
      sample("rgba(0, 0, 0, 0)", 999),
      sample("transparent", 999),
      sample("currentcolor", 999),
      sample("rgb(10, 10, 10)", 1)
    ]);

    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.weight).toBe(1);
  });

  it("remembers the weights per role", () => {
    const clusters = clusterColors([
      sample("rgb(0, 0, 0)", 30, "text"),
      sample("rgb(0, 0, 0)", 7, "border"),
      sample("rgb(0, 0, 0)", 3, "background")
    ]);

    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.roles).toEqual({ text: 30, border: 7, background: 3 });
  });

  it("does not mix colors with clearly different alpha", () => {
    const clusters = clusterColors([sample("rgb(0, 0, 0)", 10), sample("rgba(0, 0, 0, 0.4)", 10)]);
    expect(clusters).toHaveLength(2);
  });

  it("weights by alpha — a 5% tint does not count like a full surface", () => {
    const clusters = clusterColors([
      sample("rgba(0, 0, 0, 0.5)", 100),
      sample("rgb(255, 255, 255)", 60)
    ]);

    expect(clusters[0]?.rgba.a).toBe(1);
    expect(clusters[0]?.weight).toBe(60);
    expect(clusters[1]?.weight).toBe(50);
  });

  it("returns an empty list for empty input", () => {
    expect(clusterColors([])).toEqual([]);
  });
});

describe("rankByWeight", () => {
  it("sorts descending and keeps equal weights in input order", () => {
    const ranked = rankByWeight([
      { value: "a", weight: 1 },
      { value: "b", weight: 9 },
      { value: "c", weight: 1 }
    ]);
    expect(ranked.map((entry) => entry.value)).toEqual(["b", "a", "c"]);
  });
});

describe("mergeWeightedValues", () => {
  it("sums identical values and sorts by weight", () => {
    const merged = mergeWeightedValues([
      { value: "Inter", weight: 5 },
      { value: "Georgia", weight: 20 },
      { value: "Inter", weight: 30 }
    ]);

    expect(merged).toEqual([
      { value: "Inter", weight: 35 },
      { value: "Georgia", weight: 20 }
    ]);
  });
});
