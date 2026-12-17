/**
 * The words this app ships, from `translations/<part>/<tag>.json`: `customer`
 * (the school's own pages), `staff` (the staff screens) and `shared` (both),
 * each key in one part only. English only until T17 brings the other seven
 * languages; a word is changed in the folder, never here.
 */
import customerEn from "../../translations/customer/en-US.json" with { type: "json" };
import sharedEn from "../../translations/shared/en-US.json" with { type: "json" };
import staffEn from "../../translations/staff/en-US.json" with { type: "json" };

export const EN = { ...sharedEn, ...customerEn, ...staffEn } as const;
export type MessageKey = keyof typeof EN;

/** Every language's words, flattened: what the runtime looks keys up in and `surface.json` labels from. */
export const MESSAGES: Record<string, Record<string, string>> = { "en-US": EN };

/** The parts, for the check that no key sits in two. */
export const PARTS = { shared: sharedEn, customer: customerEn, staff: staffEn } as const;
