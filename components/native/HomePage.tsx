import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { Points, Cards, Closing, Section } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderInline } from "@/lib/md";
import GuessSongTool from "./GuessSongTool";
import { SectionBody, LeadPoints } from "./SectionBody";

// The scoring figure is drawn from the real rule: 10,000 points at 0.1s,
// −1,000 per whole second unlocked, −500 per wrong guess, floored at 0.
const W = 480;
const H = 120;

function staircasePath(): string {
  const x = (sec: number) => (sec / 30) * W;
  const y = (score: number) => H - (score / 10000) * H;
  const pts: string[] = [`M ${x(0.1).toFixed(1)} ${y(10000).toFixed(1)}`];
  for (let s = 0; s < 30; s++) {
    const here = 10000 - 1000 * s;
    const next = 10000 - 1000 * (s + 1);
    pts.push(`L ${x(s + 1).toFixed(1)} ${y(here).toFixed(1)}`);
    pts.push(`L ${x(s + 1).toFixed(1)} ${y(next).toFixed(1)}`);
  }
  return pts.join(" ");
}

export default async function HomePage() {
  const content = await loadPageContent("home");
  const s = uiStringsFor(siteConfig.language);
  const schema = (content.schema ?? {}) as { dateModified?: string };
  const allSections = content.sections ?? [];
  const pick = (id: string) => allSections.find((x) => x.id === id);
  const howItWorks = pick("how-it-works");
  const scoring = pick("scoring");
  const playNow = pick("play-now");
  const placedIds = ["how-it-works", "scoring", "play-now"];
  // Content sections beyond the dedicated slots render here, in file order,
  // between the scoring block and the page FAQ.
  const extraSections = allSections.filter((x) => !placedIds.includes(x.id));
  const steps = (howItWorks?.steps ?? []).map((st) => ({ title: st.title, body: st.body }));
  const cards = (scoring?.items ?? []).map((it) => ({ title: it.title, body: it.body }));
  const firstCta = content.ctas?.[0];
  const secondCta = content.ctas?.[1];

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <section className="band-tool" id="tool" aria-labelledby="home-title">
          <div className="ss-container band-inner">
            <h1 id="home-title" className="band-title">{content.h1}</h1>
            <GuessSongTool strings={s} />
            {content.hint ? <p className="band-hint">{renderInline(content.hint)}</p> : null}
            <p className="band-lede">{renderInline(content.heroText)}</p>
            {schema.dateModified ? (
              <p className="band-updated">
                {s.lastUpdated} <time dateTime={schema.dateModified}>{schema.dateModified}</time>
              </p>
            ) : null}
          </div>
        </section>

        <div className="ss-container home-flow" id="how-it-works">
          <section aria-labelledby="how-t">
            <h2 id="how-t" className="section-title">{howItWorks?.title}</h2>
            <p className="section-lead">{howItWorks?.body ? renderInline(howItWorks.body) : null}</p>
            <Points items={steps} ordered />
          </section>
          <section id="scoring" aria-labelledby="scoring-t">
            <figure
              className="sliver-figure"
              role="img"
              aria-label="Chart of points kept by the seconds you unlock: the full 10,000 at 0.1 seconds, 1,000 points fewer for each extra whole second, zero at 30 seconds."
            >
              <svg viewBox="0 0 480 150" aria-hidden="true">
                <rect x="0" y="0" width={W} height={H} rx="10" className="fig-face" />
                <path d={`${staircasePath()} L ${W} ${H} L 0 ${H} Z`} className="fig-area" />
                <path d={staircasePath()} fill="none" className="fig-line" />
                <text x="8" y="17" className="fig-label">10,000</text>
                <text x="8" y={H - 8} className="fig-label">0</text>
                <text x="4" y="140" className="fig-axis">0.1s</text>
                <text x={W / 2 - 12} y="140" className="fig-axis">15s</text>
                <text x={W - 28} y="140" className="fig-axis">30s</text>
              </svg>
              <figcaption>Points kept by the seconds you unlock — the full 10,000 is only on the 0.1-second guess.</figcaption>
            </figure>
            <img src="/images/blink-sliver.png" alt="" width={1600} height={120} className="sliver-art" />
            <h2 id="scoring-t" className="section-title">{scoring?.title}</h2>
            {scoring?.body ? <LeadPoints body={scoring.body} leadClass="section-lead" /> : null}
            <Cards>
              {cards.map((c) => (
                <div key={c.title} className="mini-card">
                  <h3>{c.title}</h3>
                  <p>{renderInline(c.body)}</p>
                </div>
              ))}
            </Cards>
          </section>
          {extraSections.map((extra) => (
            <section key={extra.id} id={extra.id} aria-labelledby={`${extra.id}-t`}>
              <h2 id={`${extra.id}-t`} className="section-title">{extra.title}</h2>
              <SectionBody section={extra} leadClass="section-lead" bodyClass="doc-body" />
            </section>
          ))}
        </div>

        <Section id="faq" title="FAQ">
          <div className="ss-faq">
            {(content.faq ?? []).map((entry) => (
              <details key={entry.question} className="ss-faq-item">
                <summary>{entry.question}</summary>
                <p>{renderInline(entry.answer)}</p>
              </details>
            ))}
          </div>
        </Section>

        <Closing
          id="play-now"
          title={playNow?.title}
          line={playNow?.body ? renderInline(playNow.body) : undefined}
          action={
            <>
              {firstCta ? (
                <a className="btn btn-primary" href="#tool">{firstCta.label}</a>
              ) : null}
              {secondCta ? (
                <a className="btn btn-secondary" href={secondCta.href}>{secondCta.label}</a>
              ) : null}
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
