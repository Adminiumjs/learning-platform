/**
 * The school's settings and its people (plan 92 §7 "People", D15, D31, D45, D49, D53, D58).
 *
 * ONE claimed table for every customer person (D31, CF8): students, guardians,
 * seat buyers, applicants and affiliates are all `people`. What a person may do
 * comes from link rows — an enrolment, a guardian link, a seat, an affiliate
 * row — never from a kind column on the person.
 *
 * Age (D15, SP28): a person answers "I am at least N" yes/no (`age_confirmed`).
 * A date of birth is asked only when a guardian is needed, and then only by the
 * office or the guardian's flow; below the school's minimum age nobody signs up.
 */
import { euSettingsColumns } from "@adminiumjs/legal-kit/manifest";

import { at, bool, choice, clientKey, createdAt, date, decimal, fk, hhmm, id, int, opt, stampNow, table, text, type Table } from "../columns.ts";
import { l } from "../labels.ts";

/** The kinds of school this install runs (D2): a kind hides menus and screens, never data. */
export const SHAPES = { creator: "Courses sold one by one", academy: "Programmes with teachers", school: "Years, classes and an office" };

/** Who can make an account (`settings.sign_up`): the open door is held to it by Adminium (`public.ts`). */
export const SIGN_UP = { anybody: "Anybody", school: "Only people the school adds" };

export const SETTINGS: Table = table(
  "settings",
  "School settings",
  "School settings",
  [
    id,
    // Who the school is. Empty on a new install until the owner types them: nothing is made up.
    text("school_name", 80, "School name", { ...opt, semantic: "name" }),
    text("mark", 2, "Letters on the tile", opt),
    text("address", 200, "Address", { ...opt, rules: { personal: false } }),
    text("country", 2, "Country", { ...opt, rules: { validation: { minLength: 2, maxLength: 2 } } }),
    text("email", 254, "School e-mail", { ...opt, rules: { personal: false, validation: { format: "email" } } }),
    text("phone", 32, "School phone", { ...opt, rules: { personal: false, validation: { format: "phone" } } }),
    text("zone", 64, "Time zone", { default: "Europe/Berlin" }),
    text("currency", 3, "Currency", { default: "EUR" }),
    text("language", 16, "Language", { default: "en-US" }),
    // Ages (D15, D16): below the minimum nobody signs up; under the age of majority a paid enrolment needs a guardian.
    int("minimum_age", "Minimum age", { default: 16 }),
    int("age_of_majority", "Age of majority", { default: 18 }),
    // Whether a stranger may make an account on the school's pages. A school that was there before it could be asked
    // keeps what it had: nobody but whom it adds. Set up opens the door of a new school.
    choice("sign_up", "Who can make an account", SIGN_UP, { default: "school" }),
    // A purchase lasts while the school offers the course, for at least this many years (Q25 A, D56).
    int("keep_years", "Courses kept for at least (years)", { default: 5 }),
    // Keep me signed in (Q20, LA13): at most 30 days, at most 7 idle.
    int("keep_signed_in_days", "Keep me signed in (days)", { default: 30 }),
    int("idle_days", "Signed out after idle (days)", { default: 7 }),
    // A live class's recording is kept this many days after the class, then removed (D19, D28; T18).
    int("recordings_keep_days", "Recordings kept for (days)", { default: 90 }),
    choice("release_day", "Weekly release day", { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" }, { default: "mon" }),
    hhmm("release_time", "Release time"),
    // Grading (O9): the academy marks in percent, the school out of 20; each kind with its pass mark (O8's "Passing so far").
    int("academy_pass", "Academy pass mark (%)", { default: 60 }),
    int("school_pass", "School pass mark (out of 20)", { default: 10 }),
    // Work handed in up to this many days after its due date still counts as on time (O9).
    int("grace_days", "Grace after a due date (days)", { default: 0 }),
    // Prices include VAT at this rate unless a course says otherwise (D12: the rate comes from the setting and the buyer's country).
    decimal("vat_rate", "VAT on courses (%)", 2, { default: 0, rules: { personal: false } }),
    bool("prices_include_vat", "Prices include VAT", true, { rules: { personal: false } }),
    // A lesson counts as completed after this share of its video, or a passed check (D46).
    int("complete_share", "Completed after (% of the video)", { default: 70 }),
    // Germany's FernUSG notice and switches (Q19 A, plan §4.7).
    bool("fernusg_notice", "Show the distance-learning notice", false),
    // Affiliates (D49): commission, hold period.
    bool("affiliates_on", "Affiliates", false),
    decimal("affiliate_rate", "Affiliate commission (%)", 2, { default: 20 }),
    int("affiliate_hold_days", "Commission payable after (days)", { default: 30 }),
    // Open teaching (Q2 B, Q16): the instructors' part of membership money, shared per member (Q22 A).
    decimal("instructor_share", "Instructors' part of membership money (%)", 2, { default: 50 }),
    // Teen-safe and community switches (D17, Q13).
    bool("peer_review_on", "Peer review", true),
    // How long before a class or a due date a reminder goes (L2, L6; LA41), unless the course says.
    int("reminder_hours", "Reminders before a class or a due date (hours)", { default: 24, rules: { validation: { min: 1, max: 72 } } }),
    bool("study_rooms_on", "Study rooms", true),
    bool("reviews_on", "Course reviews", true),
    // The certificate's words (D20): "Certificate of completion" unless the school is entitled to more.
    text("certificate_title", 80, "Certificate title", { default: "Certificate of completion" }),
    text("tagline", 60, "Tagline", opt),
    text("logo", 500, "Logo", { ...opt, semantic: "image" }),
    text("accent", 7, "Accent colour", opt),
    choice("look", "Look", { classroom: "Classroom", soft: "Soft", editorial: "Editorial" }, { default: "classroom" }),
    // P8 A: one line of the school's plain words above every customer screen (empty: no bar).
    text("announcement", 140, "Announcement", opt),
    // The EU's consumer parts of the pages and their terms (legal kit).
    ...(euSettingsColumns({ switch: "sells_eu", country: "country" }) as never[]),
  ],
  { keyField: "school_name" },
);

/** Read on a person by whoever may read personal data, and by the person: never on a teacher's page. */
const personal = { ...opt, rules: { personal: true } } as const;

/**
 * Who a person's invoices are made out to (the Fees part): typed once, by the person in their account or by finance and
 * the office, and copied onto each invoice as it is written and as its buyer is changed; a sent one keeps what it said. A company is named on the
 * invoice in the person's place (`billed_name`): without the company's name and address a business can't use it.
 */
const BILLING = [
  bool("bill_private", "Buys privately", true),
  text("bill_company", 200, "Company", personal),
  text("bill_street", 500, "Street and number", personal),
  text("bill_postcode", 20, "Postcode", personal),
  text("bill_city", 120, "Town", personal),
  text("bill_country", 2, "Country of the address", { ...opt, rules: { personal: true, normalize: "code", validation: { minLength: 2, maxLength: 2 } } }),
  text("bill_tax_id", 32, "VAT ID", personal),
  text("bill_reference", 100, "Reference the buyer asks for", personal),
  text("billed_name", 200, "Name on an invoice", { ...opt, rules: { personal: true, formula: { if: [{ isNull: "bill_company" }, "name", { join: ["bill_company", " "] }] } } }),
];
/** The ones a person or a role writes. */
export const BILLING_WRITTEN = BILLING.map((c) => c.ref).filter((ref) => ref !== "billed_name");

const PERSON_STATES = { active: "Active", invited: "Invited", blocked: "Blocked" };

export const PEOPLE_TABLE: Table = table(
  "people",
  "Person",
  "People",
  [
    id,
    createdAt,
    clientKey,
    // Both empty only once the person asked to be erased (S20): the row stays for the money it points at.
    text("name", 120, "Name", { semantic: "name", ...opt }),
    text("email", 254, "E-mail", { semantic: "email", unique: true, ...opt, rules: { validation: { format: "email" }, normalize: "email" } }),
    text("language", 16, "Language", opt),
    // Who made their account themself (`self`), or after an invitation to a seat (`seat`), and when: emptied by their
    // own first visit, which only the code or the link mailed to them opens. Until then the row is nobody's, and goes
    // after a week (`record-classes.ts`).
    text("came_by", 8, "Made their own account", opt),
    at("waiting_since", "Account not opened yet, made", { ...opt, rules: { stamp: { set: "now", on: { column: "came_by", values: ["self", "seat"] } } } }),
    // "I am at least N" (D15): yes/no, never a birth date by default.
    bool("age_confirmed", "Said they are at least the minimum age", false),
    // Said by themselves, signed in, of an account the school made: it stays, and the school sees it on its list.
    bool("too_young", "Said they are under the minimum age", false),
    // Asked only when a guardian is needed (SP28): by the office, or in the guardian's flow.
    date("birth_date", "Date of birth", opt),
    // Set from the birth date, or by the office: a minor's paid enrolment needs a guardian (D16).
    bool("minor", "Under the age of majority", false),
    choice("state", "Status", PERSON_STATES, { default: "active", tones: { active: "pos", invited: "info", blocked: "danger" } }),
    at("invited_at", "Invited", opt),
    // A bounced invitation or mail flags the row (LA11).
    at("bounced_at", "Mail bounced", opt),
    // The certificate check shows the full name only if the person chose so (D53).
    choice("certificate_name", "Name on a public certificate check", { initials: "Initials", full: "Full name" }, { default: "initials" }),
    // The office's own words about the person (T19b A4): personal, so a role without read_pii sees it masked.
    text("note", 500, "Office note", { ...opt, rules: { personal: true } }),
    // The name a certificate check shows (D53, LA52): the initials, unless the person chose their full name.
    text("shown_name", 120, "Name on a certificate check", { ...opt, rules: { formula: { if: [{ eq: ["certificate_name", "full"] }, "name", { initials: "name" }] } } }),
    // "Ana S." (LA39): what a row about the person shows to someone who reads no people (an instructor, a classmate).
    text("short_name", 80, "Short name", { ...opt, rules: { formula: { shortName: "name" } } }),
    ...BILLING,
  ],
  { keyField: "name" },
);

/**
 * An account somebody asked for on the school's pages: what they typed. Adminium finds the person by the address or makes
 * one, and never says which. Kept a week, then gone; the person's own row is what counts.
 */
export const SIGN_UPS: Table = table(
  "sign_ups",
  "Account asked for",
  "Accounts asked for",
  [
    id,
    createdAt,
    text("email", 254, "E-mail", { semantic: "email", rules: { validation: { format: "email" }, normalize: "email" } }),
    text("name", 120, "Name", { semantic: "name" }),
    text("language", 16, "Language", opt),
    text("came_by", 8, "Made their own account"),
    // An invitation to a company's seat carries a code: it opens an account where the school's own door is shut too.
    text("seat_code", 32, "Seat invitation's code", opt),
    fk("seat_holder_id", "seat_holders", "Seat invitation", true, {
      rules: {
        lookup: {
          from: "seat_code",
          table: "seat_holders",
          column: "code",
          // An invitation still out: not taken back, and not taken yet.
          where: [{ column: "removed_at", notBefore: "now", orEmpty: true }, { column: "accepted_at", notBefore: "now", orEmpty: true }],
        },
      },
    }),
    fk("person_id", "people", "Person", true),
  ],
);

/** One row for each student the office invites: the invitation's e-mail is written on it, never on the person's row. */
export const INVITATIONS: Table = table("invitations", "Invitation", "Invitations", [id, createdAt, fk("person_id", "people", "Person", false, { unique: true })]);

/**
 * Somebody's own first visit, one row a person: only a session their mailbox opened writes it. It says that the account
 * is theirs (`waiting_since` is emptied), and whether they may agree to pay a membership by themselves.
 */
export const FIRST_VISITS: Table = table(
  "first_visits",
  "First visit",
  "First visits",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person", false, { unique: true }),
    text("language", 16, "Language", opt),
    bool("minor", "Under the age of majority", false, { rules: { copy: { via: "person_id", from: "minor", mode: "always", follow: true } } }),
    // Empty until Adminium fills it: a page that writes the row can't say it.
    { ref: "age_confirmed", type: "bool", nullable: true, label: l("Said they are at least the minimum age"), rules: { copy: { via: "person_id", from: "age_confirmed", mode: "always", follow: true } } },
  ],
);

/**
 * A guardian's link to a student (D45, SP3): invited → active → ended. Active
 * only with BOTH proofs: the guardian proved their mailbox, and either the
 * adult student accepted, or — for a minor — the office confirmed with a check
 * made outside the app. Paying, being named as approver or an import never
 * activates a link. The student sees every link, and an adult student ends one
 * at once. The engine's guardian reach (LA10) reads `state = active` only.
 */
export const GUARDIAN_LINKS: Table = table(
  "guardian_links",
  "Guardian link",
  "Guardian links",
  [
    id,
    createdAt,
    fk("guardian_id", "people", "Guardian"),
    fk("student_id", "people", "Student"),
    // The guardian's name, kept on the link (LA47): a teacher reads their own students' links, never the guardian's row.
    text("guardian_name", 120, "Guardian's name", { ...opt, semantic: "name", rules: { copy: { via: "guardian_id", from: "name", mode: "always", follow: true } } }),
    choice("state", "Status", { invited: "Invited", active: "Active", ended: "Ended" }, { default: "invited", tones: { invited: "info", active: "pos", ended: "neutral" } }),
    choice("started_by", "Asked by", { guardian: "The guardian", student: "The student", office: "The office" }),
    at("guardian_proved_at", "Guardian proved their mailbox", opt),
    at("student_accepted_at", "Student accepted", opt),
    at("office_confirmed_at", "Office confirmed", opt),
    text("office_confirmed_by", 120, "Confirmed by", opt),
    // How the office checked (a code on a letter, handed over in person): what, never the code itself.
    text("office_check", 200, "How the office checked", opt),
    at("ended_at", "Ended", { ...opt, rules: stampNow("state", ["ended"]) }),
    // An invitation not yet active is proved by nobody once this has passed (LA43); the office sets it (O3).
    at("invite_ends_at", "Invitation ends", opt),
    choice("ended_by", "Ended by", { student: "The student", guardian: "The guardian", office: "The office", age: "Came of age" }, opt),
  ],
  {
    module: "school",
    unique: [["guardian_id", "student_id"]],
    states: {
      column: "state",
      initial: "invited",
      moves: { invited: ["active", "ended"], active: ["ended"], ended: [] },
    },
  },
);

/**
 * An affiliate (D49): a person with a link of the school's. Attribution only
 * by a click on the school's own host, kept on the server; no commission on
 * one's own address or card; a hold before a line is payable. Tax data is
 * asked before the first payout (D58).
 */
export const AFFILIATES: Table = table(
  "affiliates",
  "Affiliate",
  "Affiliates",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person", false, { unique: true }),
    // Ten characters after its prefix: the code alone opens the link's name to a stranger (D49), so it is long enough
    // that trying codes finds none (Adminium's own floor for a code that opens its row).
    text("code", 16, "Link code", { unique: true, rules: { code: { prefix: "AF-", length: 10 } } }),
    // What the link's consent line calls them ("Ella F."): their name, shortened. The full name is never served.
    text("person_name", 200, "Name", { ...opt, rules: { copy: { via: "person_id", from: "name", mode: "always", follow: true } } }),
    text("link_name", 80, "Name on the link", { ...opt, rules: { formula: { shortName: "person_name" } } }),
    choice("state", "Status", { applied: "Applied", active: "Active", paused: "Paused", ended: "Ended" }, { default: "applied", tones: { applied: "info", active: "pos", paused: "warn", ended: "neutral" } }),
    decimal("rate", "Commission (%)", 2, opt),
    // Their tax details (D58), asked before the first payout: given on S23 by the affiliate, read by finance (O6).
    text("tax_name", 140, "Tax name (person or business)", { ...opt, rules: { personal: true } }),
    text("tax_country", 2, "Tax country", { ...opt, rules: { validation: { minLength: 2, maxLength: 2 } } }),
    text("tax_id", 40, "Tax number", { ...opt, rules: { personal: true } }),
    text("tax_address", 300, "Tax address", { ...opt, rules: { personal: true } }),
    bool("tax_business", "Invoices as a business (VAT registered)", false),
    at("tax_data_at", "Tax details received", { ...opt, rules: { stamp: { set: "now", on: { columns: ["tax_name", "tax_country", "tax_id", "tax_address", "tax_business"] } } } }),
    text("payout_note", 300, "How they are paid", opt),
    // Their payee in the Earnings add-on (D48): the referral lines a sale through their code writes.
    int("payee_id", "Earnings payee", { ...opt, rules: { addOnLink: { addOn: "earnings", table: "payees" } } }),
  ],
);

/** What a person agreed to, when, and to which text (a cookie for affiliate links, the recorded-class notice …). */
export const CONSENTS: Table = table(
  "consents",
  "Consent",
  "Consents",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person"),
    choice("purpose", "Purpose", {
      affiliate_cookie: "Affiliate link cookie",
      recordings: "Recorded live classes",
      certificate_name: "Full name on the certificate check",
      review_shown: "Their review may be shown",
    }),
    at("given_at", "Given"),
    at("withdrawn_at", "Withdrawn", opt),
    text("text_version", 40, "Text version", opt),
  ],
);

export const PEOPLE_TABLES: Table[] = [SETTINGS, PEOPLE_TABLE, INVITATIONS, SIGN_UPS, FIRST_VISITS, GUARDIAN_LINKS, AFFILIATES, CONSENTS];
