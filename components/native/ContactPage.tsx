import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import ContactForm from "./ContactForm";
import type { PageSection } from "@/lib/content";

type Section = PageSection & { id: string; title: string; items?: { title: string; body: string }[] };

export default async function ContactPage() {
  const content = await loadPageContent("contact");
  const sections = (content.sections ?? []) as Section[];
  const s = uiStringsFor(siteConfig.language);

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell">
        <div className="ss-container home-flow">
          <header>
            <h1 className="text-display">{content.h1}</h1>
            {content.heroText ? <p className="lead">{renderInline(content.heroText)}</p> : null}
          </header>
          {/* The working form is the page's first object: the visitor's task lands here. */}
          <div className="contact-block">
            <ContactForm strings={s} />
            <p className="doc-note">
              {s.directMailLead}{" "}
              <a className="text-link" href="mailto:support@tenthsong.com">
                support@tenthsong.com
              </a>
            </p>
          </div>
          {sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
              <h2 id={`${section.id}-t`} className="section-title">
                {section.title}
              </h2>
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
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
