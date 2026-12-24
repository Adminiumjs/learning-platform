/**
 * The eight languages (T17): every language carries every English key of every part, with the same holes; no key
 * equals its English unless it is a name or a code; the folder is what `npm run words` writes; and, where an engine
 * checkout is at hand, Adminium's own folder reader takes it.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

import { checkTranslationsFolder, drift, engineRoot, loadFolderReader } from "@adminiumjs/app-kit/words";
import { describe, expect, it } from "vitest";

import { files } from "../../scripts/words-folder.ts";
import { MAIL_WORDS } from "../manifest/mail-words/index.ts";
import { LANGUAGES } from "./locale.ts";
import { EN, MESSAGES, PARTS, PARTS_BY_LANGUAGE } from "./messages.ts";

const root = join(__dirname, "..", "..");
const holes = (s: string) => [...s.matchAll(/\{[A-Za-z_][A-Za-z0-9_]*\}/g)].map((m) => m[0]).sort();

describe("the eight languages", () => {
  it("has every language's words", () => {
    expect(Object.keys(MESSAGES).sort()).toEqual([...LANGUAGES].sort());
    expect(Object.keys(MAIL_WORDS).sort()).toEqual([...LANGUAGES].sort());
  });
  for (const [tag, parts] of Object.entries(PARTS_BY_LANGUAGE)) {
    it(`${tag}: every key of every part, and the English's holes`, () => {
      for (const [part, en] of Object.entries(PARTS)) {
        const words = parts[part as keyof typeof PARTS];
        expect(Object.keys(words), `${tag} ${part}`).toEqual(Object.keys(en));
        const off = Object.entries(en as Record<string, string>).filter(([k, v]) => holes(words[k] ?? "").join() !== holes(v).join() || (words[k] ?? "").trim() === "");
        expect(off.map(([k]) => k), `${tag} ${part}`).toEqual([]);
      }
    });
    it(`${tag}: at most a few words left as the English (names, codes)`, () => {
      const same = Object.entries(EN).filter(([k, v]) => MESSAGES[tag]![k] === v && /[a-z]{4,}/.test(v));
      expect(same.length / Object.keys(EN).length, same.slice(0, 20).map(([k]) => k).join(", ")).toBeLessThan(0.04);
    });
  }
  it("translations/ is what `npm run words` writes", () => {
    expect(drift(root, files)).toEqual([]);
  });
  const engine = engineRoot(root, process.env);
  // The reader is the server's own file: it loads only where the server's packages are installed. `ci.yml` builds the
  // product's validator alone (no `@adminium/i18n` beside the server), `contract.yml` the whole server, which runs it.
  const serverInstalled = engine !== null && existsSync(join(engine, "apps", "server", "node_modules", "@adminium", "i18n"));
  it.skipIf(!serverInstalled)("Adminium's folder reader takes the folder", async () => {
    const reader = await loadFolderReader(engine!);
    const check = await checkTranslationsFolder(root, reader);
    expect(check.said).toEqual([]);
  });
});
