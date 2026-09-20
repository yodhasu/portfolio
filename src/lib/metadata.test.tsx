import { describe, expect, it } from "vitest";
import shellHtml from "../../index.html?raw";
import { absoluteUrl } from "./metadata";
import { profile } from "../content";

/**
 * Invariant I-5: the served HTML carries a complete share card.
 *
 * These assertions read `index.html` rather than a rendered component, because
 * that is the document a social scraper receives. A tag that only exists after
 * React mounts is invisible to every scraper — which is the failure this test
 * exists to prevent, and it is invisible on the page to a human too.
 */

const meta = (attr: string, key: string): string | undefined => {
  const match = shellHtml.match(
    new RegExp(`<meta\\s+${attr}="${key}"\\s+content="([^"]*)"`, "i"),
  );
  return match?.[1];
};

const STATIC_TAGS: Array<[string, string]> = [
  ["property", "og:title"],
  ["property", "og:description"],
  ["property", "og:type"],
  ["property", "og:site_name"],
  ["name", "twitter:card"],
  ["name", "twitter:title"],
  ["name", "twitter:description"],
];

describe("served share metadata", () => {
  it.each(STATIC_TAGS)("declares %s/%s in the served HTML", (attr, key) => {
    expect(meta(attr, key)).toBeTruthy();
  });

  it("describes the site itself, not a placeholder", () => {
    expect(meta("property", "og:title")).toContain("Alethea Agung Yodha Pratama");
    expect(meta("property", "og:type")).toBe("website");
    expect(meta("name", "twitter:card")).toBe("summary_large_image");
    expect(meta("property", "og:site_name")).toBe("Yodha Workspace");
  });

  it("keeps the absolute-URL block behind build-time markers", () => {
    // The block must be present in source and marked, so the build plugin can
    // substitute or strip it. An unmarked block would ship %SITE_ORIGIN%.
    expect(shellHtml).toContain("<!-- share:absolute:start -->");
    expect(shellHtml).toContain("<!-- share:absolute:end -->");

    const block = shellHtml.slice(
      shellHtml.indexOf("<!-- share:absolute:start -->"),
      shellHtml.indexOf("<!-- share:absolute:end -->"),
    );
    for (const key of ["og:url", "og:image", "twitter:image"]) {
      expect(block).toContain(key);
    }
    expect(block).toContain('rel="canonical"');
  });
});

describe("absoluteUrl", () => {
  it("emits nothing when no origin is configured", () => {
    const original = profile.siteUrl;
    profile.siteUrl = "";
    try {
      expect(absoluteUrl("/")).toBe("");
      expect(absoluteUrl("/reine")).toBe("");
    } finally {
      profile.siteUrl = original;
    }
  });

  it("builds canonical URLs from the configured origin", () => {
    const original = profile.siteUrl;
    profile.siteUrl = "https://example.com/";
    try {
      expect(absoluteUrl("/")).toBe("https://example.com/");
      expect(absoluteUrl("/reine")).toBe("https://example.com/reine");
    } finally {
      profile.siteUrl = original;
    }
  });
});