/**
 * What `npm run words` writes, worked out from the folder itself and written by nobody here: `write-words.ts` writes
 * it, `words.test.ts` only compares, so a test run never touches a file other tests are reading.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { folderFiles, LANGUAGES, PARTS, type Words } from "@adminiumjs/app-kit/words";

export const root = join(import.meta.dirname, "..");
/** Every part's words in every language, read from the files (the index is what this writes). */
const words: Words = Object.fromEntries(
  PARTS.map((part) => [part, Object.fromEntries(LANGUAGES.flatMap((tag) => {
    const file = join(root, "translations", part, `${tag}.json`);
    return existsSync(file) ? [[tag, JSON.parse(readFileSync(file, "utf8")) as Record<string, string>]] : [];
  }))]),
);
export const files = folderFiles(words, { plural: "pipe" });
