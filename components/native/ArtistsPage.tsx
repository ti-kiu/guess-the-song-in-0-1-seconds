import { loadPageContent } from "@/lib/content-loader";
import { siteConfig } from "@/lib/site-config";
import { renderInline } from "@/lib/md";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import AdSlot from "@/components/site/AdSlot";
import PoolTable, { type PoolRow } from "./PoolTable";
import type { PageSection } from "@/lib/content";

type Section = PageSection & {
  id: string;
  title: string;
  items?: { title: string; body: string }[];
  table?: {
    caption?: string;
    columns?: string[];
    rows?: { cells: string[]; sourceUrl?: string }[];
  } | null;
};

/** Artist rows link the artist's own static page (/artists/<slug>/); the
 *  Hip-Hop genre row keeps its rap mode link. */
function artistSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function rowHref(cells: string[]): string | undefined {
  const kind = (cells[2] ?? "").toLowerCase();
  const name = cells[0] ?? "";
  if (kind === "artist") return `/artists/${artistSlug(name)}/`;
  if (kind === "genre" && /hip-?hop/i.test(name)) return "/play/rap/";
  return undefined;
}

export default async function ArtistsPage() {
  const content = await loadPageContent("artists");
  const sections = (content.sections ?? []) as Section[];
  const s = uiStringsFor(siteConfig.language);

  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main" className="page-shell">
        <div className="ss-container home-flow">
          <header>
            <h1 className="text-display">{content.h1}</h1>
          </header>
          {sections.map((section) => {
            const table = section.table;
            if (table?.rows?.length) {
              const rows: PoolRow[] = table.rows.map((row) => ({
                cells: row.cells,
                href: rowHref(row.cells),
              }));
              return (
                <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                  <h2 id={`${section.id}-t`} className="section-title">
                    {section.title}
                  </h2>
                  {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                  <PoolTable
                    columns={table.columns ?? []}
                    rows={rows}
                    caption={table.caption ?? ""}
                    sourceUrl={table.rows[0]?.sourceUrl}
                    strings={{
                      poolSearchLabel: s.poolSearchLabel,
                      poolSearchPlaceholder: s.poolSearchPlaceholder,
                      poolRowsAll: s.poolRowsAll,
                      poolRowsMatch: s.poolRowsMatch,
                      poolNoMatch: s.poolNoMatch,
                    }}
                  />
                </section>
              );
            }
            return (
              <section key={section.id} id={section.id} aria-labelledby={`${section.id}-t`}>
                <h2 id={`${section.id}-t`} className="section-title">
                  {section.title}
                </h2>
                {section.body ? <p className="section-lead">{renderInline(section.body)}</p> : null}
                {section.items?.length ? (
                  <ul className="rules-list">
                    {section.items.map((item) => (
                      <li key={item.title}>
                        <h3>{item.title}</h3>
                        <p>{renderInline(item.body)}</p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}
          {/* Monetization is AdSense (owner decision): the slot stays empty until the owner's NEXT_PUBLIC_ADSENSE_CLIENT is connected. */}
          <AdSlot label="Advertisement" />
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
