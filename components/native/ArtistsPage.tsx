import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import { Cards } from "@/components/Layout";
import { SectionBody, LeadPoints } from "./SectionBody";
import { artistDirectory } from "@/lib/guess-song";
import type { PageSection } from "@/lib/content";

type Section = PageSection & { id: string; title: string };
type FaqEntry = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

export default async function ArtistsPage() {
  const content = await loadPageContent("artists");
  const sections = (content.sections ?? []) as Section[];
  const howScoring = sections.find((x) => x.id === "how-scoring-works");
  const runShape = sections.find((x) => x.id === "run-shape");
  const directory = sections.find((x) => x.id === "artist-directory");
  const fromHere = sections.find((x) => x.id === "from-here");
  // Sections the page gives a dedicated slot to render in place; any other
  // section in the content file renders here, after the artist grid and
  // before the closing "From here" section.
  const placedIds = ["how-scoring-works", "run-shape", "artist-directory", "from-here"];
  const extraSections = sections.filter((x) => !placedIds.includes(x.id));
  const faq = (content.faq ?? []) as FaqEntry[];
  const ctas = (content.ctas ?? []) as Cta[];
  const schema = (content.schema ?? {}) as { dateModified?: string };
  const s = uiStringsFor(siteConfig.language);
  // Read at build time from the same live iTunes charts the runs draw from,
  // with a fixed fallback so the grid is never empty.
  const artists = await artistDirectory(24);

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell wrap">
        <header>
          <h1>{content.h1}</h1>
          <p className="lead">{renderInline(content.heroText)}</p>
          {content.hint ? <p className="doc-hint">{renderInline(content.hint)}</p> : null}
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
        {howScoring ? (
          <section id={howScoring.id} aria-labelledby={`${howScoring.id}-t`}>
            <h2 id={`${howScoring.id}-t`} className="section-h2">
              {howScoring.title}
            </h2>
            <p className="lead">{renderInline(howScoring.body ?? "")}</p>
          </section>
        ) : null}
        {runShape ? (
          <section id={runShape.id} aria-labelledby={`${runShape.id}-t`}>
            <h2 id={`${runShape.id}-t`} className="section-h2">
              {runShape.title}
            </h2>
            {runShape.body ? <LeadPoints body={runShape.body} leadClass="lead" /> : null}
          </section>
        ) : null}
        {directory ? (
          <section id={directory.id} aria-labelledby={`${directory.id}-t`}>
            <h2 id={`${directory.id}-t`} className="section-h2">
              {directory.title}
            </h2>
            <p className="lead">{renderInline(directory.body ?? "")}</p>
            <Cards>
              {artists.map((name) => (
                <a
                  key={name}
                  className="mini-card artist-card"
                  href={`/?artist=${encodeURIComponent(name)}`}
                >
                  <span className="step-title">{name}</span>
                </a>
              ))}
            </Cards>
          </section>
        ) : null}
        {extraSections.map((extra) => (
          <section key={extra.id} id={extra.id} aria-labelledby={`${extra.id}-t`}>
            <h2 id={`${extra.id}-t`} className="section-h2">{extra.title}</h2>
            <SectionBody section={extra} leadClass="lead" bodyClass="doc-body" />
          </section>
        ))}
        {fromHere ? (
          <section id={fromHere.id} aria-labelledby={`${fromHere.id}-t`}>
            <h2 id={`${fromHere.id}-t`} className="section-h2">
              {fromHere.title}
            </h2>
            <p className="lead">{renderInline(fromHere.body ?? "")}</p>
          </section>
        ) : null}
        <p className="doc-body">
          Related pages:{" "}
          <a className="text-link" href="/strategy/">
            Pro strategy: when to guess, when to wait
          </a>
        </p>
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
        {/* Monetization is AdSense (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
        <AdSlot label="Advertisement" />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
