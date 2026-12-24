/**
 * What the law or the tax office may ask of a school in its own country, and what the app chose: `points.json`, one line
 * for each, in the eight languages. NO LAWYER OR TAX ADVISER HAS READ THEM: the school takes them to its own. The
 * manifest carries them (`points`), and Adminium shows them, keeps who checked which, and opens one again when it changes.
 *
 * `key` is never used again for another matter, and `rev` goes up when a point's words or the app's choice change. `where`
 * says what the point is about: `legal:<kind>` one of the school's own legal texts, `words:<part>:<key>` words of the app
 * (`customer` is the student's side), `email:<template>` an e-mail, `setting:<table>.<column>` something the school sets.
 */
import FILE from "./points.json" with { type: "json" };

/** As the manifest says them: with the app's public repository, and the setting that names the school's country. */
export const POINTS_BLOCK = FILE;
export const POINTS = FILE.list;
