"use client";
// The site's own chrome: skip link, the ink header with the brand and the nav
// row, then the footer with the config's link groups. It is a
// client component so the nav can mark the current page (aria-current) from
// usePathname; the site config comes in as a prop from each server page — a
// client component never imports lib/site-config itself.
import { usePathname } from "next/navigation";
import { Header, Footer, Brand } from "@/components/Layout";
import { AccountArea } from "@/components/AccountArea";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

/** Nav hrefs and pathname both may or may not carry the trailing slash. */
const norm = (href: string) => (href.length > 1 ? href.replace(/\/+$/, "") : href);

/**
 * The site's own header: skip link, the brand (its mark as an img when the
 * config carries a logo), the nav row with aria-current on the current page
 * and the current page marked in the nav.
 */
export function SiteHeader({
  config,
  className,
  currentPath,
}: {
  config: SiteConfig;
  className?: string;
  /** Optional: the current page's path, so server pages can mark the nav
   * item without waiting for usePathname on the client. */
  currentPath?: string;
}) {
  const s = uiStringsFor(config.language);
  const current = norm(currentPath ?? usePathname() ?? "/");
  // AccountArea's words (chrome words from ui-strings) and the tier-id → plan
  // name map for the account menu ("adfree" is the site's one paid tier).
  const accountWords = {
    google: s.googleLabel,
    signIn: s.signInLabel,
    comingSoon: s.comingSoonLabel,
    signOut: s.signOutLabel,
    manage: s.manageLabel,
    account: s.accountMenuLabel,
    plan: (plan: string) => s.planLine.replace("{plan}", plan),
  };
  const planName = (id: string) => (id === "adfree" ? "Ad-Free" : id.charAt(0).toUpperCase() + id.slice(1));
  const links = [
    ...config.nav.map((item) => (
      <a
        key={item.href}
        href={item.href}
        aria-current={norm(item.href) === current ? "page" : undefined}
      >
        {item.label}
      </a>
    )),
    // The account rides in the links so the phone drawer carries it; the
    // desktop nav row's copy is hidden in globals.css (a span slot, since the
    // area itself carries inline styles that would beat a stylesheet rule)
    // and the compact menu-layout one sits in the actions end instead.
    <span key="account-list" className="account-list-slot">
      <AccountArea layout="list" className="account-list" labels={accountWords} planName={planName} />
    </span>,
  ];
  return (
    <>
      <a className="skip-link" href="#main">{s.skip}</a>
      <Header
        className={className}
        brand={
          <Brand
            name={config.brandName}
            logo={config.brandLogo ? <img className="brand-logo" src={config.brandLogo} alt="" width={32} height={32} /> : undefined}
            href="/"
          />
        }
        links={links}
        actions={<AccountArea labels={accountWords} planName={planName} />}
        menuLabel={s.menuOpen}
      />
    </>
  );
}

/** The footer: the config's groups (every top-level page is in one), then the small print. */
export function SiteFooter({ config, className }: { config: SiteConfig; className?: string }) {
  return (
    <Footer className={className} smallprint={config.footerNote}>
      {(config.footerGroups ?? []).map((group) => (
        <nav key={group.title} className="footer-group" aria-label={group.title}>
          <h2 className="footer-group-title">{group.title}</h2>
          <ul className="footer-group-links">
            {group.links.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      ))}
    </Footer>
  );
}
