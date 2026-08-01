import { describe, expect, it } from "vitest";
import { deltaOklch, formatOklch, isNeutral, parseCssColor, rgbToOklch } from "../src/color.js";

describe("parseCssColor", () => {
  it("parses the notations that getComputedStyle returns", () => {
    expect(parseCssColor("rgb(255, 0, 0)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor("rgba(0, 0, 0, 0.5)")).toEqual({ r: 0, g: 0, b: 0, a: 0.5 });
    expect(parseCssColor("rgb(255 0 0 / 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
  });

  it("parses hex in all lengths", () => {
    expect(parseCssColor("#f00")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor("#FF0000")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    const withAlpha = parseCssColor("#ff000080");
    expect(withAlpha?.a).toBeCloseTo(0.502, 2);
  });

  it("treats transparent as alpha 0", () => {
    expect(parseCssColor("transparent")?.a).toBe(0);
    expect(parseCssColor("rgba(0, 0, 0, 0)")?.a).toBe(0);
  });

  it("returns null for anything that cannot be resolved reliably", () => {
    expect(parseCssColor("currentcolor")).toBeNull();
    expect(parseCssColor("")).toBeNull();
    expect(parseCssColor("linear-gradient(red, blue)")).toBeNull();
  });

  // Chrome returns modern color spaces unchanged. Tailwind 4 writes oklch()
  // — without these cases almost every color on such pages would be dropped.
  it("parses oklch() as Chrome reports it for Tailwind 4 pages", () => {
    const red = parseCssColor("oklch(0.628 0.2577 29.23)");
    expect(red?.r).toBeCloseTo(255, -0.5);
    expect(red?.g).toBeCloseTo(0, -0.5);
    expect(red?.b).toBeCloseTo(0, -0.5);

    expect(parseCssColor("oklch(100% 0 0)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("oklch(0 0 0 / 0.4)")?.a).toBe(0.4);
    expect(parseCssColor("oklch(0.5 0.1 200deg)")).not.toBeNull();
    expect(parseCssColor("oklch(0.21 0.006 none)")).not.toBeNull();
  });

  it("parses oklab(), hsl() and color(srgb …)", () => {
    expect(parseCssColor("oklab(1 0 0)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("hsl(0, 100%, 50%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor("hsl(210 100% 50% / 0.5)")?.a).toBe(0.5);
    expect(parseCssColor("color(srgb 1 0 0)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCssColor("color(display-p3 1 0 0)")).toBeNull();
  });

  it("parses CIE lab() and lch() (D50) as Chrome passes them through", () => {
    expect(parseCssColor("lab(100 0 0)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseCssColor("lab(0 0 0)")).toEqual({ r: 0, g: 0, b: 0, a: 1 });

    const red = parseCssColor("lab(54.29 80.8 69.89)");
    expect(red?.r).toBeCloseTo(255, -0.7);
    expect(red?.g).toBeCloseTo(0, -0.7);

    // Real value from tailwindcss.com: muted dark blue, neither black nor white
    const slate = parseCssColor("lab(35.6337 -1.58697 -10.8425)");
    expect(slate).not.toBeNull();
    expect(slate?.r).toBeGreaterThan(30);
    expect(slate?.r).toBeLessThan(110);
    expect(slate?.b).toBeGreaterThan((slate?.r ?? 0) + 10);

    expect(parseCssColor("lch(54.29 106.8 40.85)")?.r).toBeCloseTo(255, -0.7);
  });

  it("survives the round trip rgb → oklch → rgb", () => {
    for (const input of ["rgb(37, 99, 235)", "rgb(17, 17, 17)", "rgb(229, 229, 229)"]) {
      const source = parseCssColor(input);
      if (!source) throw new Error(`not parseable: ${input}`);
      const roundTrip = parseCssColor(formatOklch(rgbToOklch(source), source.a));
      expect(roundTrip?.r).toBeCloseTo(source.r, -0.5);
      expect(roundTrip?.g).toBeCloseTo(source.g, -0.5);
      expect(roundTrip?.b).toBeCloseTo(source.b, -0.5);
    }
  });
});

describe("rgbToOklch", () => {
  it("computes the anchor colors correctly", () => {
    const white = rgbToOklch({ r: 255, g: 255, b: 255, a: 1 });
    expect(white.l).toBeCloseTo(1, 3);
    expect(white.c).toBeCloseTo(0, 3);

    const black = rgbToOklch({ r: 0, g: 0, b: 0, a: 1 });
    expect(black.l).toBeCloseTo(0, 3);

    // sRGB red is the standard reference value for OKLCH implementations
    const red = rgbToOklch({ r: 255, g: 0, b: 0, a: 1 });
    expect(red.l).toBeCloseTo(0.628, 2);
    expect(red.c).toBeCloseTo(0.2577, 3);
    expect(red.h).toBeCloseTo(29.23, 1);
  });

  it("keeps the hue angle within 0..360", () => {
    const blue = rgbToOklch({ r: 0, g: 0, b: 255, a: 1 });
    expect(blue.h).toBeGreaterThanOrEqual(0);
    expect(blue.h).toBeLessThan(360);
    expect(blue.h).toBeCloseTo(264.05, 1);
  });
});

describe("formatOklch", () => {
  it("writes CSS-ready OKLCH", () => {
    const red = rgbToOklch({ r: 255, g: 0, b: 0, a: 1 });
    expect(formatOklch(red, 1)).toBe("oklch(62.8% 0.258 29.2)");
  });

  it("appends alpha only when it is not 1", () => {
    const black = rgbToOklch({ r: 0, g: 0, b: 0, a: 1 });
    expect(formatOklch(black, 0.5)).toBe("oklch(0% 0 0 / 0.5)");
    expect(formatOklch(black, 1)).toBe("oklch(0% 0 0)");
  });
});

describe("isNeutral / deltaOklch", () => {
  it("recognizes greys as neutral", () => {
    expect(isNeutral(rgbToOklch({ r: 128, g: 128, b: 128, a: 1 }))).toBe(true);
    expect(isNeutral(rgbToOklch({ r: 255, g: 0, b: 0, a: 1 }))).toBe(false);
  });

  it("measures barely visible differences as small", () => {
    const a = rgbToOklch({ r: 20, g: 20, b: 20, a: 1 });
    const b = rgbToOklch({ r: 22, g: 22, b: 22, a: 1 });
    expect(deltaOklch(a, b)).toBeLessThan(0.02);

    const red = rgbToOklch({ r: 255, g: 0, b: 0, a: 1 });
    const blue = rgbToOklch({ r: 0, g: 0, b: 255, a: 1 });
    expect(deltaOklch(red, blue)).toBeGreaterThan(0.2);
  });
});
