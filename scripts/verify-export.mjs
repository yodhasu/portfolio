#!/usr/bin/env node
/**
 * Post-build integrity gate for the Vite export in `dist/`.
 *
 * This inspects the GENERATED artifacts rather than the React source. Internal
 * links, local assets, metadata completeness, and route generation can all be
 * correct in source and still be wrong in the built site — which is the only
 * thing a visitor ever receives.
 *
 * The governing law: the claimant may not be the witness. The build reports
 * success; this gate reads the output and disagrees if the output is wrong.
 *
 * Run with `npm run verify-export` after `npm run build`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

const ROOT = process.cwd();
const DIST = resolve(ROOT, "dist");
const PUBLIC = resolve(ROOT, "public");

const failures = [];
const fail = (page, message) => failures.push({ page, message });

function walk(dir, match) {
  const found = [];
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) found.push(...walk(path, match));
    else if (match(entry)) found.push(path);
  }
  return found;
}

const toUrlPath = (path) => path.split(sep).join("/");

function decodeHtml(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attribute(tag, name) {
  const match = tag.match(
    new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"),
  );
  const value = match?.[1] ?? match?.[2] ?? match?.[3];
  return value === undefined ? undefined : decodeHtml(value);
}

function tags(html, name = "[a-z][\\w:-]*") {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((m) => m[0]);
}

function metaValues(html, key, value) {
  return tags(html, "meta")
    .filter((tag) => attribute(tag, key)?.toLowerCase() === value)
    .map((tag) => attribute(tag, "content"))
    .filter((content) => content !== undefined);
}

/**
 * A single-page export has exactly one HTML document. `dist/index.html` is the
 * only route; `/reine` is resolved client-side and must not 404 on the host.
 */
const indexHtml = join(DIST, "index.html");
if (!existsSync(indexHtml)) {
  console.error("verify-export: no dist/index.html. Did the build run?");
  process.exit(1);
}

const html = readFileSync(indexHtml, "utf8");
const page = toUrlPath(relative(DIST, indexHtml));

// ── Routes the client can resolve ────────────────────────────────────────────
// The router recognises these paths. A link to any other in-site path would
// resolve to the portfolio page, which is a silent mis-route rather than a 404.
const ROUTES = new Set(["/", "/reine"]);

// ── 1. Local assets exist in the export ──────────────────────────────────────
// Checking every image is deliberately stronger than checking only the ones we
// remember adding: it catches a renamed file or a typo with no network access.
for (const tag of [...tags(html, "img"), ...tags(html, "link")]) {
  const ref = attribute(tag, "src") ?? attribute(tag, "href");
  if (!ref) continue;
  if (!ref.startsWith("/") || ref.startsWith("//")) continue;

  const pathOnly = ref.split("?")[0].split("#")[0];
  const candidate = resolve(DIST, pathOnly.replace(/^\/+/, ""));
  const inPublic = resolve(PUBLIC, pathOnly.replace(/^\/+/, ""));

  const ok =
    candidate.startsWith(DIST) &&
    ((existsSync(candidate) && statSync(candidate).isFile()) || existsSync(inPublic));

  if (!ok) {
    fail(page, `<${tag.slice(1, 5)}> references a file missing from the export: ${ref}`);
  }
}

// ── 2. Internal anchors resolve ──────────────────────────────────────────────
// In-page hash links must point at an id that actually exists. The site's whole
// navigation model is hash-based, so a stale id is a dead nav item.
const ids = new Set(
  tags(html)
    .map((tag) => attribute(tag, "id"))
    .filter((id) => id !== undefined),
);

const KNOWN_NAV = new Set(["work", "experience", "creative", "skills", "contact"]);

for (const tag of tags(html, "a")) {
  const href = attribute(tag, "href");
  if (href === undefined || href === "") {
    fail(page, "an anchor has no href — empty hrefs read as broken navigation");
    continue;
  }
  if (href.startsWith("#")) {
    const id = href.slice(1);
    if (id && !ids.has(id)) {
      fail(page, `#${id} does not exist in the document`);
    }
    continue;
  }
  if (href.startsWith("/") && !href.startsWith("//")) {
    const pathOnly = href.split("?")[0].split("#")[0].replace(/\/$/, "") || "/";
    if (!ROUTES.has(pathOnly)) {
      fail(page, `internal link "${href}" is not a route the client resolves (${[...ROUTES].join(", ")})`);
    }
  }
}

// ── 3. Required navigation targets are present ───────────────────────────────
const navItems = JSON.parse(
  JSON.stringify(
    [...html.matchAll(/href="#([a-z][\w-]*)"/gi)].map((m) => m[1]),
  ),
);
for (const section of KNOWN_NAV) {
  if (!ids.has(section) && navItems.includes(section)) {
    fail(page, `navigation links to #${section} but no element carries that id`);
  }
}

// ── 4. Share metadata is complete ────────────────────────────────────────────
// Split into two groups. The first is always required: it is what a browser tab
// and a link preview show, and it needs no absolute URL. The second requires a
// configured origin, and is reported as PENDING rather than failed when
// `profile.siteUrl` is empty — a missing tag is a known gap, whereas a tag
// naming the wrong host is a defect that looks like success.
const contentTs = readFileSync(resolve(ROOT, "src", "content.ts"), "utf8");
const siteUrl = contentTs.match(/\bsiteUrl:\s*"([^"]*)"/)?.[1] ?? "";
const origin = siteUrl.replace(/\/+$/, "");

const REQUIRED_META = [
  ["property", "og:title"],
  ["property", "og:description"],
  ["property", "og:type"],
  ["property", "og:site_name"],
  ["name", "twitter:card"],
  ["name", "twitter:title"],
  ["name", "twitter:description"],
];

const HTTP_META = [
  ["property", "og:image"],
  ["property", "og:image:alt"],
  ["property", "og:url"],
  ["name", "twitter:image"],
];

for (const [key, name] of REQUIRED_META) {
  const values = metaValues(html, key, name);
  if (values.length !== 1) {
    fail(page, `expected exactly 1 ${name} tag, found ${values.length}`);
  } else if (!values[0].trim()) {
    fail(page, `${name} must not be empty`);
  }
}

const pending = [];

if (!origin) {
  pending.push(
    "no canonical origin configured (src/content.ts → profile.siteUrl)",
    ...HTTP_META.map(([, name]) => name),
  );
} else {
  for (const [key, name] of HTTP_META) {
    const values = metaValues(html, key, name);
    if (values.length !== 1) {
      fail(page, `expected exactly 1 ${name} tag, found ${values.length}`);
    } else if (!values[0].trim()) {
      fail(page, `${name} must not be empty`);
    }
  }
}

// ─ 5. Canonical URL is well formed ──────────────────────────────────────────
const canonicals = tags(html, "link")
  .filter((tag) =>
    (attribute(tag, "rel") ?? "")
      .toLowerCase()
      .split(/\s+/)
      .includes("canonical"),
  )
  .map((tag) => attribute(tag, "href"))
  .filter((href) => href !== undefined);

if (origin && canonicals.length !== 1) {
  fail(page, `expected exactly 1 canonical link, found ${canonicals.length}`);
} else if (origin && canonicals.length === 1) {
  const raw = canonicals[0];
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(page, `canonical is not an absolute URL: ${raw}`);
  }
  if (url) {
    if (url.protocol !== "https:") fail(page, `canonical must be https: ${raw}`);
    if (url.search || url.hash) fail(page, `canonical must carry no query or hash: ${raw}`);
    if (url.origin !== origin) {
      fail(page, `canonical uses ${url.origin}; expected ${origin}`);
    }
  }
} else if (!origin && canonicals.length > 0) {
  fail(page, "a canonical link is emitted but no origin is configured");
}

// ─ 6. The share card file actually exists ───────────────────────────────────
// Checked by path, not by absolute URL: the card must be present in the export
// regardless of whether an origin is configured to name it.
if (!existsSync(join(DIST, "og.png"))) {
  fail(page, "public/og.png is missing from the export — run `npm run og`");
}
if (!existsSync(join(DIST, "yodha-avatar.png"))) {
  fail(page, "the hero avatar is missing from the export");
}

// ── 7. No phone number leaked into the export ────────────────────────────────
// The contact policy keeps the number off the public site. Compiled output is
// where a stray reference would actually ship.
if (/\+62[\s-]?815[\s-]?958[\s-]?3273/.test(html)) {
  fail(page, "the private phone number appears in the built output");
}

// ── 8. Reduced-motion and print discipline survived the build ────────────────
const cssFiles = walk(DIST, (name) => name.endsWith(".css"));
if (cssFiles.length === 0) {
  fail(page, "no CSS emitted into dist/assets");
} else {
  const css = cssFiles.map((file) => readFileSync(file, "utf8")).join("\n");
  if (!css.includes("prefers-reduced-motion")) {
    fail("dist CSS", "no prefers-reduced-motion rule survived the build");
  }
  if (!css.includes("@media print")) {
    fail("dist CSS", "no @media print rule survived the build");
  }
}

if (failures.length > 0) {
  console.error(`\nverify-export: ${failures.length} problem(s)\n`);
  for (const { page: source, message } of failures) {
    console.error(`  ${source}\n    ${message}`);
  }
  if (pending.length > 0) {
    console.error("\n  pending:");
    for (const item of pending) console.error(`    - ${item}`);
  }
  process.exit(1);
}

console.log(
  `verify-export: dist/index.html OK ` +
    `(${ids.size} ids, ${ROUTES.size} routes, local assets, ` +
    `share metadata, reduced-motion + print CSS)`,
);

if (pending.length > 0) {
  console.log("\nverify-export: pending external steps");
  console.log(
    "  Set `profile.siteUrl` in src/content.ts to the production origin, then",
  );
  console.log("  re-run `npm run og && npm run build && npm run verify-export`.");
  console.log("  Until then these are intentionally absent:");
  for (const item of pending) console.log(`    - ${item}`);
}