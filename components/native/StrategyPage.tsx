import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { renderInline } from "@/lib/md";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";

type Section = { id: string; title: string; body?: string };
type Cta = { label: string; href: string; primary?: boolean };

/** Splits a section body on its line breaks into reading paragraphs. */
function paragraphs(body: string | undefined) {
  return (body ?? "").split(/\n+/).filter(Boolean);
}

/**
 * The guide's copy names the site's own pages as bare paths
 * ("/how-to-play/", "/artists/"); link them where they stand without
 * rewriting a word of the approved copy.
 */
const INTERNAL_PATH = /\/(how-to-play|artists)\//g;
function withInternalLinks(para: string) {
  return renderInline(para.replace(INTERNAL_PATH, (match) => `[${match}](${match})`));
}

export default async function StrategyPage() {
  const content = await loadPageContent("strategy");
  const s = uiStringsFor(siteConfig.language);
  const sections = (content.sections ?? []) as Section[];
  const ctas = (content.ctas ?? []) as Cta[];
  const route = siteConfig.routes.find((r) => r.path === "/strategy/");
  const lastModified = route?.lastModified;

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
          {lastModified ? (
            <p className="doc-modified">
              {s.lastUpdated} <time dateTime={lastModified}>{lastModified}</time>
            </p>
          ) : null}
        </header>
        {sections.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
            <h2 id={`${section.id}-t`} className="section-h2">
              {section.title}
            </h2>
            {paragraphs(section.body).map((para, i) => (
              <p key={i} className="doc-body">
                {withInternalLinks(para)}
              </p>
            ))}
          </section>
        ))}
        <p className="doc-body">
          Related pages:{" "}
          <a className="text-link" href="/how-to-play/">
            The rules, start to finish: how to play
          </a>
          {" · "}
          <a className="text-link" href="/artists/">
            Pick your drill artist
          </a>
        </p>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
