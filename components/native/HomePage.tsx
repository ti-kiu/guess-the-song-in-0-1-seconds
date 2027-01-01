import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { Cards, Points } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderInline } from "@/lib/md";
import { imageDerivatives } from "@/lib/images";
import GuessSongTool from "./GuessSongTool";
import { SectionBody } from "./SectionBody";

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
  const sections = content.sections ?? [];
  const cta = content.ctas?.[0];
  const howItWorks = sections.find((x) => x.id === "how-it-works");
  const steps = (howItWorks?.steps ?? []).map((st) => ({ title: st.title, body: st.body }));
  const disc = imageDerivatives("/images/blip-disc.png");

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
            {cta ? (
              <p className="band-cta-row">
                <a className="band-cta" href={cta.href}>{cta.label}</a>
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
            if (section.id === "how-it-works") {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <div className="steps-row">
                    <Points items={steps} ordered />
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
                  </div>
                  <figure className="disc-figure">
                    {disc ? (
                      <picture>
                        {disc.sources.map((source) => (
                          <source key={source.type} type={source.type} srcSet={source.srcSet} sizes="280px" />
                        ))}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/images/blip-disc.png"
                          width={disc.width}
                          height={disc.height}
                          alt="Abstract black play disc with a thin magenta tick at its rim marking a one-tenth slice"
                          loading="lazy"
                        />
                      </picture>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src="/images/blip-disc.png"
                        width={1200}
                        height={1200}
                        alt="Abstract black play disc with a thin magenta tick at its rim marking a one-tenth slice"
                        loading="lazy"
                      />
                    )}
                    <figcaption>One tenth of a second, drawn as the tick on the disc: the whole clip you hear first.</figcaption>
                  </figure>
                </section>
              );
            }
            if (section.id === "modes") {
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
                </section>
              );
            }
            if (section.id === "closing") {
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`} className="closing-block">
                  <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                  <p className="section-lead">{renderInline(section.body)}</p>
                  <a className="btn btn-primary closing-action" href="#tool">{s.closingAction}</a>
                </section>
              );
            }
            if (section.id === "faq") {
              return (
                <section key={section.id} id="faq" aria-labelledby="faq-t">
                  <h2 id="faq-t" className="section-title">{section.title}</h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <div className="ss-faq">
                    {(content.faq ?? []).map((entry) => (
                      <details key={entry.question} className="ss-faq-item">
                        <summary>{entry.question}</summary>
                        <p>{renderInline(entry.answer)}</p>
                      </details>
                    ))}
                  </div>
                </section>
              );
            }
            return (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                <h2 id={`${section.id}-t`} className="section-title">{section.title}</h2>
                <SectionBody section={section} leadClass="section-lead" bodyClass="doc-body" />
              </section>
            );
          })}
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
