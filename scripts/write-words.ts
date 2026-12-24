/**
 * `npm run words`: write `translations/index.json` (the folder Adminium reads, format `adminium-translations/1`)
 * and re-write every part's files in the kit's one format, from the folder itself. `--check` writes nothing and fails
 * when the folder is not what this writes (`words.test.ts` runs the same check, from `words-folder.ts`).
 */
import { drift, writeFolder } from "@adminiumjs/app-kit/words";

import { files, root } from "./words-folder.ts";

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
