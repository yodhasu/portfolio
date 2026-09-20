#!/usr/bin/env node
/**
 * Generates the share card at `public/og.png`.
 *
 * Why a committed PNG rather than a runtime-generated image: the card changes
 * only when the design or the facts on it change, so committing it keeps builds
 * deterministic and makes drift detectable. `scripts/check-og.mjs` binds the
 * committed bytes to this generator and its inputs, so a stale card fails a
 * gate instead of shipping quietly.
 *
 * Why Playwright rather than a vector renderer: this site already carries
 * Playwright as a dev dependency for visual QA, so the card costs no new
 * dependency. The card is rendered by the same engine that renders the site,
 * which means the type, spacing and colour tokens below are the real ones.
 *
 * Requires a local Chromium (`npx playwright install chromium`). If no browser
 * is present this script fails loudly rather than writing a blank card.
 *
 * Run with `npm run og`.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const ROOT = process.cwd();
const OUTPUT = join(ROOT, "public", "og.png");
const METADATA_OUTPUT = join(ROOT, "public", "og.meta.json");

const SIZE = { width: 1200, height: 630 };

// Read the live profile so the card cannot silently drift from the page.
const contentSource = await readFile(join(ROOT, "src", "content.ts"), "utf8");

function readString(key) {
  const match = contentSource.match(new RegExp(`\\b${key}:\\s*"([^"]*)"`));
  if (!match) throw new Error(`generate-og: could not read "${key}" from src/content.ts`);
  return match[1];
}

const name = readString("name");
const shortName = readString("shortName");
const headline = readString("headline");
const location = readString("location");

const PROJECT_COUNT = (contentSource.match(/\bname: "[^"]+",\n\s*role:/g) ?? []).length;

// Frozen facts only. Nothing live or ticking belongs on a card that is baked
// ahead of time — it would be quietly wrong the moment the page loaded.
const READOUT = [
  { label: "Research", value: "ICIMTech 2026" },
  { label: "Projects", value: String(PROJECT_COUNT) },
  { label: "Based in", value: location.split(",")[0] },
];

const [firstName, ...restOfName] = name.split(" ");

/**
 * The card is authored in the site's own visual language: navy base, cyan
 * accent, monospace system labels. It is a share image, not a second design.
 */
function cardHtml() {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fira+Code:wght@400;500;700&family=Outfit:wght@400;700;800;900&display=swap" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${SIZE.width}px; height: ${SIZE.height}px;
    background: #070a13; overflow: hidden;
    font-family: 'Outfit', 'Segoe UI', system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .mono { font-family: 'Fira Code', Consolas, monospace; }
  .card {
    position: relative; width: 100%; height: 100%;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 64px 72px 0;
    background:
      radial-gradient(900px 480px at 88% -12%, rgba(91,174,255,0.20), transparent 70%),
      radial-gradient(700px 420px at -8% 108%, rgba(139,124,246,0.18), transparent 70%),
      #070a13;
    border-top: 8px solid #5baeff;
  }
  .grid-overlay {
    position: absolute; inset: 0; opacity: 0.30;
    background-image:
      linear-gradient(rgba(91,174,255,0.055) 1px, transparent 1px),
      linear-gradient(90deg, rgba(91,174,255,0.055) 1px, transparent 1px);
    background-size: 46px 46px;
  }
  .corner { position: absolute; width: 22px; height: 22px; border-color: rgba(91,174,255,0.5); }
  .corner.tr { top: 26px; right: 30px; border-top: 2px solid; border-right: 2px solid; }
  .corner.bl { bottom: 26px; left: 30px; border-bottom: 2px solid; border-left: 2px solid; }
  .layer { position: relative; display: flex; flex-direction: column; }
  .eyebrow {
    font-size: 16px; letter-spacing: 0.20em; text-transform: uppercase;
    color: #5baeff; margin-bottom: 22px;
  }
  .name {
    font-size: 82px; font-weight: 900; letter-spacing: -0.035em; line-height: 0.98;
    color: #f2f5fa; display: flex; flex-direction: column;
  }
  .headline {
    margin-top: 26px; max-width: 1010px;
    font-size: 25px; font-weight: 400; line-height: 1.42; color: #94a3b8;
  }
  .rule { height: 1px; background: rgba(91,174,255,0.22); }
  .readout { display: flex; border-top: 2px solid #5baeff; background: rgba(14,19,34,0.72); }
  .cell { flex: 1; padding: 24px 30px 30px; display: flex; flex-direction: column; }
  .cell + .cell { border-left: 1px solid rgba(91,174,255,0.20); }
  .cell .label {
    font-size: 13px; letter-spacing: 0.16em; text-transform: uppercase;
    color: #5baeff; margin-bottom: 12px;
  }
  .cell .value { font-size: 26px; color: #e2e8f0; }
</style>
</head>
<body>
  <div class="card">
    <div class="grid-overlay"></div>
    <span class="corner tr"></span>
    <span class="corner bl"></span>
    <div class="layer">
      <span class="eyebrow mono">// YODHA WORKSPACE — RESEARCH LAB</span>
      <span class="name"><span>${firstName}</span><span>${restOfName.join(" ")}</span></span>
      <span class="headline">${headline}</span>
    </div>
    <div class="readout mono">
      ${READOUT.map(
        (cell) =>
          `<div class="cell"><span class="label">${cell.label}</span><span class="value">${cell.value}</span></div>`,
      ).join("")}
    </div>
  </div>
</body>
</html>`;
}

const html = cardHtml();
const generatorSource = await readFile(new URL(import.meta.url), "utf8");
const generatorDigest = createHash("sha256").update(generatorSource).digest("hex");

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: SIZE,
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: "networkidle" });
  // Wait for the webfonts to actually apply; a screenshot taken before the
  // font swap bakes a fallback face into a committed asset.
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: OUTPUT, type: "png" });
} finally {
  await browser.close();
}

const image = await readFile(OUTPUT);
if (image.length < 4096) {
  throw new Error(
    `generate-og: wrote only ${image.length} bytes — the render did not produce a card.`,
  );
}

await writeFile(
  METADATA_OUTPUT,
  `${JSON.stringify(
    {
      size: SIZE,
      inputs: { name, shortName, headline, location, readout: READOUT },
      generatorDigest,
      imageDigest: createHash("sha256").update(image).digest("hex"),
    },
    null,
    2,
  )}\n`,
);

console.log(
  `generate-og: wrote public/og.png (${SIZE.width}x${SIZE.height}, ${image.length} bytes) and public/og.meta.json`,
);