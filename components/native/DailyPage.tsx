// The daily challenge page (/daily/): the day's song on the first screen as a
// play card in the home system, then the questions a daily player asks — how
// the pick works, why one attempt, the leaderboard-less honesty of it — the
// closing back to the tool, FAQ, and the free tier's after-body ad slot.
import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import { Closing, Section } from "@/components/Layout";
import DailyTool from "./DailyTool";
import { SectionBody } from "./SectionBody";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "@/lib/content";

type SectionData = PageSection & { id: string; title: string };
type FaqEntry = { question: string; answer: string };

export default function DailyPage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const sections = (content.sections ?? []) as SectionData[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const closing = (content as typeof content & { closing?: { title: string; line?: string } }).closing;
  const schema = (content.schema ?? {}) as { dateModified?: string };

  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <section className="band-tool" id="tool" aria-labelledby="daily-title">
          <div className="ss-container band-inner">
            <h1 id="daily-title" className="band-title">{content.h1}</h1>
            <DailyTool strings={s} />
            {content.hint ? <p className="band-hint">{renderInline(content.hint)}</p> : null}
            <p className="band-lede">{renderInline(content.heroText)}</p>
            {schema.dateModified ? (
              <p className="band-updated">
                {s.lastUpdated} <time dateTime={schema.dateModified}>{schema.dateModified}</time>
              </p>
            ) : null}
          </div>
        </section>

        <div className="ss-container home-flow">
          {sections.map((section) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
              <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
              <SectionBody section={section} leadClass="section-lead" bodyClass="doc-body" />
            </section>
          ))}
        </div>

        <Section id="faq" title="FAQ">
          <div className="ss-faq">
            {faq.map((entry) => (
              <details key={entry.question} className="ss-faq-item">
                <summary>{entry.question}</summary>
                <p>{renderInline(entry.answer)}</p>
              </details>
            ))}
          </div>
        </Section>

        <AdSlot label="Advertisement" />

        {closing ? (
          <Closing
            id="closing"
            title={closing.title}
            line={closing.line ? renderInline(closing.line) : undefined}
            action={<a className="btn btn-primary" href="#tool">{s.playLabel}</a>}
          />
        ) : null}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
