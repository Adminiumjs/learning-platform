/**
 * P8 E: the looks keep every text pair at WCAG 2.2 AA in each theme, as the comps measured them (41 of 41), and the
 * owner's accent is held to AA before a page wears it.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { schoolOf } from "../data/schoolRow.ts";
import { accentReads, contrast, heldAccent } from "../lib/accent.ts";

const css = readFileSync(join(__dirname, "looks.css"), "utf8");
const block = (selector: string): Record<string, string> => {
  const at = css.indexOf(`${selector} {`);
  const body = css.slice(at, css.indexOf("}", at));
  return Object.fromEntries([...body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!.toLowerCase()]));
};

/** The pairs a look is held to: each text on each ground, the accent's words on it, the accent as words. */
const PAIRS: [string, string, number][] = [
  ...["fg", "fg-muted", "fg-subtle"].flatMap((fg) => ["bg", "surface", "surface-2", "surface-3"].map((bg) => [fg, bg, 4.5] as [string, string, number])),
  ["accent-fg", "accent", 4.5],
  ["accent", "surface", 4.5],
  ["accent", "bg", 4.5],
  ["accent-2-fg", "accent-2", 4.5],
  ["border-control", "surface", 3],
  ...["pos", "warn", "danger", "info"].map((tone) => [tone, "surface", 4.5] as [string, string, number]),
];

describe("the looks (P8 E)", () => {
  for (const look of ["soft", "editorial"]) {
    for (const theme of ["light", "dark"] as const) {
      it(`${look}, ${theme}: every pair reads`, () => {
        const light = block(`.lp[data-skin="${look}"]`);
        const t = theme === "light" ? light : { ...light, ...block(`.lp[data-skin="${look}"][data-theme="dark"]`) };
        const low = PAIRS.filter(([a, b, need]) => contrast(t[a]!, t[b]!) < need).map(([a, b]) => `${a} on ${b}: ${contrast(t[a]!, t[b]!).toFixed(2)}`);
        expect(low).toEqual([]);
      });
    }
  }
});

describe("the owner's accent (P8 F)", () => {
  it("is worn only when it reads on white and on the lightest ground", () => {
    expect(heldAccent("#0F766E")).toBe("#0f766e");
    expect(accentReads("#14b8a6")).toBe(false);
    expect(heldAccent("#14b8a6")).toBeNull();
    expect(heldAccent("teal")).toBeNull();
    expect(heldAccent(null)).toBeNull();
  });
  it("reaches the school as the page reads it, with the look and the announcement", () => {
    const s = schoolOf({ school_name: "Tessera Languages", look: "soft", accent: "#a83c62", announcement: "Term 2 enrolment is open." });
    expect([s.look, s.accent, s.announcement]).toEqual(["soft", "#a83c62", "Term 2 enrolment is open."]);
    expect(schoolOf({ look: "neon" }).look).toBe("classroom");
  });
});
