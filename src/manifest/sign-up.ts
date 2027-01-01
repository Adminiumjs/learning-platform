/**
 * An account somebody makes on the school's pages.
 *
 * The door is a row of `sign_ups`: a name, an address, a language, and nothing else. Adminium finds the person with that
 * address or makes one, in the same save, and answers the same either way; the page then asks for the code, as signing
 * in does. Somebody found is left as they are. Nothing written here makes anybody a member of staff, a guardian or the
 * holder of a seat, and the row made opens nothing: only a session their mailbox opened does.
 *
 * The age is asked before anything is sent, and somebody too young sends nothing. What they answered is written by
 * themselves on their first visit, never here: anybody may type anybody's address, and nobody is made a minor, or of
 * age, by a stranger.
 *
 * Two entries: the school's own door, open while the setting says Anybody; and the one an invitation to a company's seat
 * opens with its code, whatever the setting says.
 */
import { LANGUAGES } from "../i18n/locale.ts";
import { l } from "./labels.ts";
import { setting } from "./columns.ts";

/** For one address at most five a day, whoever asks; for one visitor twenty an hour; for the school's page three hundred. */
const LIMITS = { perValue: { columns: ["email"], n: 5 }, perIpHour: 20, perKeyHour: 300, plainText: ["name"] };

const entry = (name: string, cameBy: string, more: { shows?: string[]; writable?: string[]; requireSetting?: unknown[]; agrees?: unknown[] }) => ({
  table: "sign_ups",
  name,
  methods: ["POST"],
  // The seat's entry is told from the other by the column it shows.
  select: ["id", ...(more.shows ?? [])],
  writable: ["email", "name", "language", "came_by", ...(more.writable ?? [])],
  writableValues: { came_by: [cameBy], language: [...LANGUAGES] },
  requires: ["email", "name", "came_by", ...(more.writable ?? [])],
  claimedBy: { table: "people", column: "person_id", optional: true },
  level: "verified",
  identity: { table: "people", email: "email", link: "person_id", fill: { name: "name", language: "language", came_by: "came_by" } },
  humanCheck: true,
  anonymous: LIMITS,
  ...(more.requireSetting === undefined ? {} : { requireSetting: more.requireSetting }),
  ...(more.agrees === undefined ? {} : { agrees: more.agrees }),
});

export const SIGN_UP_ACCESS = [
  entry("open", "self", { requireSetting: [{ ...setting("sign_up"), in: ["anybody"] }] }),
  entry("seat", "seat", {
    shows: ["seat_holder_id"],
    writable: ["seat_code"],
    // The code opens an account for the address it was mailed to, and for no other.
    agrees: [{ column: "email", eq: { via: "seat_holder_id", column: "email" } }],
  }),
  // Their first visit: written by the page as soon as the code or the link has opened, and only ever once.
  {
    table: "first_visits",
    methods: ["GET", "POST"],
    select: ["id"],
    writable: ["language"],
    writableValues: { language: [...LANGUAGES] },
    claimedBy: { table: "people", column: "person_id" },
    level: "verified",
  },
];

/**
 * A student added as invited gets the invitation their e-mail is sent on (`mail.ts`). A file of students brings its own
 * invitations (`Admissions.tsx`): Adminium tells an import to no rule.
 */
export const INVITE_RULE = {
  key: "invite-student",
  name: l("Invite a student the school adds"),
  enabled: true,
  trigger: { kind: "record", event: "created", table: "people", when: [{ left: { field: "state" }, op: "is", right: "invited" }] },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "A student is added as invited" },
      { id: "invite", kind: "action", title: "Write the invitation", action: { kind: "record.create", table: "invitations", values: { person_id: "{{record.id}}" } } },
    ],
  },
};
