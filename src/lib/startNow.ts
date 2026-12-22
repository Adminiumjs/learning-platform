/**
 * The two start-now lines (D13), placed from the legal kit and never worded by the app: a service's and any membership's
 * (§ 356(4) BGB, `EARLY_START_REQUEST`), and digital content's, for a recorded course bought at once or in parts (§ 356(5) BGB, `EARLY_ACCESS_DIGITAL`, legal kit 0.4.0-rc.18). The
 * kit's lines are in its eight languages; a language it does not ship reads the English.
 *
 * Until the app's pin reaches the kit that carries the digital line (rc.18, not on npm when T17 was built), the app's
 * own draft stands in for it, read from the kit the moment it has one: `digitalFromKit` says which.
 */
import * as kit from "@adminiumjs/legal-kit";

type Eight = Readonly<Record<string, string>>;
const SERVICE: Eight = kit.EARLY_START_REQUEST;
const DIGITAL: Eight | undefined = (kit as unknown as { EARLY_ACCESS_DIGITAL?: Eight }).EARLY_ACCESS_DIGITAL;

/** Whether the digital line is the kit's (true from the rc.18 pin on). */
export const digitalFromKit = DIGITAL !== undefined;

const pick = (lines: Eight, locale: string): string => lines[locale] ?? lines["en-US"]!;

/** The service's line, in the reader's language. */
export const serviceStartLine = (locale: string): string => pick(SERVICE, locale);

/** The digital content's line, or null while the app's pin has no such line (the screen then shows its own draft). */
export const digitalStartLine = (locale: string): string | null => (DIGITAL === undefined ? null : pick(DIGITAL, locale));
