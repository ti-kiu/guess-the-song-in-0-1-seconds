"use client";
// The site's own chrome: skip link, the ink header with the brand and the nav
// row, then the footer with the config's link groups. It is a
// client component so the nav can mark the current page (aria-current) from
// usePathname; the site config comes in as a prop from each server page — a
// client component never imports lib/site-config itself.
import { usePathname } from "next/navigation";
import { Header, Footer, Brand } from "@/components/Layout";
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
  // Free-first launch: sign-in and checkout are deferred (the free tool keeps
  // everything on the visitor's device; a later change turns the account
  // entry back on), so the chrome shows no account control at all.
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
        actions={null}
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
