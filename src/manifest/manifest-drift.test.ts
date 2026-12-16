/**
 * `manifest.json` is written from `src/manifest/` (`npm run manifest`), and
 * this keeps the two from drifting: an edit to a module that was not written
 * out, or a hand edit to the file, fails here with the fix named.
 *
 * Until plan 92's T17 brings `translations/`, the file is the DRAFT the
 * modules write (English only, `npm run manifest:draft`); T17 turns this test
 * to `manifestText()`, which refuses an untranslated label.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { buildManifest } from "./build.ts";

const FILE = join(__dirname, "..", "..", "manifest.json");

describe("manifest.json is what src/manifest/ writes", () => {
  it("is byte for byte the modules' draft output — run `npm run manifest:draft` after changing them", () => {
    expect(readFileSync(FILE, "utf8") === `${JSON.stringify(buildManifest(), null, 2)}\n`).toBe(true);
  });
});
