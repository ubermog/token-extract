import type { Oklch, Rgba } from "./types.js";

const HEX = /^#([0-9a-f]{3,8})$/i;
const FUNCTIONAL = /^([a-z-]+)\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/i;

function clampChannel(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)));
}

function parseChannel(raw: string): number | null {
  const text = raw.trim();
  if (text === "") return null;
  const numeric = Number.parseFloat(text);
  if (!Number.isFinite(numeric)) return null;
  return clampChannel(text.endsWith("%") ? (numeric / 100) * 255 : numeric);
}

function parseAlpha(raw: string | undefined): number {
  if (raw === undefined) return 1;
  const text = raw.trim();
  const numeric = Number.parseFloat(text);
  if (!Number.isFinite(numeric)) return 1;
  const alpha = text.endsWith("%") ? numeric / 100 : numeric;
  return Number(Math.min(1, Math.max(0, alpha)).toFixed(3));
}

/**
 * Parses the color notations that `getComputedStyle` actually returns.
 * Anything that cannot be resolved reliably (`currentcolor`, gradients, keywords)
 * deliberately yields `null` — no guessing.
 */
export function parseCssColor(input: string): Rgba | null {
  const text = input.trim().toLowerCase();
  if (text === "") return null;
  if (text === "transparent") return { r: 0, g: 0, b: 0, a: 0 };

  const hex = HEX.exec(text);
  if (hex) {
    const digits = hex[1] ?? "";
    const expand = (part: string): number => Number.parseInt(part.length === 1 ? part + part : part, 16);

    if (digits.length === 3 || digits.length === 4) {
      const [r, g, b, a] = [...digits];
      if (r === undefined || g === undefined || b === undefined) return null;
      return {
        r: expand(r),
        g: expand(g),
        b: expand(b),
        a: a === undefined ? 1 : Number((expand(a) / 255).toFixed(3))
      };
    }

    if (digits.length === 6 || digits.length === 8) {
      const r = expand(digits.slice(0, 2));
      const g = expand(digits.slice(2, 4));
      const b = expand(digits.slice(4, 6));
      const alpha = digits.length === 8 ? Number((expand(digits.slice(6, 8)) / 255).toFixed(3)) : 1;
      return { r, g, b, a: alpha };
    }

    return null;
  }

  const functional = FUNCTIONAL.exec(text);
  if (!functional) return null;

  const name = (functional[1] ?? "").toLowerCase();
  const [mainPart, alphaPart] = (functional[2] ?? "").split("/");
  const parts = (mainPart ?? "").trim().split(/[\s,]+/).filter(Boolean);
  let alphaSource = alphaPart;

  if (alphaSource === undefined && parts.length === 4 && name !== "color") {
    alphaSource = parts.pop();
  }

  const alpha = parseAlpha(alphaSource);

  if (name === "rgb" || name === "rgba") {
    if (parts.length !== 3) return null;
    const [r, g, b] = parts.map(parseChannel);
    if (r == null || g == null || b == null) return null;
    return { r, g, b, a: alpha };
  }

  if (name === "hsl" || name === "hsla") {
    if (parts.length !== 3) return null;
    return { ...hslToRgb(parseAngle(parts[0]), parseRatio(parts[1]), parseRatio(parts[2])), a: alpha };
  }

  if (name === "oklch") {
    if (parts.length !== 3) return null;
    return {
      ...oklchToRgb({
        l: parseRatio(parts[0]),
        c: parseNumber(parts[1], 0.4),
        h: parseAngle(parts[2])
      }),
      a: alpha
    };
  }

  if (name === "oklab") {
    if (parts.length !== 3) return null;
    return {
      ...oklabToRgb(parseRatio(parts[0]), parseNumber(parts[1], 0.4), parseNumber(parts[2], 0.4)),
      a: alpha
    };
  }

  if (name === "lab") {
    if (parts.length !== 3) return null;
    return {
      ...labToRgb(parseNumber(parts[0], 100), parseNumber(parts[1], 125), parseNumber(parts[2], 125)),
      a: alpha
    };
  }

  if (name === "lch") {
    if (parts.length !== 3) return null;
    const chroma = parseNumber(parts[1], 150);
    const radians = (parseAngle(parts[2]) * Math.PI) / 180;
    return {
      ...labToRgb(parseNumber(parts[0], 100), chroma * Math.cos(radians), chroma * Math.sin(radians)),
      a: alpha
    };
  }

  // color(srgb …) converts losslessly; display-p3 & co. are deliberately not guessed.
  if (name === "color") {
    const [space, ...channels] = parts;
    if (space !== "srgb" || channels.length < 3) return null;
    const [r, g, b] = channels.map((channel) => clampChannel(parseRatio(channel) * 255));
    if (r == null || g == null || b == null) return null;
    return { r, g, b, a: alpha };
  }

  return null;
}

/** `50%` → 0.5, `0.5` → 0.5, `none` → 0. */
function parseRatio(raw: string | undefined): number {
  if (raw === undefined || raw === "none") return 0;
  const numeric = Number.parseFloat(raw);
  if (!Number.isFinite(numeric)) return 0;
  return raw.endsWith("%") ? numeric / 100 : numeric;
}

/** In OKLab/OKLCH, percentages refer to a reference value (chroma: 0.4). */
function parseNumber(raw: string | undefined, percentReference: number): number {
  if (raw === undefined || raw === "none") return 0;
  const numeric = Number.parseFloat(raw);
  if (!Number.isFinite(numeric)) return 0;
  return raw.endsWith("%") ? (numeric / 100) * percentReference : numeric;
}

function parseAngle(raw: string | undefined): number {
  if (raw === undefined || raw === "none") return 0;
  const numeric = Number.parseFloat(raw);
  if (!Number.isFinite(numeric)) return 0;
  if (raw.endsWith("turn")) return numeric * 360;
  if (raw.endsWith("rad")) return (numeric * 180) / Math.PI;
  if (raw.endsWith("grad")) return numeric * 0.9;
  return numeric;
}

function hslToRgb(hue: number, saturation: number, lightness: number): { r: number; g: number; b: number } {
  const h = ((hue % 360) + 360) % 360;
  const s = Math.min(1, Math.max(0, saturation));
  const l = Math.min(1, Math.max(0, lightness));
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const secondary = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const match = l - chroma / 2;

  const sector = Math.floor(h / 60) % 6;
  const table: [number, number, number][] = [
    [chroma, secondary, 0],
    [secondary, chroma, 0],
    [0, chroma, secondary],
    [0, secondary, chroma],
    [secondary, 0, chroma],
    [chroma, 0, secondary]
  ];
  const [r, g, b] = table[sector] ?? [0, 0, 0];

  return { r: clampChannel((r + match) * 255), g: clampChannel((g + match) * 255), b: clampChannel((b + match) * 255) };
}

function fromLinear(channel: number): number {
  const value = Math.min(1, Math.max(0, channel));
  return value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
}

/** OKLab → sRGB (inverse of `rgbToOklch`). */
function oklabToRgb(l: number, labA: number, labB: number): { r: number; g: number; b: number } {
  const lms1 = (l + 0.3963377774 * labA + 0.2158037573 * labB) ** 3;
  const lms2 = (l - 0.1055613458 * labA - 0.0638541728 * labB) ** 3;
  const lms3 = (l - 0.0894841775 * labA - 1.291485548 * labB) ** 3;

  return {
    r: clampChannel(fromLinear(4.0767416621 * lms1 - 3.3077115913 * lms2 + 0.2309699292 * lms3) * 255),
    g: clampChannel(fromLinear(-1.2684380046 * lms1 + 2.6097574011 * lms2 - 0.3413193965 * lms3) * 255),
    b: clampChannel(fromLinear(-0.0041960863 * lms1 - 0.7034186147 * lms2 + 1.707614701 * lms3) * 255)
  };
}

/**
 * CIE Lab → sRGB. CSS `lab()` is relative to the D50 white point; the matrix
 * below already includes the Bradford adaptation D50→D65 (CSS Color 4).
 */
function labToRgb(lightness: number, labA: number, labB: number): { r: number; g: number; b: number } {
  const epsilon = 216 / 24389;
  const kappa = 24389 / 27;
  const white = { x: 0.9642956764295677, y: 1, z: 0.8251046025104602 };

  const fy = (lightness + 16) / 116;
  const fx = fy + labA / 500;
  const fz = fy - labB / 200;

  const xr = fx ** 3 > epsilon ? fx ** 3 : (116 * fx - 16) / kappa;
  const yr = lightness > kappa * epsilon ? fy ** 3 : lightness / kappa;
  const zr = fz ** 3 > epsilon ? fz ** 3 : (116 * fz - 16) / kappa;

  const x = xr * white.x;
  const y = yr * white.y;
  const z = zr * white.z;

  return {
    r: clampChannel(fromLinear(3.1341359569958707 * x - 1.6173863321612538 * y - 0.4906619460083532 * z) * 255),
    g: clampChannel(fromLinear(-0.978795502912616 * x + 1.916254567259524 * y + 0.03344273116131949 * z) * 255),
    b: clampChannel(fromLinear(0.07195537988411677 * x - 0.2289768264158322 * y + 1.405386058324125 * z) * 255)
  };
}

function oklchToRgb(oklch: Oklch): { r: number; g: number; b: number } {
  const radians = (oklch.h * Math.PI) / 180;
  return oklabToRgb(oklch.l, oklch.c * Math.cos(radians), oklch.c * Math.sin(radians));
}

function toLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** sRGB → OKLCH (Björn Ottosson). L stays 0..1, H in degrees. */
export function rgbToOklch(rgba: Rgba): Oklch {
  const r = toLinear(rgba.r);
  const g = toLinear(rgba.g);
  const b = toLinear(rgba.b);

  const lms1 = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const lms2 = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const lms3 = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const l = 0.2104542553 * lms1 + 0.793617785 * lms2 - 0.0040720468 * lms3;
  const labA = 1.9779984951 * lms1 - 2.428592205 * lms2 + 0.4505937099 * lms3;
  const labB = 0.0259040371 * lms1 + 0.7827717662 * lms2 - 0.808675766 * lms3;

  const c = Math.sqrt(labA * labA + labB * labB);
  const hue = (Math.atan2(labB, labA) * 180) / Math.PI;

  return { l, c, h: (hue + 360) % 360 };
}

function short(value: number, digits: number): string {
  return String(Number(value.toFixed(digits)));
}

/** CSS-ready OKLCH notation. Alpha only if it is not 1. */
export function formatOklch(oklch: Oklch, alpha = 1): string {
  const chroma = Number(oklch.c.toFixed(3));
  const hue = chroma === 0 ? 0 : oklch.h;
  const base = `oklch(${short(oklch.l * 100, 1)}% ${short(chroma, 3)} ${short(hue, 1)}`;
  return alpha >= 1 ? `${base})` : `${base} / ${short(alpha, 3)})`;
}

/** Greys and near-greys — unsuitable as an accent color. */
export function isNeutral(oklch: Oklch): boolean {
  return oklch.c < 0.02;
}

/** Distance in OKLab space: small = the same color to the eye. */
export function deltaOklch(first: Oklch, second: Oklch): number {
  const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
  const a1 = first.c * Math.cos(toRadians(first.h));
  const b1 = first.c * Math.sin(toRadians(first.h));
  const a2 = second.c * Math.cos(toRadians(second.h));
  const b2 = second.c * Math.sin(toRadians(second.h));

  return Math.hypot(first.l - second.l, a1 - a2, b1 - b2);
}
