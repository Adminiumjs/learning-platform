/**
 * PLAN 92 T19b, engine-free: E5 Quiz settings and the `?form=` Forms hands back (LA37's frameQuery).
 *
 * The engine appends `?form=<key>` to the app's own staff path, so anyone can send a teacher a link that carries one.
 * The T19a review's rule for the app: treat it as untrusted and never act on it by itself. This reads the screen's
 * source (the repo has no DOM test environment) and asserts that the effect which reads `form` from the address does
 * not link it: the link is the teacher's click. It fails while the screen links on load.
 */
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const SOURCE = readFileSync(new URL("./QuizSettings.tsx", import.meta.url), "utf8");

/** The body of every `useEffect(() => { … })` in the source, by brace matching. */
function effects(source: string): string[] {
  const out: string[] = [];
  let at = source.indexOf("useEffect(");
  while (at !== -1) {
    const open = source.indexOf("{", at);
    let depth = 0;
    let end = open;
    for (; end < source.length; end++) {
      if (source[end] === "{") depth++;
      else if (source[end] === "}" && --depth === 0) break;
    }
    out.push(source.slice(open, end + 1));
    at = source.indexOf("useEffect(", end);
  }
  return out;
}

describe("T19b: a `?form=` in the address is the teacher's to confirm", () => {
  it("no effect that reads `form` from the address links it to the quiz", () => {
    const readers = effects(SOURCE).filter((body) => /get\(\s*["']form["']\s*\)/.test(body));
    expect(readers.length, "control: the screen reads ?form=").toBeGreaterThan(0);
    expect(readers.filter((body) => body.includes("linkForm(")), "an effect links the address's form on load, with no click").toEqual([]);
  });
});
