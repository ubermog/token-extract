export type ColorRole = "text" | "background" | "border";

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export interface WeightedValue {
  value: string;
  weight: number;
}

export interface WeightedNumber {
  value: number;
  weight: number;
}

export interface WeightedColor {
  value: string;
  role: ColorRole;
  weight: number;
}

/** Raw data of a page — exactly as the browser reported it. */
export interface RawExtraction {
  url: string;
  title: string;
  scannedAt: string;
  viewport: { width: number; height: number };
  colorScheme: "light" | "dark";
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

export interface ColorCluster {
  rgba: Rgba;
  oklch: Oklch;
  css: string;
  weight: number;
  roles: Record<ColorRole, number>;
}

export interface DesignTokens {
  source: {
    url: string;
    title: string;
    scannedAt: string;
    viewport: { width: number; height: number };
    colorScheme: "light" | "dark";
    elements: number;
  };
  color: {
    surface: string | null;
    text: string | null;
    border: string | null;
    accent: string | null;
    palette: string[];
  };
  typography: {
    families: string[];
    sizes: number[];
    weights: number[];
    lineHeights: number[];
  };
  space: number[];
  radius: number[];
  /** The page uses pill radii (`rounded-full`, `calc(infinity * 1px)`). */
  radiusFull: boolean;
  shadow: string[];
}
