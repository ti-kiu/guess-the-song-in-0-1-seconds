import { renderInline } from "@/lib/md";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import type { PageContent, Route, SiteConfig } from "@/lib/content";

type Props = { route: Route; content: PageContent; config: SiteConfig };

/** The interior of a /artists/<slug>/ page, registered for each artist slug in
 *  components/native/registry.tsx and rendered by PageRenderer. Same shell and
 *  classes as the /artists/ directory page; content comes from the page's own
 *  synthetic PageContent and every link in it is internal. */
export default function ArtistInterior({ content, config }: Props) {
  const sections = content.sections ?? [];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main" className="page-shell">
        <div className="ss-container home-flow">
          <header>
            <h1 className="text-display">{content.h1}</h1>
          </header>
          {content.heroText ? <p className="section-lead">{renderInline(content.heroText)}</p> : null}
          {sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
              <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
              {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
              {section.items?.length ? (
                <ul className="rules-list">
                  {section.items.map((item) => (
                    <li key={item.title}>
                      <h3>{item.title}</h3>
                      <p>{renderInline(item.body)}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
          {/* Monetization is AdSense (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
          <AdSlot label="Advertisement" />
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
