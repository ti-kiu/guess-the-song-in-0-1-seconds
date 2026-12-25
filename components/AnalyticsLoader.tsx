"use client";

// The site's own analytics loader (owner decision 2026-11-20: analytics are
// the site's code, not the platform's). Renders nothing: on a production
// build it appends each tag in the site's analyticsTags to <head>, writing
// each vendor's bootstrap as ordinary code, never as script text. Preview
// builds never measure.
import { useEffect } from "react";
import type { SiteConfig } from "../lib/site-config";

type AnalyticsTags = NonNullable<SiteConfig["analyticsTags"]>;

type MeasurementWindow = typeof window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[] };
  __tenthsongAnalyticsLoaded?: boolean;
};

export default function AnalyticsLoader({ tags }: { tags: SiteConfig["analyticsTags"] }) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    if (!tags) return;
    const w = window as MeasurementWindow;
    // One mount per document, and never a duplicate of a tag already present.
    if (w.__tenthsongAnalyticsLoaded) return;
    w.__tenthsongAnalyticsLoaded = true;
    const head = document.head;
    const present = new Set(
      Array.from(head.querySelectorAll("script[src]"), (el) => el.getAttribute("src") ?? ""),
    );
    const add = (src: string, attrs: Record<string, string>, before?: () => void) => {
      if (!src || present.has(src)) return;
      before?.();
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      for (const [key, value] of Object.entries(attrs)) script.setAttribute(key, value);
      head.appendChild(script);
      present.add(src);
    };

    // GA4: gtag bootstrap, then the container loader.
    const ga4 = typeof tags.ga4 === "string" ? tags.ga4.trim() : "";
    if (ga4) {
      add(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4)}`, {}, () => {
        w.dataLayer = w.dataLayer || [];
        w.gtag = function () {
          w.dataLayer!.push(arguments);
        };
        w.gtag("js", new Date());
        w.gtag("config", ga4);
      });
    }

    // Google Tag Manager: dataLayer event, then the container loader.
    const gtm = typeof tags.gtm === "string" ? tags.gtm.trim() : "";
    if (gtm) {
      add(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtm)}`, {}, () => {
        w.dataLayer = w.dataLayer || [];
        w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
      });
    }

    // Microsoft Clarity: the queue stub, then the tag.
    const clarity = typeof tags.clarity === "string" ? tags.clarity.trim() : "";
    if (clarity) {
      add(`https://www.clarity.ms/tag/${encodeURIComponent(clarity)}`, {}, () => {
        w.clarity =
          w.clarity ||
          function () {
            (w.clarity!.q = w.clarity!.q || []).push(arguments);
          };
      });
    }

    // Cloudflare Web Analytics: the beacon with its token.
    const cloudflare = typeof tags.cloudflare === "string" ? tags.cloudflare.trim() : "";
    if (cloudflare) {
      add("https://static.cloudflareinsights.com/beacon.min.js", {
        "data-cf-beacon": JSON.stringify({ token: cloudflare }),
      });
    }

    // Plausible: the script from the config (never written here) with its site domain.
    const plausible = tags.plausible;
    if (plausible && typeof plausible.src === "string" && plausible.src) {
      try {
        const url = new URL(plausible.src);
        if (url.protocol === "https:") {
          add(plausible.src, plausible.domain ? { "data-domain": plausible.domain } : {});
        }
      } catch {
        // An invalid src is skipped, never guessed.
      }
    }
  }, [tags]);

  return null;
}
