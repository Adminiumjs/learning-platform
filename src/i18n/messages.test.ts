import { describe, expect, it } from "vitest";

import { fill, translator } from "./index.tsx";
import { PARTS } from "./messages.ts";

describe("the words", () => {
  it("each key sits in one part only (shared, customer, staff)", () => {
    const seen = new Map<string, string>();
    for (const [part, words] of Object.entries(PARTS))
      for (const key of Object.keys(words)) {
        expect(seen.get(key), `${key} is in ${seen.get(key) ?? ""} and ${part}`).toBeUndefined();
        seen.set(key, part);
      }
  });
  it("no word is empty", () => {
    for (const words of Object.values(PARTS)) for (const [k, v] of Object.entries(words)) expect(v.trim(), k).not.toBe("");
  });
  it("fills holes and leaves unknown ones", () => {
    expect(fill("Tries left: {n}.", { n: 3 })).toBe("Tries left: 3.");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
  it("a language with no words reads English, never a key", () => {
    expect(translator("pt-PT")("signin.title")).toBe("Sign in");
  });
});
