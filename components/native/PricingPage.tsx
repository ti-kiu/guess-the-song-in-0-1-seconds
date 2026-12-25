import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor, type UiStrings } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderInline } from "@/lib/md";

type PlanItem = { title: string; body: string };
type CompareTable = {
  caption?: string;
  columns?: string[];
  lastCheckedAt?: string;
  rows?: { cells?: string[]; recordKey?: string }[];
};
type Section = { id: string; title: string; body?: string; items?: PlanItem[]; table?: CompareTable };

// The comparison table's copy carries label + Free + Pro cells; the Lifetime
// column is derived from this page's own plans copy, so all three plans the
// thead names compare across.
const LIFETIME_CELLS: Record<string, string> = {
  "plan-price": "$29.99 once",
  "plan-renewal": "never",
  "plan-history": "cloud, 100 years",
  "plan-presets": "60",
};

/** Splits a plan body into its leading price figure and the sentence that
 * follows it, so the card can set the intro figure large. */
function splitPrice(body: string) {
  const m = body.match(/^\$[\d.]+/);
  const rest = m ? body.slice(m[0].length).trimStart() : body;
  const renewal = m ? ((rest.match(/\$[\d.]+/) ?? [])[0] ?? "") : "";
  return { big: m ? m[0] : "", rest, renewal };
}

function PlanCard({ plan, strings, featured }: { plan: PlanItem; strings: UiStrings; featured: boolean }) {
  const { big, rest, renewal } = splitPrice(plan.body);
  const isFree = plan.title === "Free";
  return (
    <div className={featured ? "plan-card featured" : "plan-card"}>
      <div className="plan-name-row">
        <h3 className="plan-name">{plan.title}</h3>
        {featured ? <span className="plan-badge">{strings.recommended}</span> : null}
      </div>
      {big ? (
        <p className="plan-price">
          {big}
          {renewal ? <s className="price-was">{renewal}</s> : null}
        </p>
      ) : null}
      <p className="plan-body">{renderInline(rest)}</p>
      {/* Free-first launch: the paid plans show nothing to buy today
         (owner-accounts.md); the checkout links come with the change that
         turns payments on. */}
      {isFree ? (
        <a className="btn btn-secondary plan-cta" href="/#tool">
          {strings.freeCta}
        </a>
      ) : (
        <p className="soon-line">{strings.comingSoon}</p>
      )}
    </div>
  );
}

export default async function PricingPage() {
  const content = await loadPageContent("pricing");
  const s = uiStringsFor(siteConfig.language);
  const sections = (content.sections ?? []) as unknown as Section[];
  const plans = sections.find((x) => x.id === "plans");
  const comparison = sections.find((x) => x.id === "comparison");
  const faqSection = sections.find((x) => x.id === "faq");
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const table = comparison?.table;

  return (
    <>
      <SiteHeader activePath="/pricing/" />
      <main id="main" className="page-shell wrap">
        <header>
          <h1>{content.h1}</h1>
          <p className="lead">{renderInline(content.heroText)}</p>
        </header>
        {plans ? (
          <section id="plans" aria-labelledby="plans-t">
            <h2 id="plans-t" className="section-h2">
              {plans.title}
            </h2>
            <div className="plans-grid">
              {(plans.items ?? []).map((p) => (
                <PlanCard key={p.title} plan={p} strings={s} featured={p.title === "Pro"} />
              ))}
            </div>
          </section>
        ) : null}
        {comparison && table ? (
          <section id="comparison" aria-labelledby="comparison-t">
            <h2 id="comparison-t" className="section-h2">
              {comparison.title}
            </h2>
            <div className="ss-scroll">
              <table className="ss-table compare-table">
                <thead>
                  <tr>
                    <th scope="col">
                      <span className="sr-only">What differs</span>
                    </th>
                    {(table.columns ?? []).map((c) => (
                      <th key={c} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(table.rows ?? []).map((row, i) => (
                    <tr key={row.recordKey ?? i}>
                      <th scope="row">{row.cells?.[0]}</th>
                      <td>{renderInline(row.cells?.[1] ?? "")}</td>
                      <td>{renderInline(row.cells?.[2] ?? "")}</td>
                      <td>{LIFETIME_CELLS[row.recordKey ?? ""] ?? ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="compare-note">
              {renderInline(table.caption ?? "")}
              {table.lastCheckedAt ? (
                <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
              ) : null}
            </p>
          </section>
        ) : null}
        {faqSection ? (
          <section id="billing-faq" aria-labelledby="billing-faq-t">
            <h2 id="billing-faq-t" className="section-h2">
              {faqSection.title}
            </h2>
            {faqSection.body ? <p className="lead">{renderInline(faqSection.body)}</p> : null}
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
      </main>
      <SiteFooter />
    </>
  );
}
