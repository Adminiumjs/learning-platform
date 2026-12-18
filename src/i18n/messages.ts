/**
 * The words this app ships, from `translations/<part>/<tag>.json`: `customer` (the school's own pages), `staff` (the
 * staff screens) and `shared` (both), each key in one part only, in the eight languages (T17). A word is changed in
 * the folder, never here; `words.test.ts` holds every language to the English's keys and holes.
 */
import customerAr from "../../translations/customer/ar-EG.json" with { type: "json" };
import customerCs from "../../translations/customer/cs-CZ.json" with { type: "json" };
import customerDa from "../../translations/customer/da-DK.json" with { type: "json" };
import customerDe from "../../translations/customer/de-DE.json" with { type: "json" };
import customerEn from "../../translations/customer/en-US.json" with { type: "json" };
import customerFr from "../../translations/customer/fr-FR.json" with { type: "json" };
import customerZhCn from "../../translations/customer/zh-CN.json" with { type: "json" };
import customerZhTw from "../../translations/customer/zh-TW.json" with { type: "json" };
import sharedAr from "../../translations/shared/ar-EG.json" with { type: "json" };
import sharedCs from "../../translations/shared/cs-CZ.json" with { type: "json" };
import sharedDa from "../../translations/shared/da-DK.json" with { type: "json" };
import sharedDe from "../../translations/shared/de-DE.json" with { type: "json" };
import sharedEn from "../../translations/shared/en-US.json" with { type: "json" };
import sharedFr from "../../translations/shared/fr-FR.json" with { type: "json" };
import sharedZhCn from "../../translations/shared/zh-CN.json" with { type: "json" };
import sharedZhTw from "../../translations/shared/zh-TW.json" with { type: "json" };
import staffAr from "../../translations/staff/ar-EG.json" with { type: "json" };
import staffCs from "../../translations/staff/cs-CZ.json" with { type: "json" };
import staffDa from "../../translations/staff/da-DK.json" with { type: "json" };
import staffDe from "../../translations/staff/de-DE.json" with { type: "json" };
import staffEn from "../../translations/staff/en-US.json" with { type: "json" };
import staffFr from "../../translations/staff/fr-FR.json" with { type: "json" };
import staffZhCn from "../../translations/staff/zh-CN.json" with { type: "json" };
import staffZhTw from "../../translations/staff/zh-TW.json" with { type: "json" };

export const EN = { ...sharedEn, ...customerEn, ...staffEn } as const;
export type MessageKey = keyof typeof EN;

type Words = Record<string, string>;
const all = (shared: Words, customer: Words, staff: Words): Words => ({ ...shared, ...customer, ...staff });

/** Every language's words, flattened: what the runtime looks keys up in and `surface.json` and `demo.json` label from. */
export const MESSAGES: Record<string, Record<string, string>> = {
  "en-US": EN,
  "de-DE": all(sharedDe, customerDe, staffDe),
  "fr-FR": all(sharedFr, customerFr, staffFr),
  "da-DK": all(sharedDa, customerDa, staffDa),
  "cs-CZ": all(sharedCs, customerCs, staffCs),
  "ar-EG": all(sharedAr, customerAr, staffAr),
  "zh-CN": all(sharedZhCn, customerZhCn, staffZhCn),
  "zh-TW": all(sharedZhTw, customerZhTw, staffZhTw),
};

/** The parts, for the check that no key sits in two. */
export const PARTS = { shared: sharedEn, customer: customerEn, staff: staffEn } as const;

/** Each part in each language, for the check that every language has every key. */
export const PARTS_BY_LANGUAGE: Record<string, Record<keyof typeof PARTS, Words>> = {
  "de-DE": { shared: sharedDe, customer: customerDe, staff: staffDe },
  "fr-FR": { shared: sharedFr, customer: customerFr, staff: staffFr },
  "da-DK": { shared: sharedDa, customer: customerDa, staff: staffDa },
  "cs-CZ": { shared: sharedCs, customer: customerCs, staff: staffCs },
  "ar-EG": { shared: sharedAr, customer: customerAr, staff: staffAr },
  "zh-CN": { shared: sharedZhCn, customer: customerZhCn, staff: staffZhCn },
  "zh-TW": { shared: sharedZhTw, customer: customerZhTw, staff: staffZhTw },
};
