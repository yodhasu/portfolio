import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * Reads the canonical origin from the single source in `src/content.ts`.
 *
 * Doing this by reading the file rather than importing it keeps the build free
 * of a TypeScript loader, and keeps `profile.siteUrl` the one place the origin
 * is written.
 */
function readSiteOrigin(): string {
  const source = readFileSync(new URL("./src/content.ts", import.meta.url), "utf8");
  const match = source.match(/\bsiteUrl:\s*"([^"]*)"/);
  return (match?.[1] ?? "").trim().replace(/\/+$/, "");
}

/**
 * Makes the share metadata in `index.html` final at build time.
 *
 * Two behaviours, and the second is the important one:
 *
 * 1. With an origin configured, `%SITE_ORIGIN%` is replaced, so the served HTML
 *    carries absolute canonical and card URLs.
 * 2. With no origin configured, the block between the `share:absolute` markers
 *    is REMOVED. A missing tag is a gap somebody can find and close; a tag
 *    naming a host that does not exist is a defect that looks like a working
 *    preview until someone shares the link.
 *
 * This runs on the HTML rather than in React because social scrapers do not
 * execute JavaScript — tags written by an effect are invisible to them.
 */
function staticShareMetadata() {
  const origin = readSiteOrigin();

  return {
    name: "static-share-metadata",
    transformIndexHtml(html: string) {
      if (origin) {
        return html.replaceAll("%SITE_ORIGIN%", origin);
      }

      const withoutAbsolute = html.replace(
        /[ \t]*<!-- share:absolute:start -->[\s\S]*?<!-- share:absolute:end -->\n?/,
        "",
      );

      if (/%SITE_ORIGIN%/.test(withoutAbsolute)) {
        throw new Error(
          "static-share-metadata: %SITE_ORIGIN% survived the strip — the markers in index.html are missing or unpaired",
        );
      }
      return withoutAbsolute;
    },
  };
}

export default defineConfig({
  plugins: [react(), staticShareMetadata()],
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    globals: true
  }
});