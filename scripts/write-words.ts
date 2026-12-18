/**
 * `npm run words`: write `translations/index.json` (the folder Adminium reads, format `adminium-translations/1`)
 * and re-write every part's files in the kit's one format, from the folder itself. `--check` writes nothing and fails
 * when the folder is not what this writes (`words.test.ts` runs the same check).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { drift, folderFiles, LANGUAGES, PARTS, writeFolder, type Words } from "@adminiumjs/app-kit/words";

const root = join(import.meta.dirname, "..");
/** Every part's words in every language, read from the files (the index is what this writes). */
const words: Words = Object.fromEntries(
  PARTS.map((part) => [part, Object.fromEntries(LANGUAGES.flatMap((tag) => {
    const file = join(root, "translations", part, `${tag}.json`);
    return existsSync(file) ? [[tag, JSON.parse(readFileSync(file, "utf8")) as Record<string, string>]] : [];
  }))]),
);
export const files = folderFiles(words, { plural: "pipe" });
if (process.argv.includes("--check")) {
  const behind = drift(root, files);
  if (behind.length > 0) {
    console.error(`translations/ is not what \`npm run words\` writes:\n  ${behind.join("\n  ")}`);
    process.exit(1);
  }
  console.info("translations/ is in order.");
} else {
  writeFolder(root, files);
  console.info("translations/ written.");
}
