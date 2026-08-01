import { chromium, type Browser } from "playwright";
import { collectFromDocument } from "./dom-collect.js";
import type { RawExtraction } from "./types.js";

export type BrowserChannel = "chromium" | "msedge" | "chrome";

export interface ExtractOptions {
  dark?: boolean;
  mobile?: boolean;
  timeout?: number;
  channel?: BrowserChannel;
}

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

/**
 * Uses the bundled Chromium if installed, otherwise the system's Edge/Chrome.
 * Saves the 130 MB download as long as a Chromium-based browser is present.
 */
async function launchBrowser(preferred?: BrowserChannel): Promise<Browser> {
  const attempts: BrowserChannel[] = preferred ? [preferred] : ["chromium", "msedge", "chrome"];
  const failures: string[] = [];

  for (const attempt of attempts) {
    try {
      return await chromium.launch(attempt === "chromium" ? {} : { channel: attempt });
    } catch (error) {
      failures.push(`${attempt}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    }
  }

  throw new Error(
    `Could not launch a Chromium browser.\n${failures.join("\n")}\n` +
      "Fix: run 'npx playwright install chromium' (~130 MB download) or install Edge/Chrome."
  );
}

/** Trigger lazy content so the lower part of the page has real styles too. */
async function scrollThrough(page: import("playwright").Page): Promise<void> {
  await page.evaluate(async () => {
    const step = window.innerHeight;
    const limit = Math.min(document.body.scrollHeight, step * 12);

    for (let position = 0; position < limit; position += step) {
      window.scrollTo(0, position);
      await new Promise((resolve) => setTimeout(resolve, 120));
    }

    window.scrollTo(0, 0);
  });
}

export async function extractFromUrl(url: string, options: ExtractOptions = {}): Promise<RawExtraction> {
  const { dark = false, mobile = false, timeout = 30_000, channel } = options;
  const viewport = mobile ? MOBILE : DESKTOP;
  const browser = await launchBrowser(channel);

  try {
    const context = await browser.newContext({
      viewport,
      colorScheme: dark ? "dark" : "light",
      deviceScaleFactor: 1
    });
    // tsx/esbuild attaches a __name helper to named functions (keepNames).
    // page.evaluate serializes only the function, not the helper, so __name is
    // missing in the browser and the call dies with a ReferenceError. The shim
    // is injected as a string so it does not pass through esbuild itself.
    await context.addInitScript({ content: "globalThis.__name = globalThis.__name || ((fn) => fn);" });

    const page = await context.newPage();

    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
    await scrollThrough(page);
    await page.waitForTimeout(400);

    const payload = await page.evaluate(collectFromDocument);

    return {
      url,
      title: payload.title,
      scannedAt: new Date().toISOString(),
      viewport,
      colorScheme: dark ? "dark" : "light",
      elements: payload.elements,
      colors: payload.colors,
      fontFamilies: payload.fontFamilies,
      fontSizes: payload.fontSizes,
      fontWeights: payload.fontWeights,
      lineHeights: payload.lineHeights,
      spacing: payload.spacing,
      radii: payload.radii,
      shadows: payload.shadows
    };
  } finally {
    await browser.close();
  }
}
