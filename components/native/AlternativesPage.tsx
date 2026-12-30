import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import type { PageSection } from "@/lib/content";

type AltTable = {
  caption: string;
  columns: string[];
  rows: { cells: string[] }[];
  lastCheckedAt?: string;
};
type AltItem = { title?: string; body?: string };
type Section = PageSection & {
  id: string;
  title: string;
  table?: AltTable;
  items?: AltItem[];
};

export default async function AlternativesPage() {
  const content = await loadPageContent("alternatives");
  const sections = (content.sections ?? []) as Section[];

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell wrap">
        <header className="doc-head">
          <h1>{content.h1}</h1>
          {content.heroText ? <p className="lead">{renderInline(content.heroText)}</p> : null}
        </header>
        {sections.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
            <h2 id={`${section.id}-t`} className="section-h2">
              {section.title}
            </h2>
            {section.body ? <p className="doc-body">{renderInline(section.body)}</p> : null}
            {section.table ? (
              <div className="doc-table-wrap">
                <div className="ss-scroll">
                  <table>
                    <caption>{section.table.caption}</caption>
                    <thead>
                      <tr>
                        {section.table.columns.map((c) => (
                          <th key={c} scope="col">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row) => (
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
              </div>
            ) : null}
            {section.items?.length ? (
              <div className="doc-items">
                {section.items.map((item, i) => (
                  <div key={i} className="doc-item">
                    {item.title ? <strong className="doc-h3">{item.title}</strong> : null}
                    {item.body ? <p className="doc-body">{renderInline(item.body)}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ))}
        {/* Ad-funded site (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
        <AdSlot label="Advertisement" />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
