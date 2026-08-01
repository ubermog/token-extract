import { describe, expect, it } from "vitest";
import { extractFromUrl } from "../src/collect.js";
import { buildTokens } from "../src/emit.js";

/**
 * Drives the real browser against the local fixture — the only stage that
 * proves that the Playwright glue, `page.evaluate` and the weighting work
 * together. Opt-in, because it requires an installed Chromium/Edge:
 *
 *   TOKEN_EXTRACT_E2E=1 npm test
 */
const enabled = process.env.TOKEN_EXTRACT_E2E === "1";
const fixture = new URL("./fixtures/sample.html", import.meta.url).href;

describe.skipIf(!enabled)("extraction in a real browser", () => {
  it(
    "reads the fixture values exactly",
    async () => {
      const raw = await extractFromUrl(fixture);
      const tokens = buildTokens(raw);

      expect(raw.elements).toBeGreaterThan(5);
      expect(tokens.color.surface).toBe("oklch(100% 0 0)");
      expect(tokens.color.text).toBe("oklch(17.8% 0 0)");
      expect(tokens.color.border).toBe("oklch(92.2% 0 0)");
      expect(tokens.color.accent).toBe("oklch(54.6% 0.215 262.9)");
      expect(tokens.typography.families).toContain("Inter");
      expect(tokens.typography.sizes).toEqual([16, 48]);
      expect(tokens.typography.weights).toEqual([400, 700]);
      expect(tokens.typography.lineHeights).toEqual([1.5]);
      expect(tokens.space).toEqual([8, 16, 32]);
      expect(tokens.radius).toEqual([8]);
      expect(tokens.shadow[0]).toContain("0px 1px 2px");
    },
    60_000
  );
});
