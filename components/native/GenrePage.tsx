import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import { Cards, Points, Section } from "@/components/Layout";
import GuessSongTool from "./GuessSongTool";
import { SectionBody } from "./SectionBody";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "@/lib/content";
import type { PoolId } from "@/lib/guess-song";

type LaneItem = { title: string; body: string };
type LaneRow = { cells: string[]; sourceUrl?: string };
type LaneSection = {
  id: string;
  title: string;
  body?: string;
  items?: LaneItem[];
  steps?: LaneItem[];
  table?: {
    caption?: string;
    columns: string[];
    rows: LaneRow[];
    lastCheckedAt?: string;
  };
};
type FaqEntry = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

// The genre lane pages (/play/kpop/, /play/rap/): the same game as the home
// page, focused on one pool. The tool opens with the lane's pool selected.
const LANE_POOLS: Record<string, PoolId> = {
  "/play/kpop/": "kpop",
  "/play/rap/": "rap",
};

/** The lane table's source line: its own row citations, stated once. */
function laneSourceNote(rows: LaneRow[], lastCheckedAt?: string) {
  const urls = Array.from(new Set(rows.map((row) => row.sourceUrl).filter(Boolean))) as string[];
  if (!urls.length && !lastCheckedAt) return null;
  return (
    <p className="doc-note">
      Counts read from{" "}
      {urls.map((url, i) => (
        <span key={url}>
          {i > 0 ? ", " : null}
          <a className="text-link" href={url} rel="noopener">
            {new URL(url).hostname}
          </a>
        </span>
      ))}
      {lastCheckedAt ? (
        <>
          {urls.length ? " on " : "Checked "}
          <time dateTime={lastCheckedAt}>{lastCheckedAt}</time>
        </>
      ) : null}
      .
    </p>
  );
}

export default function GenrePage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const pool = LANE_POOLS[route.path] ?? "mix";
  const sections = (content.sections ?? []) as LaneSection[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const ctas = (content.ctas ?? []) as Cta[];
  const schema = (content.schema ?? {}) as { dateModified?: string };
  const primaryCta = ctas[0];
  const secondaryCta = ctas[1];

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <section className="band-tool" id="tool" aria-labelledby="lane-title">
          <div className="ss-container band-inner">
            <h1 id="lane-title" className="band-title">{content.h1}</h1>
            <GuessSongTool strings={s} startPool={pool} />
            {content.hint ? <p className="band-hint">{renderInline(content.hint)}</p> : null}
            <p className="band-lede">{renderInline(content.heroText)}</p>
            {primaryCta ? (
              <p className="band-cta-row">
                <a className="band-cta" href="#tool">{primaryCta.label}</a>
                {secondaryCta ? (
                  <a className="band-cta" href={secondaryCta.href}>{secondaryCta.label}</a>
                ) : null}
              </p>
            ) : null}
            {schema.dateModified ? (
              <p className="band-updated">
                {s.lastUpdated} <time dateTime={schema.dateModified}>{schema.dateModified}</time>
              </p>
            ) : null}
          </div>
        </section>

        <div className="ss-container home-flow">
          {sections.map((section) => {
            if (section.id === "mode-explainer") {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <ul className="rules-list">
                    {(section.items ?? []).map((it) => (
                      <li key={it.title}>
                        <h3>{it.title}</h3>
                        <p>{renderInline(it.body)}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            }
            if (section.id.endsWith("-pool")) {
              const table = section.table;
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <Cards>
                    {(section.items ?? []).map((it) => (
                      <div key={it.title} className="mini-card">
                        <h3>{it.title}</h3>
                        <p>{renderInline(it.body)}</p>
                      </div>
                    ))}
                  </Cards>
                  {table?.rows.length ? (
                    <>
                      <div className="ss-scroll">
                        <table className="ss-table">
                          {table.caption ? <caption>{table.caption}</caption> : null}
                          <thead>
                            <tr>
                              {table.columns.map((c) => (
                                <th key={c} scope="col">{c}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {table.rows.map((row, i) => (
                              <tr key={i}>
                                {row.cells.map((cell, j) =>
                                  j === 0 ? (
                                    <th key={j} scope="row">{renderInline(cell)}</th>
                                  ) : (
                                    <td key={j}>{renderInline(cell)}</td>
                                  )
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {laneSourceNote(table.rows, table.lastCheckedAt)}
                    </>
                  ) : null}
                </section>
              );
            }
            if (section.id.startsWith("daily-")) {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                </section>
              );
            }
            if (section.id === "practice") {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <Points items={section.steps ?? []} ordered />
                </section>
              );
            }
            if (section.id === "closing") {
              return (
                <section
                  key={section.id}
                  id={section.id}
                  className="closing-block"
                  aria-labelledby={`${section.id}-t`}
                >
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <a className="btn btn-primary closing-action" href="#tool">{s.closingAction}</a>
                </section>
              );
            }
            return (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                <SectionBody section={section as unknown as PageSection} leadClass="section-lead" bodyClass="doc-body" />
              </section>
            );
          })}

          <Section id="faq" title={s.faqTitle}>
            <div className="ss-faq">
              {faq.map((entry) => (
                <details key={entry.question} className="ss-faq-item">
                  <summary>{entry.question}</summary>
                  <p>{renderInline(entry.answer)}</p>
                </details>
              ))}
            </div>
          </Section>
        </div>

        {/* Monetization is AdSense (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
        <AdSlot label="Advertisement" />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
