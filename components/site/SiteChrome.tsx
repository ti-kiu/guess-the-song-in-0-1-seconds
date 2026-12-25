import { Header, Footer, Brand } from "@/components/Layout";
// The site has accounts (auth routes in the plan); the chrome contract mounts
// AccountArea at the header's right end. While the Google bridge is unbound it
// renders the kit's own not-connected state and turns on when keys are added.
import { AccountArea } from "@/components/AccountArea";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";

/** The site's own chrome: skip link, slim ink header with the brand, nav and account area. */
export function SiteHeader({ activePath }: { activePath?: string }) {
  const s = uiStringsFor(siteConfig.language);
  const links = siteConfig.nav.map((item) => (
    <a key={item.href} href={item.href} aria-current={activePath === item.href ? "page" : undefined}>
      {item.label}
    </a>
  ));
  return (
    <>
      <a className="skip-link" href="#main">{s.skip}</a>
      <Header
        brand={<Brand name={siteConfig.brandName} logo={siteConfig.brandLogo} href="/" />}
        links={links}
        actions={<AccountArea />}
        menuLabel={s.menuOpen}
      />
    </>
  );
}

/** The footer: the config's groups, then the smallprint note. */
export function SiteFooter() {
  return (
    <Footer smallprint={siteConfig.footerNote}>
      {(siteConfig.footerGroups ?? []).map((group) => (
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
