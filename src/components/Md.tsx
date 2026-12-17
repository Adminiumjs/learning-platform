/**
 * A school's own text (a course's description, markdown): headings split it
 * into sections, `- ` lines are a list, the rest paragraphs. Text only: no
 * HTML, links or images are drawn from it, so nothing typed in the back
 * office can run on the school's pages.
 */
import type { ReactNode } from "react";

import { Icon } from "./ui.tsx";

export interface MdSection {
  title: string | null;
  blocks: ({ kind: "p"; text: string } | { kind: "ul"; items: string[] })[];
}

/** Strip the inline marks a plain renderer would show as stars and brackets. */
const plain = (s: string) => s.replace(/\*\*([^*]+)\*\*|\*([^*]+)\*|_([^_]+)_|`([^`]+)`/g, (_m, a, b, c, d) => a ?? b ?? c ?? d).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");

export function mdSections(text: string | null): MdSection[] {
  if (text === null || text.trim() === "") return [];
  const out: MdSection[] = [];
  let cur: MdSection = { title: null, blocks: [] };
  let para: string[] = [];
  const flushPara = () => {
    if (para.length > 0) cur.blocks.push({ kind: "p", text: plain(para.join(" ")) });
    para = [];
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const h = /^#{1,6}\s+(.*)$/.exec(line);
    const li = /^[-*]\s+(.*)$/.exec(line);
    if (h !== null) {
      flushPara();
      if (cur.title !== null || cur.blocks.length > 0) out.push(cur);
      cur = { title: plain(h[1]!), blocks: [] };
    } else if (li !== null) {
      flushPara();
      const last = cur.blocks.at(-1);
      if (last?.kind === "ul") last.items.push(plain(li[1]!));
      else cur.blocks.push({ kind: "ul", items: [plain(li[1]!)] });
    } else if (line === "") flushPara();
    else para.push(line);
  }
  flushPara();
  if (cur.title !== null || cur.blocks.length > 0) out.push(cur);
  return out;
}

export function MdBlocks({ section }: { section: MdSection }): ReactNode {
  return (
    <div className="md col" style={{ gap: 8 }}>
      {section.blocks.map((b, i) =>
        b.kind === "p" ? (
          <p key={i} className="sub">
            {b.text}
          </p>
        ) : (
          <ul key={i}>
            {b.items.map((it, j) => (
              <li key={j}>
                <Icon name="check" size={16} style={{ color: "var(--pos)", marginTop: 2 }} />
                <span>{it}</span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  );
}
