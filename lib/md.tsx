import type { ReactNode } from "react";

const INLINE_LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Renders the approved copy's inline markdown links ([label](href)) as anchors. */
export function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let last = 0;
  let key = 0;
  INLINE_LINK.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_LINK.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <a key={key++} href={m[2]}>
        {m[1]}
      </a>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
