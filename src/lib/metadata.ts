/**
 * Per-route metadata.
 *
 * The share card (`og:*`, `twitter:*`, `canonical`) is NOT set here. It lives
 * statically in `index.html` and is finalized at build time by the
 * `static-share-metadata` plugin, because social scrapers read the served HTML
 * and do not execute JavaScript — tags written by an effect never reach them.
 *
 * What this module does own is the part that must react to navigation in a
 * single-page app: the document title and description, which change when the
 * visitor moves between `/` and `/reine`.
 */
import { profile } from "../content";

export const DESCRIPTION =
  "Portfolio of Alethea Agung Yodha Pratama: Computer Science student, AI research paper author (ReINE), enterprise web developer, and digital art teacher.";

/**
 * Builds the absolute URL for a route, or an empty string when no canonical
 * origin is configured. Callers treat empty as "emit nothing".
 */
export function absoluteUrl(route = "/"): string {
  const origin = profile.siteUrl.replace(/\/+$/, "");
  if (!origin) return "";

  const path = route.startsWith("/") ? route : `/${route}`;
  return path === "/" ? `${origin}/` : `${origin}${path}`;
}

function setDescription(value: string): void {
  const tag = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (tag) tag.setAttribute("content", value);
}

/**
 * Applies the route-dependent metadata. Called from each page's mount effect.
 */
export function applyShareMetadata(options: {
  title: string;
  description?: string;
  route: string;
}): void {
  const { title, description = DESCRIPTION } = options;

  document.title = title;
  setDescription(description);

  // og:title and twitter:title are route-aware too, but they are baked into the
  // served HTML for the portfolio route. Rewriting them here would change what a
  // tab shows without changing what a scraper sees, which is a divergence worth
  // avoiding: the two would silently disagree for anyone who shared the URL
  // after navigating client-side.
}