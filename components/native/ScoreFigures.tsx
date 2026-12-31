/**
 * Figures drawn from the game's own scoring constants (10,000 points per
 * song, 1,000 per whole second unlocked, 500 per wrong guess — the same
 * numbers lib/guess-song.ts computes with). Server-safe: no hooks, no client
 * code, labels arrive as props from the page.
 */

type FigureStrings = { caption: string; ariaLabel: string };

/** Points kept per song as the clip unlocks — the step curve of scoreAt(). */
export function ScoreCurveFigure({ caption, ariaLabel }: FigureStrings) {
  const W = 340;
  const H = 208;
  const L = 48;
  const R = 16;
  const T = 14;
  const B = 32;
  const xMax = 10.4;
  const yMax = 10000;
  const px = (sec: number) => L + ((sec - 0.1) / (xMax - 0.1)) * (W - L - R);
  const py = (pts: number) => T + (1 - pts / yMax) * (H - T - B);
  let d = `M ${px(0.1).toFixed(1)} ${py(10000).toFixed(1)}`;
  for (let i = 0; i < 10; i += 1) {
    d += ` H ${px(i + 1).toFixed(1)} V ${py(10000 - 1000 * (i + 1)).toFixed(1)}`;
  }
  return (
    <figure className="score-figure-box">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        <line className="fig-axis" x1={L} y1={py(10000)} x2={W - R} y2={py(10000)} />
        <line className="fig-axis" x1={L} y1={py(5000)} x2={W - R} y2={py(5000)} />
        <line className="fig-axis" x1={L} y1={py(0)} x2={W - R} y2={py(0)} />
        <text className="fig-label" x={L - 6} y={py(10000) + 4} textAnchor="end">
          10,000
        </text>
        <text className="fig-label" x={L - 6} y={py(5000) + 4} textAnchor="end">
          5,000
        </text>
        <text className="fig-label" x={L - 6} y={py(0) + 4} textAnchor="end">
          0
        </text>
        <text className="fig-label" x={px(0.1)} y={H - 10} textAnchor="middle">
          0.1s
        </text>
        <text className="fig-label" x={px(5)} y={H - 10} textAnchor="middle">
          5s
        </text>
        <text className="fig-label" x={px(10)} y={H - 10} textAnchor="middle">
          10s
        </text>
        <text className="fig-label" x={W - R} y={T + 12} textAnchor="end">
          wrong guess −500
        </text>
        <path className="fig-line" d={d} />
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

const COST_ROWS: { label: string; kept: number; delta?: string }[] = [
  { label: "Start — 0.1-second clip", kept: 10000 },
  { label: "After unlocking +1 second", kept: 9000, delta: "−1,000" },
  { label: "After one wrong guess", kept: 9500, delta: "−500" },
];

/** What one decision costs on a 10,000-point song (kept points per row). */
export function StrategyCostsFigure({ caption, ariaLabel }: FigureStrings) {
  const W = 460;
  const rowH = 26;
  const gap = 18;
  const T = 8;
  const labelW = 206;
  const textW = 62;
  const barX = labelW + 8;
  const barMax = W - barX - textW - 4;
  const H = T + COST_ROWS.length * rowH + (COST_ROWS.length - 1) * gap + 6;
  return (
    <figure className="score-figure-box">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
        {COST_ROWS.map((row, i) => {
          const y = T + i * (rowH + gap);
          const w = Math.max(2, (row.kept / 10000) * barMax);
          return (
            <g key={row.label}>
              <text className="fig-strong" x={labelW} y={y + rowH / 2 + 4} textAnchor="end">
                {row.label}
              </text>
              <rect
                className={i === 0 ? "fig-fill" : "fig-muted-bar"}
                x={barX}
                y={y + 4}
                width={w}
                height={rowH - 10}
                rx={3}
              />
              <text
                className={i === 0 ? "fig-strong" : "fig-label"}
                x={barX + w + 8}
                y={y + rowH / 2 + 4}
              >
                {row.delta ? `${row.kept.toLocaleString("en-US")} ${row.delta}` : row.kept.toLocaleString("en-US")}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
