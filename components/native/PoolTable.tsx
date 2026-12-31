"use client";

import { useMemo, useState } from "react";

export type PoolRow = { cells: string[]; href?: string };

type PoolTableStrings = {
  poolSearchLabel: string;
  poolSearchPlaceholder: string;
  poolRowsAll: string;
  poolRowsMatch: string;
  poolNoMatch: string;
};

type Props = {
  columns: string[];
  rows: PoolRow[];
  caption: string;
  sourceUrl?: string;
  strings: PoolTableStrings;
};

/**
 * The artist directory's one working part: a filter input within thumb reach
 * and the pool table (labelled cards on phones). The caption ships with the
 * copy; the only change here is that the named source becomes a real link.
 */
export default function PoolTable({ columns, rows, caption, sourceUrl, strings }: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () => (q ? rows.filter((row) => row.cells.some((cell) => cell.toLowerCase().includes(q))) : rows),
    [q, rows],
  );
  const countText = q
    ? strings.poolRowsMatch
        .replace("{shown}", String(filtered.length))
        .replace("{total}", String(rows.length))
        .replace("{query}", query.trim())
    : strings.poolRowsAll.replace("{total}", String(rows.length));
  const at = sourceUrl && caption.includes(sourceUrl) ? caption.indexOf(sourceUrl) : -1;

  return (
    <div className="pool-table-block">
      <div className="pool-toolbar">
        <div className="pool-search">
          <label className="field-label" htmlFor="pool-filter">
            {strings.poolSearchLabel}
          </label>
          <input
            id="pool-filter"
            className="field"
            type="search"
            placeholder={strings.poolSearchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
          />
        </div>
        <p className="pool-count" role="status">
          {countText}
        </p>
      </div>
      <div className="pool-table-wrap ss-scroll">
        <table className="pool-table">
          <caption>
            {at >= 0 && sourceUrl ? (
              <>
                {caption.slice(0, at)}
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                  {sourceUrl}
                </a>
                {caption.slice(at + sourceUrl.length)}
              </>
            ) : (
              caption
            )}
          </caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <tr key={row.cells.join("|")}>
                {row.cells.map((cell, i) => (
                  <td
                    key={columns[i] ?? i}
                    data-label={columns[i]}
                    className={i === 1 ? "num" : i === 3 ? "tier" : undefined}
                  >
                    {i === 0 && row.href ? (
                      <a className="text-link" href={row.href}>
                        {cell}
                      </a>
                    ) : (
                      cell
                    )}
                  </td>
                ))}
              </tr>
            ))}
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="pool-empty">
                  {strings.poolNoMatch}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
