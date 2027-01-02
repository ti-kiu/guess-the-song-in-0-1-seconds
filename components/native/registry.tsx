import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import AlternativesPage from "./AlternativesPage";
import ArtistsPage from "./ArtistsPage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import DailyPage from "./DailyPage";
import HowToPlayPage from "./HowToPlayPage";
import GenrePage from "./GenrePage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import StrategyPage from "./StrategyPage";
import TermsPage from "./TermsPage";
import UnlimitedPage from "./UnlimitedPage";
import ArtistInterior from "../../app/artists/[artist]/ArtistInterior";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

// The artist query parameter URLs the artists directory used to link (the game
// still honours the parameter) serve this static export's homepage document,
// whose canonical is "/". Parameter pages must keep rendering but consolidate
// onto the artist's own page, so this inline script — a no-op on every visit
// without the parameter — repoints the canonical (and og:url) at
// /artists/<slug>/ for the artists that have a static page.
const ARTIST_SLUGS = [
  "taylor-swift", "drake", "the-weeknd", "kanye-west", "ariana-grande",
  "billie-eilish", "ed-sheeran", "travis-scott", "juice-wrld", "post-malone",
  "justin-bieber", "rihanna", "eminem", "lana-del-rey", "david-guetta",
  "kendrick-lamar",
];

const ARTIST_PARAM_CANONICAL_SCRIPT = `(function(){try{var raw=new URLSearchParams(location.search).get("artist");if(!raw)return;var slug=raw.trim().toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");var known=${JSON.stringify(ARTIST_SLUGS)};if(known.indexOf(slug)<0)return;var abs=location.origin+"/artists/"+slug+"/";var canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.setAttribute("href",abs);var ogUrl=document.querySelector('meta[property="og:url"]');if(ogUrl)ogUrl.setAttribute("content",abs);}catch(e){}})();`;

function withArtistParamCanonical(Component: ComponentType<NativeRouteProps>): ComponentType<NativeRouteProps> {
  function ArtistParamCanonicalFix(props: NativeRouteProps) {
    return (
      <>
        <script dangerouslySetInnerHTML={{ __html: ARTIST_PARAM_CANONICAL_SCRIPT }} />
        <Component {...props} />
      </>
    );
  }
  return ArtistParamCanonicalFix;
}

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": withArtistParamCanonical(HomePage),
  "/alternatives/": AlternativesPage,
  "/artists/": withArtistParamCanonical(ArtistsPage),
  "/artists/ariana-grande/": ArtistInterior,
  "/artists/billie-eilish/": ArtistInterior,
  "/artists/david-guetta/": ArtistInterior,
  "/artists/drake/": ArtistInterior,
  "/artists/ed-sheeran/": ArtistInterior,
  "/artists/eminem/": ArtistInterior,
  "/artists/juice-wrld/": ArtistInterior,
  "/artists/justin-bieber/": ArtistInterior,
  "/artists/kanye-west/": ArtistInterior,
  "/artists/kendrick-lamar/": ArtistInterior,
  "/artists/lana-del-rey/": ArtistInterior,
  "/artists/post-malone/": ArtistInterior,
  "/artists/rihanna/": ArtistInterior,
  "/artists/taylor-swift/": ArtistInterior,
  "/artists/the-weeknd/": ArtistInterior,
  "/artists/travis-scott/": ArtistInterior,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/daily/": DailyPage,
  "/how-to-play/": HowToPlayPage,
  "/play/kpop/": GenrePage,
  "/play/rap/": GenrePage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/strategy/": StrategyPage,
  "/terms/": TermsPage,
  "/unlimited/": UnlimitedPage,
};
