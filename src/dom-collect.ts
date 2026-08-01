import type { WeightedColor, WeightedNumber, WeightedValue } from "./types.js";

export interface BrowserPayload {
  title: string;
  elements: number;
  colors: WeightedColor[];
  fontFamilies: WeightedValue[];
  fontSizes: WeightedNumber[];
  fontWeights: WeightedNumber[];
  lineHeights: WeightedNumber[];
  spacing: WeightedNumber[];
  radii: WeightedNumber[];
  shadows: WeightedValue[];
}

/**
 * Runs in the browser context (`page.evaluate`) and must therefore be
 * **fully self-contained** — no imports, no closures over module variables.
 *
 * Weighting: surface colors by pixel area, text colors by amount of text,
 * border colors by edge length, measurements by frequency. This way the page
 * background beats a colorful button without raw counting deciding alone.
 */
export function collectFromDocument(): BrowserPayload {
  const MAX_ELEMENTS = 6000;

  const colors: WeightedColor[] = [];
  const fontFamilies: WeightedValue[] = [];
  const fontSizes: WeightedNumber[] = [];
  const fontWeights: WeightedNumber[] = [];
  const lineHeights: WeightedNumber[] = [];
  const spacing: WeightedNumber[] = [];
  const radii: WeightedNumber[] = [];
  const shadows: WeightedValue[] = [];

  const pushLength = (target: WeightedNumber[], raw: string): void => {
    if (raw === "" || raw.includes("%")) return;
    const value = Number.parseFloat(raw);
    if (Number.isFinite(value) && value > 0) target.push({ value, weight: 1 });
  };

  const directTextLength = (element: Element): number => {
    let total = 0;
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === 3) total += (node.textContent ?? "").trim().length;
    }
    return total;
  };

  const candidates: Element[] = [document.documentElement];
  if (document.body) candidates.push(document.body);
  for (const element of Array.from(document.querySelectorAll("body *"))) {
    if (candidates.length >= MAX_ELEMENTS) break;
    candidates.push(element);
  }

  let counted = 0;

  for (const element of candidates) {
    const tag = element.tagName.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "noscript" || tag === "template") continue;

    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;

    const rect = element.getBoundingClientRect();
    const area = Math.max(0, rect.width) * Math.max(0, rect.height);
    const textLength = directTextLength(element);
    if (area === 0 && textLength === 0) continue;

    counted += 1;

    if (area > 0) {
      colors.push({ value: style.backgroundColor, role: "background", weight: Math.round(area) });
    }

    const fontSize = Number.parseFloat(style.fontSize);

    if (textLength > 0) {
      const textWeight = Math.round(textLength * (Number.isFinite(fontSize) ? fontSize : 16));
      colors.push({ value: style.color, role: "text", weight: textWeight });

      const family = (style.fontFamily.split(",")[0] ?? "").trim().replace(/^["']|["']$/g, "");
      if (family !== "") fontFamilies.push({ value: family, weight: textLength });

      if (Number.isFinite(fontSize)) fontSizes.push({ value: fontSize, weight: textLength });

      const weight = Number.parseFloat(style.fontWeight);
      if (Number.isFinite(weight)) fontWeights.push({ value: weight, weight: textLength });

      const lineHeight = Number.parseFloat(style.lineHeight);
      if (Number.isFinite(lineHeight) && Number.isFinite(fontSize) && fontSize > 0) {
        lineHeights.push({ value: lineHeight / fontSize, weight: textLength });
      }
    }

    const sides = [
      { width: style.borderTopWidth, color: style.borderTopColor, length: rect.width },
      { width: style.borderRightWidth, color: style.borderRightColor, length: rect.height },
      { width: style.borderBottomWidth, color: style.borderBottomColor, length: rect.width },
      { width: style.borderLeftWidth, color: style.borderLeftColor, length: rect.height }
    ];

    for (const side of sides) {
      if (Number.parseFloat(side.width) > 0 && side.length > 0) {
        colors.push({ value: side.color, role: "border", weight: Math.round(side.length) });
      }
    }

    for (const raw of [
      style.paddingTop,
      style.paddingRight,
      style.paddingBottom,
      style.paddingLeft,
      style.marginTop,
      style.marginRight,
      style.marginBottom,
      style.marginLeft,
      style.rowGap,
      style.columnGap
    ]) {
      pushLength(spacing, raw);
    }

    for (const raw of [
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomRightRadius,
      style.borderBottomLeftRadius
    ]) {
      pushLength(radii, raw);
    }

    if (style.boxShadow !== "none" && style.boxShadow !== "") {
      shadows.push({ value: style.boxShadow, weight: 1 });
    }
  }

  return {
    title: document.title,
    elements: counted,
    colors,
    fontFamilies,
    fontSizes,
    fontWeights,
    lineHeights,
    spacing,
    radii,
    shadows
  };
}
