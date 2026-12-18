/**
 * `manifest.json` is written from `src/manifest/` (`npm run manifest`), and
 * this keeps the two from drifting: an edit to a module that was not written
 * out, or a hand edit to the file, fails here with the fix named.
 *
 * Since T17 every label is in the eight languages: the file is
 * `manifestText()`, which refuses an untranslated label (`npm run manifest`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { manifestText } from "./build.ts";

const FILE = join(__dirname, "..", "..", "manifest.json");

describe("manifest.json is what src/manifest/ writes", () => {
  it("is byte for byte what the modules write, every label translated — run `npm run manifest` after changing them", () => {
    expect(readFileSync(FILE, "utf8") === manifestText()).toBe(true);
  });
});
