#!/usr/bin/env tsx
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { extractFromUrl, type BrowserChannel } from "./collect.js";
import { buildTokens, renderCss } from "./emit.js";

const USAGE = `
token-extract — pull design tokens from a public website

  npm run extract -- <url> [options]

Options
  --out <dir>        output directory (default: out/<host>)
  --dark             load the page with prefers-color-scheme: dark
  --mobile           mobile viewport (390×844) instead of desktop
  --browser <name>   chromium | msedge | chrome (default: first one that launches)
  --timeout <ms>     load timeout (default: 30000)
  --allow-file       also allow file:// URLs (local fixtures)
  --help

Output: raw.json (raw measurement), tokens.json, tokens.css
`.trim();

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function parseTargetUrl(input: string, allowFile: boolean): URL {
  let target: URL;
  try {
    target = new URL(input);
  } catch {
    return fail(`Not a valid URL: ${input}`);
  }

  const allowed = allowFile ? ["http:", "https:", "file:"] : ["http:", "https:"];
  if (!allowed.includes(target.protocol)) {
    return fail(`Protocol ${target.protocol} is not allowed (only ${allowed.join(", ")}).`);
  }

  return target;
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    options: {
      out: { type: "string" },
      dark: { type: "boolean", default: false },
      mobile: { type: "boolean", default: false },
      browser: { type: "string" },
      timeout: { type: "string" },
      "allow-file": { type: "boolean", default: false },
      help: { type: "boolean", default: false }
    }
  });

  if (values.help || positionals.length === 0) {
    process.stdout.write(`${USAGE}\n`);
    process.exit(values.help ? 0 : 1);
  }

  const target = parseTargetUrl(positionals[0] as string, values["allow-file"] === true);

  if (values.browser !== undefined && !["chromium", "msedge", "chrome"].includes(values.browser)) {
    fail(`Unknown browser: ${values.browser}`);
  }

  const timeout = values.timeout === undefined ? undefined : Number(values.timeout);
  if (timeout !== undefined && !Number.isFinite(timeout)) fail("--timeout expects a number.");

  const outDir = path.resolve(values.out ?? path.join("out", target.hostname || "local"));

  process.stdout.write(`Loading ${target.href} …\n`);

  const raw = await extractFromUrl(target.href, {
    dark: values.dark === true,
    mobile: values.mobile === true,
    channel: values.browser as BrowserChannel | undefined,
    timeout
  });

  const tokens = buildTokens(raw);

  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "raw.json"), `${JSON.stringify(raw, null, 2)}\n`, "utf8");
  await writeFile(path.join(outDir, "tokens.json"), `${JSON.stringify(tokens, null, 2)}\n`, "utf8");
  await writeFile(path.join(outDir, "tokens.css"), renderCss(tokens), "utf8");

  const summary = [
    "",
    `Elements analysed: ${raw.elements}`,
    `Surface:   ${tokens.color.surface ?? "—"}`,
    `Text:      ${tokens.color.text ?? "—"}`,
    `Border:    ${tokens.color.border ?? "—"}`,
    `Accent:    ${tokens.color.accent ?? "— (greys only)"}`,
    `Fonts:     ${tokens.typography.families.join(", ") || "—"}`,
    `Sizes:     ${tokens.typography.sizes.join(", ") || "—"}`,
    `Spacing:   ${tokens.space.join(", ") || "—"}`,
    `Radii:     ${tokens.radius.join(", ") || "—"}`,
    "",
    `Written to ${outDir}`,
    "This is a starting point: check the roles, recompute contrast, choose your own names.",
    ""
  ].join("\n");

  process.stdout.write(summary);
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
