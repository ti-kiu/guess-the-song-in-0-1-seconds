import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import CheckoutNotice from "./CheckoutNotice";
import BuyAdfree from "./BuyAdfree";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";

// The one plan for sale: its tier id in PLAN_LIMITS and its checkout link.
const ADFREE_PLAN = "adfree";

type PlanItem = { title: string; body: string };
type PlanTable = {
  caption: string;
  columns: string[];
  rows: { cells: string[] }[];
  lastCheckedAt?: string;
};
type Section = PageSection & {
  id: string;
  title: string;
  items?: PlanItem[];
  table?: PlanTable;
};
type FaqEntry = { question: string; answer: string };
type Cta = { label: string; href: string; primary?: boolean };

// A plan body opens "$6.99 · one-time purchase. <feature sentences>" — set as
// a card: the charge-today figure large, the first phrase as its period line,
// the rest as the feature list. Every word of the body is rendered; the
// separators are the typesetting.
function planParts(body: string) {
  const sep = body.indexOf(" · ");
  const price = sep === -1 ? body : body.slice(0, sep);
  const rest = sep === -1 ? "" : body.slice(sep + 3);
  const end = rest.indexOf(". ");
  const sub = (end === -1 ? rest : rest.slice(0, end + 1)).replace(/\.$/, "");
  const featureText = end === -1 ? "" : rest.slice(end + 2);
  const features = featureText ? featureText.split(/(?<=\.)\s+/) : [];
  return { price, sub, features };
}

export default async function PricingPage() {
  const content = await loadPageContent("pricing");
  const sections = (content.sections ?? []) as Section[];
  const plans = sections.find((x) => x.id === "plans");
  const who = sections.find((x) => x.id === "who-plans-are-for");
  const faq = (content.faq ?? []) as FaqEntry[];
  const ctas = (content.ctas ?? []) as Cta[];
  const freeCta = ctas[0];
  const s = uiStringsFor("en");

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell wrap">
        <header className="pricing-head">
          <h1>{content.h1}</h1>
        </header>
        <CheckoutNotice />
        {plans ? (
          <section id="plans" aria-labelledby="plans-t">
            <h2 id="plans-t" className="section-h2">
              {plans.title}
            </h2>
            <div className="plans-grid">
              {(plans.items ?? []).map((item) => {
                const featured = item.title === "Ad-Free";
                const { price, sub, features } = planParts(item.body);
                return (
                  <article key={item.title} className={`plan-card${featured ? " featured" : ""}`}>
                    <div className="plan-name-row">
                      <h3 className="plan-name">{item.title}</h3>
                      {featured && sub ? <span className="plan-badge">{sub}</span> : null}
                    </div>
                    <p className="plan-price">
                      {price}
                      {!featured && sub ? <span className="per">{sub}</span> : null}
                    </p>
                    {features.length ? (
                      <ul className="plan-features">
                        {features.map((f) => (
                          <li key={f}>{f}</li>
                        ))}
                      </ul>
                    ) : null}
                    {featured ? (
                      // Gated on the Worker's payment state: no keys bound → no checkout control.
                      <BuyAdfree label={s.offerButton} plan={ADFREE_PLAN} />
                    ) : freeCta ? (
                      <a className="btn btn-secondary plan-cta" href={freeCta.href}>
                        {freeCta.label}
                      </a>
                    ) : null}
                  </article>
                );
              })}
            </div>
            {plans.table ? (
              <figure className="plan-table">
                <div className="ss-scroll">
                  <table>
                    <caption>{plans.table.caption}</caption>
                    <thead>
                      <tr>
                        {plans.table.columns.map((c) => (
                          <th key={c} scope="col">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {plans.table.rows.map((row) => (
                        <tr key={row.cells[0]}>
                          {row.cells.map((cell, ci) =>
                            ci === 0 ? (
                              <th key={ci} scope="row">
                                {cell}
                              </th>
                            ) : (
                              <td key={ci}>{cell}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {plans.table.lastCheckedAt ? (
                  <figcaption className="doc-table-note">
                    Checked{" "}
                    <time dateTime={plans.table.lastCheckedAt} className="doc-table-date">
                      {plans.table.lastCheckedAt}
                    </time>
                  </figcaption>
                ) : null}
              </figure>
            ) : null}
          </section>
        ) : null}
        {who ? (
          <section id={who.id} aria-labelledby={`${who.id}-t`}>
            <h2 id={`${who.id}-t`} className="section-h2">
              {who.title}
            </h2>
            {who.body ? <p className="doc-body">{renderInline(who.body)}</p> : null}
          </section>
        ) : null}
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
        {/* Ad-funded site (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
        <AdSlot label="Advertisement" />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
