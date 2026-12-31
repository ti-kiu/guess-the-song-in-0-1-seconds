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

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/alternatives/": AlternativesPage,
  "/artists/": ArtistsPage,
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

