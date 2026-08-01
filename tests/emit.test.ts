import { describe, expect, it } from "vitest";
import { buildTokens, renderCss } from "../src/emit.js";
import type { RawExtraction } from "../src/types.js";

const raw: RawExtraction = {
  url: "https://example.com/",
  title: "Example",
  scannedAt: "2026-08-01T10:00:00.000Z",
  viewport: { width: 1440, height: 900 },
  colorScheme: "light",
  elements: 120,
  colors: [
    { value: "rgb(255, 255, 255)", weight: 1_000_000, role: "background" },
    { value: "rgb(17, 17, 17)", weight: 4000, role: "text" },
    { value: "rgb(229, 229, 229)", weight: 800, role: "border" },
    { value: "rgb(37, 99, 235)", weight: 600, role: "background" }
  ],
  fontFamilies: [
    { value: "Inter", weight: 5000 },
    { value: "Georgia", weight: 200 }
  ],
  fontSizes: [
    { value: 16, weight: 5000 },
    { value: 48, weight: 300 }
  ],
  fontWeights: [
    { value: 400, weight: 5000 },
    { value: 700, weight: 400 }
  ],
  lineHeights: [{ value: 1.5, weight: 5000 }],
  spacing: [
    { value: 8, weight: 500 },
    { value: 16, weight: 400 },
    { value: 32, weight: 100 }
  ],
  radii: [{ value: 8, weight: 300 }],
  shadows: [{ value: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px", weight: 200 }]
};

describe("buildTokens", () => {
  it("detects surface, text, border and accent", () => {
    const tokens = buildTokens(raw);

    expect(tokens.color.surface).toBe("oklch(100% 0 0)");
    expect(tokens.color.text).toMatch(/^oklch\(/);
    expect(tokens.color.border).toMatch(/^oklch\(/);
    // The blue is the only chromatic color → accent, even though it covers the least area
    expect(tokens.color.accent).toMatch(/^oklch\(5[0-9](\.\d)?% 0\.2/);
  });

  it("leaves the accent empty when the page uses only greys", () => {
    const tokens = buildTokens({
      ...raw,
      colors: raw.colors.filter((color) => color.value !== "rgb(37, 99, 235)")
    });

    expect(tokens.color.accent).toBeNull();
  });

  it("takes typography, spacing and radii as scales", () => {
    const tokens = buildTokens(raw);

    expect(tokens.typography.families[0]).toBe("Inter");
    expect(tokens.typography.sizes).toEqual([16, 48]);
    expect(tokens.space).toEqual([8, 16, 32]);
    expect(tokens.radius).toEqual([8]);
    expect(tokens.shadow).toEqual(["rgba(0, 0, 0, 0.1) 0px 1px 2px 0px"]);
  });

  it("does not turn an almost transparent tint into a surface or text color", () => {
    // Real case tailwindcss.com: large overlays with alpha 0.05 accumulate
    // more area than the actual page background.
    const tokens = buildTokens({
      ...raw,
      colors: [
        { value: "rgba(13, 20, 40, 0.05)", weight: 50_000_000, role: "background" },
        { value: "rgba(0, 0, 0, 0.2)", weight: 900_000, role: "text" },
        { value: "rgb(255, 255, 255)", weight: 1_000_000, role: "background" },
        { value: "rgb(17, 17, 17)", weight: 4000, role: "text" }
      ]
    });

    expect(tokens.color.surface).toBe("oklch(100% 0 0)");
    expect(tokens.color.text).toBe("oklch(17.8% 0 0)");
  });

  it("separates pill radii from the radius scale", () => {
    // Chrome reports Tailwind's `rounded-full` (calc(infinity * 1px)) as 33554400px.
    const tokens = buildTokens({
      ...raw,
      radii: [
        { value: 8, weight: 300 },
        { value: 33_554_400, weight: 50 },
        { value: 9999, weight: 10 }
      ]
    });

    expect(tokens.radius).toEqual([8]);
    expect(tokens.radiusFull).toBe(true);
    expect(renderCss(tokens)).toContain("--radius-full: 9999px;");
  });

  it("reports no pill radius when none occurs", () => {
    const tokens = buildTokens(raw);
    expect(tokens.radiusFull).toBe(false);
    expect(renderCss(tokens)).not.toContain("--radius-full");
  });

  it("handles a completely empty extraction", () => {
    const tokens = buildTokens({
      ...raw,
      colors: [],
      fontFamilies: [],
      fontSizes: [],
      fontWeights: [],
      lineHeights: [],
      spacing: [],
      radii: [],
      shadows: []
    });

    expect(tokens.color.surface).toBeNull();
    expect(tokens.color.palette).toEqual([]);
    expect(tokens.space).toEqual([]);
  });
});

describe("renderCss", () => {
  it("writes valid custom properties with a provenance comment", () => {
    const css = renderCss(buildTokens(raw));

    expect(css).toContain("https://example.com/");
    expect(css).toContain(":root {");
    expect(css).toContain("--color-surface: oklch(100% 0 0);");
    expect(css).toContain("--space-1: 8px;");
    expect(css).toContain("--radius-1: 8px;");
    expect(css).toContain("--text-1: 16px;");
    expect(css).toMatch(/--font-1: Inter[,;]/);
    expect(css.trim().endsWith("}")).toBe(true);
  });

  it("omits sections for which nothing was found", () => {
    const css = renderCss(
      buildTokens({ ...raw, radii: [], shadows: [] })
    );

    expect(css).not.toContain("--radius-");
    expect(css).not.toContain("--shadow-");
  });

  it("is deterministic", () => {
    const tokens = buildTokens(raw);
    expect(renderCss(tokens)).toBe(renderCss(tokens));
  });
});
