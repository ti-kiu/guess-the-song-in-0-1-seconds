import type { PageSection } from "@/lib/content";
import { renderInline } from "@/lib/md";
import { Cards, Points } from "@/components/Layout";

/** Renders the shared shapes a content section can carry: body paragraphs,
 * mini cards, a scrolling table and its own FAQ items. Used by the pages that
 * render content-file sections beyond their dedicated slots. */
export function SectionBody({
  section,
  leadClass,
  bodyClass,
}: {
  section: PageSection;
  leadClass: string;
  bodyClass: string;
}) {
  const paras = (section.body ?? "").split(/\n\n+/).filter(Boolean);
  return (
    <>
      {paras.map((para, i) => (
        <p key={i} className={i === 0 ? leadClass : bodyClass}>
          {renderInline(para)}
        </p>
      ))}
      {section.items?.length ? (
        <Cards>
          {section.items.map((it) => (
            <div key={it.title} className="mini-card">
              <h3>{it.title}</h3>
              <p>{renderInline(it.body)}</p>
            </div>
          ))}
        </Cards>
      ) : null}
      {section.table?.rows.length ? (
        <div className="ss-scroll">
          <table className="ss-table">
            {section.table.caption ? <caption>{section.table.caption}</caption> : null}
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
              {section.table.rows.map((row, i) => (
                <tr key={i}>
                  {row.cells.map((cell, j) =>
                    j === 0 ? (
                      <th key={j} scope="row">{renderInline(cell)}</th>
                    ) : (
                      <td key={j}>{renderInline(cell)}</td>
                    )
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {section.faqs?.length ? (
        <div className="ss-faq">
          {section.faqs.map((f) => (
            <details key={f.question} className="ss-faq-item">
              <summary>{f.question}</summary>
              <p>{renderInline(f.answer)}</p>
            </details>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** A long body split at "\n\n" into its lead line and the rest as the kit's
 * bullet list, so a visitor can scan it. Every sentence stays, only the shape
 * changes. */
export function LeadPoints({ body, leadClass }: { body: string; leadClass: string }) {
  const paras = body.split(/\n\n+/).filter(Boolean);
  if (!paras.length) return null;
  return (
    <>
      <p className={leadClass}>{renderInline(paras[0])}</p>
      {paras.length > 1 ? (
        <Points items={paras.slice(1).map((text, i) => ({ key: String(i), text: renderInline(text) }))} />
      ) : null}
    </>
  );
}

