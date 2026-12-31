import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import { StrategyCostsFigure } from "./ScoreFigures";
import type { PageSection } from "@/lib/content";

type Step = { title: string; body: string };
type Section = PageSection & { id: string; title: string; steps?: Step[]; items?: Step[] };
type FaqEntry = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

export default async function StrategyPage() {
  const content = await loadPageContent("strategy");
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const ctas = (content.ctas ?? []) as Cta[];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  const s = uiStringsFor(siteConfig.language);

  // Positional layout: the answers attach to the last body-only section that
  // is not the page's final one; when the page ends on that section, the end
  // motion is the quiet link back into the game.
  const lastIdx = sections.length - 1;
  let faqAnchor = -1;
  let fallback = -1;
  for (let i = lastIdx; i >= 0; i -= 1) {
    const sec = sections[i];
    const bodyOnly = !sec.steps?.length && !sec.items?.length;
    if (!bodyOnly) continue;
    if (fallback < 0) fallback = i;
    if (faqAnchor < 0 && i !== lastIdx) {
      faqAnchor = i;
      break;
    }
  }
  if (faqAnchor < 0) faqAnchor = fallback;
  const endsOnFaq = faqAnchor === lastIdx && faq.length > 0;

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell">
        <div className="ss-container home-flow">
          <header>
            <h1 className="text-display">{content.h1}</h1>
            {content.heroText ? <p className="lead">{renderInline(content.heroText)}</p> : null}
            {(content.schema as { dateModified?: string } | undefined)?.dateModified ? (
              <p className="doc-modified">
                {s.lastUpdated}{" "}
                <time dateTime={(content.schema as { dateModified?: string }).dateModified}>
                  {(content.schema as { dateModified?: string }).dateModified}
                </time>
              </p>
            ) : null}
            {ctas.length ? (
              <div className="closing-actions doc-ctas">
                {ctas.map((cta) => (
                  <a
                    key={cta.href}
                    className={cta.primary ? "btn btn-primary" : "btn btn-secondary"}
                    href={cta.href}
                  >
                    {cta.label}
                  </a>
                ))}
              </div>
            ) : null}
          </header>
          {sections.map((section, i) => {
            if (i === faqAnchor && faq.length) {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">
                    {section.title}
                  </h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <div className="ss-faq">
                    {faq.map((entry) => (
                      <details key={entry.question} className="ss-faq-item">
                        <summary>{entry.question}</summary>
                        <p>{renderInline(entry.answer)}</p>
                      </details>
                    ))}
                  </div>
                </section>
              );
            }
            if (section.steps?.length) {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">
                    {section.title}
                  </h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <ol className="steps tips-grid">
                    {section.steps.map((step) => (
                      <li key={step.title}>
                        <div>
                          <span className="step-title">{step.title}</span>
                          <p>{renderInline(step.body)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <StrategyCostsFigure caption={s.costsCaption} ariaLabel={s.costsAria} />
                </section>
              );
            }
            return (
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
            );
          })}
          {endsOnFaq && primaryCta ? (
            <p className="back-to-tool">
              {s.endToolLead}{" "}
              <a className="text-link" href={primaryCta.href}>
                {primaryCta.label}
              </a>
            </p>
          ) : null}
          {/* Monetization is AdSense (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
          <AdSlot label="Advertisement" />
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
