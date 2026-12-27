import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderInline } from "@/lib/md";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { Cards } from "@/components/Layout";

type Item = { title: string; body: string };
type Section = { id: string; title: string; body?: string; items?: Item[] };
type FaqEntry = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

/** Splits a section body on its blank lines into reading paragraphs. */
function paragraphs(body: string | undefined) {
  return (body ?? "").split(/\n\n+/).filter(Boolean);
}

/** A list-backed section (the four cues, the three mistakes): equal-width
 * cards, one per item, in the same grid the other pages use. */
function ItemCards({ items }: { items: Item[] }) {
  return (
    <Cards>
      {items.map((item) => (
        <div key={item.title} className="mini-card">
          <h3 className="step-title">{item.title}</h3>
          <p className="doc-body">{renderInline(item.body)}</p>
        </div>
      ))}
    </Cards>
  );
}

export default async function HowToPlayPage() {
  const content = await loadPageContent("how-to-play");
  const s = uiStringsFor(siteConfig.language);
  const schema = (content.schema ?? {}) as { dateModified?: string };
  const sections = (content.sections ?? []) as unknown as Section[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const ctas = (content.ctas ?? []) as Cta[];
  const byId = (id: string) => sections.find((s) => s.id === id);
  const prose = ["what-you-hear", "worked-example", "drill-instrument", "drill-game", "take-it-live"];
  const cardSections = ["four-cues", "three-mistakes", "kpop-rounds"];

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell doc-main wrap">
        <header>
          <h1 className="text-display">{content.h1}</h1>
          <p className="lead">{renderInline(content.heroText)}</p>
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
          {schema.dateModified ? (
            <p className="doc-modified">
              {s.lastUpdated} <time dateTime={schema.dateModified}>{schema.dateModified}</time>
            </p>
          ) : null}
        </header>
        {sections.map((section) => {
          const items = section.items ?? [];
          return (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
              <h2 id={`${section.id}-t`} className="section-h2">
                {section.title}
              </h2>
              {cardSections.includes(section.id) && items.length ? (
                <>
                  {section.body ? <p className="lead">{renderInline(section.body)}</p> : null}
                  <ItemCards items={items} />
                </>
              ) : (
                paragraphs(section.body).map((para, i) => (
                  <p key={i} className="doc-body">{renderInline(para)}</p>
                ))
              )}
            </section>
          );
        })}
        {faq.length ? (
          <section id="faq" aria-labelledby="faq-t">
            <h2 id="faq-t" className="section-h2">
              Questions
            </h2>
            <div className="ss-faq">
              {faq.map((entry) => (
                <details key={entry.question} className="ss-faq-item">
                  <summary>{entry.question}</summary>
                  <p>{renderInline(entry.answer)}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
        <p className="doc-body">
          Related pages:{" "}
          <a className="text-link" href="/artists/">
            Guess the song by artist
          </a>
          {" · "}
          <a className="text-link" href="/strategy/">
            Pro strategy: when to guess, when to wait
          </a>
        </p>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
