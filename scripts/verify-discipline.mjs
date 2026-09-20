#!/usr/bin/env node
/**
 * Verifies the motion-preference and print disciplines against the BUILT site.
 *
 * Why this exists as a gate rather than a code review: both disciplines fail
 * silently. A stylesheet with no `prefers-reduced-motion` rule looks exactly
 * like one with a correct rule until you read it, and a print block that misses
 * a hardcoded surface looks correct in the source and prints as a block of ink.
 * Emulating the media condition in a real engine and reading computed styles is
 * the only observation that distinguishes the two.
 *
 * This serves `dist/` and renders it: the export is a client-rendered shell, so
 * nothing exists in the DOM until React mounts. Reading static markup would
 * "verify" an empty page.
 *
 * The set of animated selectors is DERIVED from the built stylesheet rather
 * than listed here. A hardcoded list goes stale the moment someone adds an
 * animated class — an earlier version of this file listed five selectors that
 * matched no element at all, and missed the two on the research page that
 * actually animate. Deriving them means the check cannot drift from the CSS.
 *
 * Requires a local Chromium (`npx playwright install chromium`).
 * Run with `npm run verify-discipline` after `npm run build`.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";

const ROOT = process.cwd();
const DIST = resolve(ROOT, "dist");
const ROUTES = ["/", "/reine"];

const failures = [];
const fail = (where, message) => failures.push({ where, message });

if (!existsSync(join(DIST, "index.html"))) {
  console.error("verify-discipline: no dist/index.html. Run `npm run build` first.");
  process.exit(1);
}

/** Reads every emitted stylesheet and returns the selectors that animate. */
function animatedSelectors(css) {
  const selectors = new Set();
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim().replace(/\s+/g, " ");
    const body = match[2];
    // Nested at-rule interiors show up as part of the selector text; skip them.
    if (selector.startsWith("@") || selector.includes("@media")) continue;
    // Match `animation:` but not `animation-duration:` / `animation-name:`.
    if (!/(?:^|[;{])\s*animation\s*:/.test(`;${body}`)) continue;
    // A rule that switches animation off is the remedy, not a target.
    if (/(?:^|[;{])\s*animation\s*:\s*none/.test(`;${body}`)) continue;
    for (const part of selector.split(",")) {
      const clean = part.trim();
      if (clean && !clean.startsWith("@")) selectors.add(clean);
    }
  }
  return [...selectors];
}

const cssDir = join(DIST, "assets");
const css = readdirSync(cssDir)
  .filter((name) => name.endsWith(".css"))
  .map((name) => readFileSync(join(cssDir, name), "utf8"))
  .join("\n");

if (!css) {
  console.error("verify-discipline: no CSS found in dist/assets.");
  process.exit(1);
}

const ANIMATED = animatedSelectors(css);
if (ANIMATED.length === 0) {
  console.error(
    "verify-discipline: no animated selector found in the built CSS — nothing to verify.",
  );
  process.exit(1);
}

const PORT = 5199;
const BASE = `http://127.0.0.1:${PORT}`;

/** Serves the export and resolves once it answers. */
async function startPreview() {
  const child = spawn(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["vite", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"],
    { cwd: ROOT, stdio: "ignore", shell: process.platform === "win32" },
  );
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/`);
      if (response.ok) return child;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  child.kill();
  throw new Error(`preview server did not answer on ${BASE} within 60s`);
}

/** Reads the animation state of every given selector in the live page. */
const readAnimations = (list) =>
  list.map((selector) => {
    let el = null;
    try {
      el = document.querySelector(selector);
    } catch {
      return { selector, present: false, invalid: true };
    }
    if (!el) return { selector, present: false };
    const style = getComputedStyle(el);
    return {
      selector,
      present: true,
      name: style.animationName,
      duration: style.animationDuration,
    };
  });

/** Waits until transitioned values stop changing, so a moving number is not read as a defect. */
async function settle(page) {
  await page.evaluate(async () => {
    let previous = "";
    for (let i = 0; i < 30; i += 1) {
      const signature = [...document.querySelectorAll("*")]
        .slice(0, 400)
        .map((el) => getComputedStyle(el).opacity)
        .join(",");
      if (signature === previous) return;
      previous = signature;
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
    }
  });
}

const server = await startPreview();
const browser = await chromium.launch();
let liveAnimated = 0;

try {
  const context = await browser.newContext();

  for (const route of ROUTES) {
    const page = await context.newPage();
    // Reset media between routes. A previous route's emulation persists on the
    // context, and a page measured under the wrong media silently reports
    // nothing — the failure this file exists to prevent.
    await page.emulateMedia({ media: "screen", reducedMotion: "no-preference" });
    await page.goto(BASE + route, { waitUntil: "networkidle" });
    await page.waitForSelector(".portfolio-shell, .reine-page-shell", { timeout: 20_000 });
    await settle(page);

    // ─ 1. Reduced motion ────────────────────────────────────────────────────
    const before = await page.evaluate(readAnimations, ANIMATED);
    const live = before.filter((entry) => entry.present);
    liveAnimated += live.filter((entry) => entry.name !== "none").length;

    await page.emulateMedia({ reducedMotion: "reduce" });
    const after = await page.evaluate(readAnimations, ANIMATED);

    for (const entry of live) {
      if (entry.invalid) {
        fail(route, `selector cannot be queried: ${entry.selector}`);
        continue;
      }
      if (entry.name === "none") continue; // animates only at certain times
      const reduced = after.find((r) => r.selector === entry.selector);
      if (!reduced || reduced.name !== "none") {
        fail(
          route,
          `${entry.selector} still animates ("${reduced?.name}") under prefers-reduced-motion`,
        );
      }
    }

    // Read the transition and scroll behaviour BEFORE dropping the preference
    // emulation: resetting `reducedMotion` first measures the default state and
    // reports it as a reduced-motion defect.
    const transition = await page.evaluate(() => {
      const el =
        document.querySelector(".contact-funnel-btn") ??
        document.querySelector(".bento-card") ??
        document.body;
      return getComputedStyle(el).transitionDuration;
    });
    const longest = Math.max(
      ...transition.split(",").map((part) => Number.parseFloat(part) || 0),
    );
    if (longest > 0.05) {
      fail(route, `transitions still run for ${transition} under prefers-reduced-motion`);
    }

    const scrollBehavior = await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    );
    if (scrollBehavior === "smooth") {
      fail(route, "scroll-behavior is still smooth under prefers-reduced-motion");
    }

    await page.emulateMedia({ reducedMotion: "no-preference" });

    // ── 2. Print ─────────────────────────────────────────────────────────────
    await page.emulateMedia({ reducedMotion: null, media: "print", colorScheme: "light" });
    await settle(page);

    const print = await page.evaluate(() => {
      // "Absent" is not a failure: a route simply may not carry that element.
      const display = (selector) => {
        const el = document.querySelector(selector);
        if (!el) return "absent";
        return getComputedStyle(el).display;
      };
      const header = document.querySelector(".site-header");
      return {
        bodyBackground: getComputedStyle(document.body).backgroundColor,
        nav: display(".nav-actions"),
        decorative: display(
          ".blueprint-grid-overlay, .avatar-grid-overlay, .abstract-motif-bg",
        ),
        diagram: display(".animated-svg-diagram"),
        actions: display(".contact-buttons-row, .hero-actions-row"),
        headerPosition: header ? getComputedStyle(header).position : "absent",
        headerBackground: header ? getComputedStyle(header).backgroundColor : "absent",
      };
    });

    // A dark page background on paper wastes toner and, once a browser stops
    // honouring background colours, renders as light text on white.
    if (!/rgba?\(2[0-9]{2},\s*2[0-9]{2},\s*2[0-9]{2}/.test(print.bodyBackground)) {
      fail(route, `print page background is not white: ${print.bodyBackground}`);
    }
    if (print.headerPosition !== "absent" && print.headerPosition !== "static") {
      fail(
        route,
        `the header is still "${print.headerPosition}" in print — it repeats on every page or overlaps content`,
      );
    }
    for (const [label, value] of [
      ["navigation chrome", print.nav],
      ["decorative overlays", print.decorative],
      ["animated diagrams", print.diagram],
      ["action rows", print.actions],
    ]) {
      if (value !== "none" && value !== "absent") {
        fail(route, `${label} still render in print (display: ${value})`);
      }
    }

    // Panels that print as a block of ink. The target is a substantial DARK
    // surface, so this skips elements that are not rendered (a `display:none`
    // node still reports a background colour), small accent chips, and
    // mid-tone accents that remain legible on white.
    const dark = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll("*")) {
        const rect = el.getBoundingClientRect();
        if (rect.width * rect.height < 2_000) continue;
        const style = getComputedStyle(el);
        // Only `rgba(...)` carries an alpha channel. Testing for a trailing
        // number on `rgb(...)` matches the BLUE component instead and reads
        // opaque black as "alpha 0" — which silently skipped the largest dark
        // surface on the page. The prefix must be checked explicitly.
        const bg = style.backgroundColor;
        const alphaMatch = bg.startsWith("rgba(")
          ? bg.match(/,\s*([\d.]+)\)$/)
          : null;
        if (alphaMatch && Number(alphaMatch[1]) < 0.5) continue;
        const match = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!match) continue;
        const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
        if (Math.max(r, g, b) < 90) {
          out.push(`${el.tagName.toLowerCase()}.${el.className || "-"} → ${bg}`);
        }
      }
      return out.slice(0, 8);
    });
    if (dark.length > 0) {
      fail(route, `opaque dark surfaces survive into print:\n      ${dark.join("\n      ")}`);
    }

    const animatingInPrint = await page.evaluate(
      () =>
        [...document.querySelectorAll("*")].filter(
          (el) => getComputedStyle(el).animationName !== "none",
        ).length,
    );
    if (animatingInPrint > 0) {
      fail(route, `${animatingInPrint} element(s) still animate in print`);
    }

    // Reveal animations leave opacity/transform behind. A section printed
    // before its scroll-reveal fires must not be a blank region.
    const hidden = await page.evaluate(() =>
      [...document.querySelectorAll("*")]
        .filter((el) => {
          const style = getComputedStyle(el);
          return Number(style.opacity) < 0.99 || style.transform !== "none";
        })
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${el.className || "-"} (opacity ${getComputedStyle(el).opacity})`),
    );
    if (hidden.length > 0) {
      fail(route, `elements keep a reveal state in print:\n      ${hidden.join("\n      ")}`);
    }

    await page.close();
  }

  // A check that observes nothing is a passed gate with no evidence. If no
  // animated element ever appeared, the reduced-motion half proved nothing.
  if (liveAnimated === 0) {
    fail(
      "all routes",
      `none of the ${ANIMATED.length} animated selectors in the built CSS matched a rendered element — the reduced-motion check observed nothing`,
    );
  }
} finally {
  await browser.close();
  server.kill();
}

if (failures.length > 0) {
  console.error(`\nverify-discipline: ${failures.length} problem(s)\n`);
  for (const { where, message } of failures) {
    console.error(`  [${where}] ${message}`);
  }
  console.error("");
  process.exit(1);
}

console.log(
  `verify-discipline: OK — ${liveAnimated} live animated element(s) across ${ROUTES.length} routes ` +
    `stop under prefers-reduced-motion; the print surface is light and unadorned ` +
    `(${ANIMATED.length} animated selectors derived from the built CSS)`,
);