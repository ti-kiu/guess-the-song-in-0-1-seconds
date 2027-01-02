import type { MetadataRoute } from "next";
import { absoluteSiteUrl, localePublicPath, normalizeRoutePath, siteConfig } from "../lib/site-config";

export const dynamic = "force-static";

// The artist interior pages exported from app/artists/[artist]/ and
// registered in components/native/registry.tsx (the artist-static-pages
// task). Kept in step with that registry: an artist page is only a real
// static page once it is registered there.
const ARTIST_SLUGS = [
  "taylor-swift", "drake", "the-weeknd", "kanye-west", "ariana-grande",
  "billie-eilish", "ed-sheeran", "travis-scott", "juice-wrld", "post-malone",
  "justin-bieber", "rihanna", "eminem", "lana-del-rey", "david-guetta",
  "kendrick-lamar",
];

export default function sitemap(): MetadataRoute.Sitemap {
  // Every real page is enumerated, the utility pages /alternatives/,
  // /cookies/ and /refund/ included: the owner's SEO structure fix wants the
  // complete URL set in the sitemap while those pages keep their current
  // on-page robots status.
  const primary: MetadataRoute.Sitemap = siteConfig.routes.map((route) => ({
    url: absoluteSiteUrl(route.path === "/" ? "/" : route.path),
    // The page's own last content change (written when its words are), never the build time.
    ...(route.lastModified ? { lastModified: route.lastModified } : {}),
    changeFrequency: route.path === "/" ? "weekly" : "monthly",
    priority: route.path === "/" ? 1 : 0.7,
  }));
  // Locale pages ship in the same sitemap under their public /{code}/ paths;
  // a site without locales contributes nothing here.
  const locales: MetadataRoute.Sitemap = (siteConfig.locales ?? []).flatMap((locale) =>
    locale.routes.filter((route) => route.index !== false).map((route) => ({
      url: absoluteSiteUrl(localePublicPath(locale.code, route.path)),
      ...(route.lastModified ? { lastModified: route.lastModified } : {}),
      changeFrequency: normalizeRoutePath(route.path) === "/" ? "weekly" as const : "monthly" as const,
      priority: normalizeRoutePath(route.path) === "/" ? 0.8 : 0.6,
    })));
  // The artist pages under their own /artists/<slug>/ URLs, in the exported
  // trailing-slash spelling, so each sitemap URL is the standalone page and
  // not the ?artist= parameter variant it replaces.
  const artists: MetadataRoute.Sitemap = ARTIST_SLUGS.map((slug) => ({
    url: absoluteSiteUrl(`/artists/${slug}/`),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  return [...primary, ...artists, ...locales];
}
