import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import { ScoreCurveFigure } from "./ScoreFigures";
import type { PageSection } from "@/lib/content";

type Step = { title: string; body: string };
type Section = PageSection & { id: string; title: string; steps?: Step[]; items?: Step[] };
type FaqEntry = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

export default async function HowToPlayPage() {
  const content = await loadPageContent("how-to-play");
  const sections = (content.sections ?? []) as Section[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const ctas = (content.ctas ?? []) as Cta[];
  const primaryCta = ctas.find((cta) => cta.primary) ?? ctas[0];
  const s = uiStringsFor(siteConfig.language);

  // Positional layout (no section ids): the answers attach to the last
  // body-only section that is not the page's final one; the final body-only
  // section is the closing, which carries the one action into the game.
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
            if (i === lastIdx && i !== faqAnchor) {
              return (
                <section
                  key={section.id}
                  id={section.id}
                  aria-labelledby={`${section.id}-t`}
                  className="closing-panel closing-block"
                >
                  <h2 id={`${section.id}-t`} className="section-title">
                    {section.title}
                  </h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  {primaryCta ? (
                    <a className="btn btn-primary closing-action" href={primaryCta.href}>
                      {primaryCta.label}
                    </a>
                  ) : null}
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
                  <div className="steps-row">
                    <ol className="steps">
                      {section.steps.map((step) => (
                        <li key={step.title}>
                          <div>
                            <span className="step-title">{step.title}</span>
                            <p>{renderInline(step.body)}</p>
                          </div>
                        </li>
                      ))}
                    </ol>
                    <ScoreCurveFigure caption={s.scoreCurveCaption} ariaLabel={s.scoreCurveAria} />
                  </div>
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
          {/* Monetization is AdSense (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
          <AdSlot label="Advertisement" />
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
