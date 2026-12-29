import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import { Closing, Section } from "@/components/Layout";
import GuessSongTool from "./GuessSongTool";
import { SectionBody } from "./SectionBody";
import type { NativeRouteProps } from "./registry";
import type { PageSection } from "@/lib/content";
import type { PoolId } from "@/lib/guess-song";

type SectionData = PageSection & { id: string; title: string };
type FaqEntry = { question: string; answer: string };

// The genre lane pages (/play/kpop/, /play/rap/): the same game as the home
// page, focused on one pool. The tool opens in practice mode (its required
// search field stays mounted) and the lane run starts from the pool chip.
const LANE_POOLS: Record<string, PoolId> = {
  "/play/kpop/": "kpop",
  "/play/rap/": "rap",
};

export default function GenrePage({ route, content, config }: NativeRouteProps) {
  const s = uiStringsFor(config.language);
  const pool = LANE_POOLS[route.path] ?? "mix";
  const sections = (content.sections ?? []) as SectionData[];
  const faq = (content.faq ?? []) as FaqEntry[];
  const closing = (content as typeof content & { closing?: { title: string; line?: string } }).closing;
  const schema = (content.schema ?? {}) as { dateModified?: string };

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

        {closing ? (
          <Closing
            id="closing"
            title={closing.title}
            line={closing.line ? renderInline(closing.line) : undefined}
            action={<a className="btn btn-primary" href="#tool">{s.checkReady}</a>}
          />
        ) : null}

        <AdSlot label="Advertisement" />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
