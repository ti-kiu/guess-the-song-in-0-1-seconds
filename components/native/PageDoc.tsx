import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { renderInline } from "@/lib/md";

type DocItem = { title?: string; body?: string };
type DocTable = {
  columns?: string[];
  caption?: string;
  lastCheckedAt?: string;
  rows?: { cells?: string[]; recordKey?: string }[];
};
type DocSection = {
  id: string;
  title: string;
  body?: string;
  items?: DocItem[];
  steps?: DocItem[];
  table?: DocTable;
};

/** A legal document's table: straight render when the cells match the columns,
 * with a leading subject column only when the copy carries one. */
function DocTable({ table }: { table: DocTable }) {
  const cols = table.columns ?? [];
  const rows = table.rows ?? [];
  const labelCol = rows.length > 0 && (rows[0].cells?.length ?? 0) === cols.length + 1;
  return (
    <div className="doc-table-wrap">
      <div className="ss-scroll">
        <table className="ss-table">
          <thead>
            <tr>
              {labelCol ? (
                <th scope="col">
                  <span className="sr-only">Item</span>
                </th>
              ) : null}
              {cols.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.recordKey ?? i}>
                {(row.cells ?? []).map((cell, j) =>
                  labelCol && j === 0 ? (
                    <th key={j} scope="row">
                      {cell}
                    </th>
                  ) : (
                    <td key={j}>{renderInline(cell)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.caption || table.lastCheckedAt ? (
        <p className="doc-table-note">
          {table.caption}
          {table.lastCheckedAt ? (
            <time className="doc-table-date" dateTime={table.lastCheckedAt}>
              {table.lastCheckedAt}
            </time>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

/** The legal pages (privacy, terms, cookies, refund) share this document layout:
 * the approved copy as a quiet reading column in the site's system, one h1, the
 * hero text, then the sections in the content's order. */
export default async function PageDoc({ contentKey, activePath }: { contentKey: string; activePath: string }) {
  const content = await loadPageContent(contentKey);
  const s = uiStringsFor(siteConfig.language);
  const schema = (content.schema ?? {}) as { dateModified?: string };
  const sections = (content.sections ?? []) as unknown as DocSection[];
  const faq = (content.faq ?? []) as { question: string; answer: string }[];
  const ctas = (content.ctas ?? []) as { label: string; href: string; primary?: boolean }[];
  const tableDate = sections.find((sec) => sec.table?.lastCheckedAt)?.table?.lastCheckedAt;
  const modified = schema.dateModified ?? tableDate;

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell doc-main wrap">
        <header className="doc-head">
          <h1 className="doc-title">{content.h1}</h1>
          <p className="lead">{renderInline(content.heroText)}</p>
          {modified ? (
            <p className="doc-modified">
              {s.lastUpdated} <time dateTime={modified}>{modified}</time>
            </p>
          ) : null}
        </header>
        <article className="doc-article">
        {sections.map((sec) => (
          <section key={sec.id} id={sec.id} className="doc-section" aria-labelledby={`${sec.id}-t`}>
            <h2 id={`${sec.id}-t`} className="doc-h2">
              {sec.title}
            </h2>
            {sec.body ? <p className="doc-body">{renderInline(sec.body)}</p> : null}
            {sec.steps?.length ? (
              <ol className="steps doc-steps">
                {sec.steps.map((st, i) => (
                  <li key={i}>
                    <span>
                      {st.title ? <strong className="step-title">{st.title}</strong> : null}
                      {st.body ? <span className="doc-step-body"> {renderInline(st.body)}</span> : null}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
            {sec.items?.length ? (
              <div className="doc-items">
                {sec.items.map((it, i) => (
                  <div key={i} className="doc-item">
                    {it.title ? <h3 className="doc-h3">{it.title}</h3> : null}
                    {it.body ? <p className="doc-body">{renderInline(it.body)}</p> : null}
                  </div>
                ))}
              </div>
            ) : null}
            {sec.table ? <DocTable table={sec.table} /> : null}
          </section>
        ))}
        {faq.length ? (
          <section id="faq" className="doc-section" aria-labelledby="doc-faq-t">
            <h2 id="doc-faq-t" className="doc-h2">
              FAQ
            </h2>
            <div className="ss-faq">
              {faq.map((entry) => (
                <details key={entry.question} className="ss-faq-item">
                  <summary>{entry.question}</summary>
                  <p className="doc-body">{renderInline(entry.answer)}</p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
        {ctas.length ? (
          <div className="closing-actions doc-ctas">
            {ctas.map((c) => (
              <a key={c.href} className={c.primary === false ? "btn btn-secondary" : "btn btn-primary"} href={c.href}>
                {c.label}
              </a>
            ))}
          </div>
        ) : null}
        </article>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
