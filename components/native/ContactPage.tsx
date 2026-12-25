import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderInline } from "@/lib/md";
import ContactForm from "./ContactForm";
import GuessSongTool from "./GuessSongTool";

type DocSection = {
  id: string;
  title: string;
  body?: string;
  items?: { title?: string; body?: string }[];
};

export default async function ContactPage() {
  const content = await loadPageContent("contact");
  const s = uiStringsFor(siteConfig.language);
  const sections = (content.sections ?? []) as unknown as DocSection[];
  const whatToWrite = sections.find((x) => x.id === "what-to-write");
  const notOurJob = sections.find((x) => x.id === "not-our-job");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell wrap">
        <header>
          <h1>{content.h1}</h1>
          <p className="lead">{renderInline(content.heroText)}</p>
        </header>
        <div className="split-row contact-row">
          <ContactForm strings={s} />
          <aside className="contact-side" id="what-to-write">
            <h2 className="doc-h2">{whatToWrite?.title}</h2>
            {whatToWrite?.body ? <p className="doc-body">{renderInline(whatToWrite.body)}</p> : null}
            <ul className="mini-cards">
              {(whatToWrite?.items ?? []).map((it, i) => (
                <li key={i} className="mini-card">
                  <strong className="step-title">{it.title}</strong>
                  {it.body ? <p>{renderInline(it.body)}</p> : null}
                </li>
              ))}
            </ul>
          </aside>
        </div>
        {notOurJob ? (
          <section id="not-our-job" className="prose" aria-labelledby="noj-t">
            <h2 id="noj-t" className="doc-h2">
              {notOurJob.title}
            </h2>
            {notOurJob.body ? <p className="doc-body">{renderInline(notOurJob.body)}</p> : null}
          </section>
        ) : null}
      </main>
      <section className="band-tool contact-band" aria-labelledby="contact-tool-t">
        <div className="wrap">
          <h2 id="contact-tool-t" className="band-title">
            {s.toolBandTitle}
          </h2>
          <GuessSongTool strings={s} />
        </div>
      </section>
      <SiteFooter config={siteConfig} />
    </>
  );
}
