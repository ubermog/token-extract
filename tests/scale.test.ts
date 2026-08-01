import { describe, expect, it } from "vitest";
import { buildNumericScale } from "../src/scale.js";

describe("buildNumericScale", () => {
  it("merges nearby values and sorts ascending", () => {
    const scale = buildNumericScale(
      [
        { value: 8, weight: 10 },
        { value: 8, weight: 10 },
        { value: 24, weight: 4 },
        { value: 25, weight: 1 },
        { value: 16, weight: 8 }
      ],
      { tolerance: 1 }
    );

    expect(scale).toEqual([8, 16, 24]);
  });

  it("discards 0, negative values and non-numbers", () => {
    const scale = buildNumericScale([
      { value: 0, weight: 100 },
      { value: -4, weight: 100 },
      { value: Number.NaN, weight: 100 },
      { value: 12, weight: 1 }
    ]);

    expect(scale).toEqual([12]);
  });

  it("keeps the heaviest steps when there are more candidates than maxSteps", () => {
    const scale = buildNumericScale(
      [
        { value: 2, weight: 1 },
        { value: 8, weight: 50 },
        { value: 16, weight: 40 },
        { value: 64, weight: 30 }
      ],
      { maxSteps: 2, tolerance: 0.5 }
    );

    expect(scale).toEqual([8, 16]);
  });

  it("rounds to half pixels so 15.9998 does not count as its own step", () => {
    const scale = buildNumericScale(
      [
        { value: 15.9998, weight: 5 },
        { value: 16, weight: 5 }
      ],
      { tolerance: 0 }
    );

    expect(scale).toEqual([16]);
  });

  it("returns an empty scale for empty input", () => {
    expect(buildNumericScale([])).toEqual([]);
  });
});
