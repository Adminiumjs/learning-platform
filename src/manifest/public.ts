/**
 * What the school's own pages may do, through the browser key Adminium makes
 * at install (plan 92 §5, the comps' S, G and E boards). Every entry is a
 * narrow door the server keeps narrow whatever the page sends.
 *
 * A visitor reads the catalogue: the school, its published courses and
 * offers, their outlines (titles, never a lesson's body), the preview
 * lessons, programmes, terms and teachers.
 *
 * A learner signs in with the address on file: Adminium e-mails a one-use
 * link and a code for another device (S6). What a signed-in learner reads is
 * their own rows: enrolments, work, marks once released, attendance,
 * certificates, purchases, messages.
 *
 * What is NOT here yet, and why, is `doors.ts`: every door the comps draw is
 * either served by an entry below or waits on a named engine change (LA1
 * gates, LA3 gated media, LA4 the quiz door, LA10 guardians…). Until those
 * land a learner reads no lesson body and writes no work through these
 * pages, so nothing a student writes can open a course (D43).
 */
import { withdrawEntry } from "@adminiumjs/legal-kit/manifest";

import { setting } from "./columns.ts";
import { BILLING_WRITTEN } from "./tables/people.ts";
import { CLASS_ACCESS, GATED_ACCESS, HELD_COURSES, heldBy } from "./gates.ts";
import { LANGUAGES } from "../i18n/locale.ts";
import { SIGN_UP_ACCESS } from "./sign-up.ts";

const mine = { claimedBy: { table: "people", column: "person_id" }, level: "verified" } as const;
const under = (table: string, via: string) => ({ visibleWith: { table, via }, level: "verified" }) as const;

const COURSE_CARD = ["id", "title", "subtitle", "description", "cover", "level", "subject", "icon", "kind", "open", "free_signup", "credit_able", "instructor_id", "published_at", "retires_on", "places", "waiting_list_on", "certificate_on", "drip_days", "grade_scale", "pass_mark"];

export const PUBLIC_ACCESS = [
  // ── what a learner holds (S8; `gates.ts`) ────────────────────────────────────
  ...GATED_ACCESS,
  ...CLASS_ACCESS,
  // ── the catalogue (S1–S4, S18) ─────────────────────────────────────────────
  {
    table: "settings",
    methods: ["GET"],
    everySurface: true,
    select: [
      "school_name",
      "mark",
      "address",
      "country",
      "email",
      "phone",
      "zone",
      "currency",
      "language",
      "minimum_age",
      "age_of_majority",
      "sign_up",
      "keep_years",
      "vat_rate",
      "prices_include_vat",
      "fernusg_notice",
      "affiliates_on",
      "peer_review_on",
      "study_rooms_on",
      "reviews_on",
      "tagline",
      "certificate_title",
      "logo",
      "accent",
      "look",
      "announcement",
      "sells_eu",
      "eu_on",
    ],
  },
  {
    table: "courses",
    // Named (LA35): the outline below reads through the catalogue, the learner's own rows through `held`.
    name: "catalogue",
    methods: ["GET"],
    select: COURSE_CARD,
    filters: [{ column: "state", op: "eq", value: "published" }],
    filterable: ["level", "subject", "kind"],
    searchable: ["title", "subtitle"],
    count: true,
  },
  {
    table: "offers",
    methods: ["GET"],
    select: ["id", "title", "course_id", "bundle", "kind", "price", "parts", "part_price", "materials", "lowest_30d", "price_since", "on_sale_from", "on_sale_until", "seats"],
    filters: [{ column: "state", op: "eq", value: "on_sale" }],
  },
  // Which courses an offer or a programme holds: link rows, no content.
  { table: "offer_courses", methods: ["GET"], select: ["id", "offer_id", "course_id"] },
  { table: "staff", methods: ["GET"], select: ["id", "name", "bio", "photo"], filters: [{ column: "active", op: "eq", value: true }] },
  // A programme has no "published": it is shown while it takes applications or runs (`states.ts`).
  // S2's outline (LA24): a published course's modules and lesson titles, never a lesson's body; a preview lesson's
  // body is the one exception, as the comps show it to visitors.
  { table: "modules", methods: ["GET"], select: ["id", "course_id", "title", "position", "summary"], visibleWith: { table: "courses", via: "course_id", entry: "catalogue" } },
  { table: "lessons", methods: ["GET"], select: ["id", "course_id", "module_id", "title", "position", "kind", "minutes", "preview"], visibleWith: { table: "courses", via: "course_id", entry: "catalogue" } },
  {
    table: "lessons",
    methods: ["GET"],
    select: ["id", "course_id", "title", "body"],
    filters: [{ column: "preview", op: "eq", value: true }],
    visibleWith: { table: "courses", via: "course_id", entry: "catalogue" },
  },
  // S2c, S8: an open course's lessons and their media, read by anyone with no sign-in (open courses are published
  // ones: the catalogue's), each lesson on its day. The media are played by a signed link Adminium hands any visitor
  // for an entry with no claim (LA3).
  {
    table: "lessons",
    name: "open_lessons",
    methods: ["GET"],
    select: ["id", "course_id", "module_id", "title", "position", "kind", "body", "minutes", "preview", "opens_at", "course_open"],
    filters: [
      { column: "course_open", op: "eq", value: true },
      { column: "opens_at", op: "not-after-now", orEmpty: true },
    ],
    visibleWith: { table: "courses", via: "course_id", entry: "catalogue" },
  },
  {
    table: "lesson_media",
    name: "open_media",
    methods: ["GET"],
    select: ["id", "lesson_id", "kind", "file", "link", "captions_language", "seconds", "position", "course_open"],
    filters: [{ column: "course_open", op: "eq", value: true }],
    visibleWith: { table: "lessons", via: "lesson_id", entry: "open_lessons" },
    media: ["file"],
  },
  // S2 and S5's waiting list (LA24): a course's classes and how many places each has taken, never who took them.
  { table: "classes", methods: ["GET"], select: ["id", "course_id", "name", "places", "state", "term_id"], visibleWith: { table: "courses", via: "course_id", entry: "catalogue" } },
  { table: "class_members", methods: ["GET"], select: ["id", "class_id", "left_on"], visibleWith: { table: "classes", via: "class_id" } },
  { table: "programmes", methods: ["GET"], select: ["id", "title", "kind", "description", "applications_on"], filters: [{ column: "state", op: "in", value: ["open", "running"] }] },
  { table: "programme_courses", methods: ["GET"], select: ["id", "programme_id", "course_id", "year_level_id", "position"] },
  { table: "year_levels", methods: ["GET"], select: ["id", "programme_id", "name", "position"] },
  // The plans and what each opens (S2's ways in, S4, S18): Adminium's `memberships.available` names the price, not what a plan opens.
  {
    table: "membership_plans",
    methods: ["GET"],
    select: ["id", "name", "description", "price", "period", "period_count", "covers", "credits", "content_kind", "sort", "max_periods", "parts_course_id"],
    filters: [{ column: "active", op: "eq", value: true }],
  },
  { table: "plan_courses", methods: ["GET"], select: ["id", "plan_id", "course_id"] },
  { table: "terms", methods: ["GET"], select: ["id", "name", "school_year", "starts_on", "ends_on"] },
  // The school's holidays and breaks (S15: "Public holidays … No classes").
  { table: "term_breaks", methods: ["GET"], select: ["id", "term_id", "name", "kind", "from_on", "to_on"] },

  // ── signing in (S6) and the account (S20) ──────────────────────────────────
  {
    table: "people",
    methods: ["GET"],
    select: ["id", "name", "language", "came_by", "age_confirmed", "minor", "certificate_name", ...BILLING_WRITTEN],
    // Somebody the school blocked is nobody here: no code or link signs them in, and a session still open ends.
    filters: [{ column: "state", op: "in", value: ["active", "invited"] }],
    // "Keep me signed in on this device" (S6, LA13): unticked; at most 30 days and 7 idle, lowered by the school (O9).
    claim: {
      verify: "email-link",
      email: "email",
      remember: { days: 30, idleDays: 7, setting: { days: setting("keep_signed_in_days"), idleDays: setting("idle_days") } },
    },
    humanCheck: true,
    // "Download my data" (S20, LA25): the person's own rows, as Adminium finds them for an access request.
    download: true,
    // Guardians (D45, LA10): a guardian follows a student while the link is active, the guardian proved their
    // mailbox, and the adult student accepted or the office checked; read live on every request. No entry writes a
    // link: its doors and the office do.
    guardians: {
      table: "guardian_links",
      guardian: "guardian_id",
      student: "student_id",
      // A new address on either side drops that side's proof (LA46, T19b A3): a guardian's sends the link back to invited.
      state: { column: "state", active: "active", ended: "ended", invited: "invited" },
      proofs: { guardian: "guardian_proved_at", student: "student_accepted_at", office: "office_confirmed_at" },
      ended: "ended_at",
      endedBy: "ended_by",
      expires: "invite_ends_at",
      minor: "minor",
    },
    // S15's private calendar link (LA7): the sessions of the classes the person is in, by class name and time.
    calendar: {
      table: "sessions",
      through: [
        { table: "class_members", from: "person_id", to: "class_id", where: [{ column: "left_on", empty: true }] },
        { table: "sessions", from: "class_id", to: "id" },
      ],
      title: "title",
      starts: "starts_at",
      ends: "ends_at",
    },
    // "Erase my account" (S20): Adminium blanks these and the copies `people.ts` names; money stays for the tax years.
    forget: { columns: ["name", "email", "birth_date", "note", ...BILLING_WRITTEN.filter((c) => c !== "bill_private")], copies: true },
  },
  {
    table: "people",
    methods: ["PATCH"],
    select: ["id", "certificate_name", "age_confirmed", ...BILLING_WRITTEN],
    // The age answer (S6), S20, and whom their invoices are made out to (S20m).
    // Somebody under the age of majority may say so themself, and is a minor from then on; only the office takes it back.
    writable: ["certificate_name", "age_confirmed", "minor", "too_young", ...BILLING_WRITTEN],
    writableValues: { age_confirmed: [true], minor: [true], too_young: [true], certificate_name: ["initials", "full"] },
    claimedBy: { table: "people", column: "id" },
    level: "verified",
  },
  {
    // Their name and language (S20), an entry of its own: a name is never written empty, and no other write has to send one.
    table: "people",
    methods: ["PATCH"],
    select: ["id", "name", "language"],
    writable: ["name", "language"],
    requires: ["name"],
    // The languages the pages speak (`i18n/locale.ts`).
    writableValues: { language: [...LANGUAGES] },
    claimedBy: { table: "people", column: "id" },
    level: "verified",
  },

  ...SIGN_UP_ACCESS,

  // ── a learner's own rows (S7, S11, S14, S15) ───────────────────────────────
  {
    table: "enrolments",
    methods: ["GET"],
    select: ["id", "course_id", "class_id", "way", "starts_at", "ends_at", "state", "purchase_open", "bought_since_shut", "bought_since_end", "lessons_done", "lessons_of", "completed_at"],
    ...mine,
    // S5's free and credit ways (LA36): Adminium writes the enrolment (and the credit), never the browser (D43). A
    // credit is the learner's own current membership's, within its month; one already there is answered, not doubled.
    enrol: {
      target: { column: "course_id", where: [{ column: "state", in: ["published"] }] },
      values: { state: "active" },
      at: "starts_at",
      free: { where: [{ column: "free_signup", in: [true] }], values: { way: "free", written_by: "engine" } },
      credit: {
        where: [{ column: "credit_able", in: [true] }],
        membership: { table: "memberships" },
        plan: { table: "membership_plans", credits: "credits" },
        unlocks: { table: "course_unlocks", by: "person_id", target: "course_id", membership: "membership_id", period: "period", where: [{ column: "recalled_at", empty: true }] },
        values: { way: "credit", written_by: "membership" },
      },
      // A plan that opens every course, or its collection (LA60): Adminium writes the enrolment, naming the
      // membership; a plan that gives credits opens nothing this way.
      membership: {
        membership: { table: "memberships", column: "membership_id" },
        // A course paid in parts is opened by its own enrolment (D36, `issues.ts`), never by this door.
        plan: { table: "membership_plans", where: [{ column: "covers", in: ["all", "collection"] }, { column: "parts_course_id", empty: true }] },
        cover: { table: "plan_courses", plan: "plan_id", column: "course_id" },
        everything: { column: "covers", in: ["all"] },
        values: { way: "membership", written_by: "membership" },
      },
    },
  },
  // S11 (LA35): the learner's own work, written on work of a course they hold; handed in is the last word (the teacher
  // returns it). Its files (LA50): uploaded first, then the whole list written; each read back by its id.
  {
    table: "submissions",
    methods: ["GET", "POST", "PATCH"],
    select: ["id", "assignment_id", "course_id", "state", "body", "files", "saved_at", "handed_in_at", "late"],
    writable: ["assignment_id", "body", "files", "saved_at", "state"],
    uploads: ["files"],
    files: ["files"],
    writableValues: { state: ["draft", "handed_in"] },
    ...mine,
    holds: { via: { column: "assignment_id", table: "assignments" } },
  },
  { table: "attempts", methods: ["GET"], select: ["id", "assignment_id", "course_id", "n", "started_at", "ends_at", "handed_in_at", "state"], ...mine },
  // A mark shows once its teacher releases it.
  {
    table: "grades",
    methods: ["GET"],
    select: ["id", "grade_item_id", "course_id", "mark", "comment", "graded_at"],
    filters: [{ column: "released", op: "eq", value: true }],
    ...mine,
    guardian: true,
  },
  // S14: a mark's item and its category, reached through the learner's own released grade.
  { table: "grade_items", methods: ["GET"], select: ["id", "course_id", "category_id", "title", "out_of", "position"], ...under("grades", "grade_item_id") },
  { table: "grade_categories", methods: ["GET"], select: ["id", "course_id", "name", "weight", "position"], ...under("grade_items", "category_id") },
  { table: "attendance", methods: ["GET"], select: ["id", "session_id", "class_id", "session_at", "mark"], ...mine, guardian: true },
  { table: "class_members", methods: ["GET"], select: ["id", "class_id", "joined_on", "left_on", "extra_time"], ...mine, guardian: true },
  { table: "certificates", methods: ["GET"], select: ["id", "code", "course_id", "title", "holder_name", "issued_on", "expires_on", "revoked_at", "revoked_reason"], ...mine },
  {
    table: "report_cards",
    methods: ["GET"],
    select: ["id", "class_id", "term_id", "title", "scale", "pass_mark", "attendance", "comment", "outcome", "published_at", "teacher"],
    filters: [{ column: "state", op: "eq", value: "published" }],
    ...mine,
    guardian: true,
  },
  { table: "report_card_lines", methods: ["GET"], select: ["id", "report_card_id", "area", "mark", "comment", "position"], ...under("report_cards", "report_card_id") },
  // Asking for more time (S11): the teacher decides.
  {
    table: "extensions",
    methods: ["GET", "POST"],
    select: ["id", "assignment_id", "until", "state"],
    writable: ["assignment_id", "until"],
    defaults: { state: "asked" },
    maxOpen: { column: "state", values: ["asked"], n: 5 },
    ...mine,
  },
  { table: "saved_courses", methods: ["GET", "POST", "PATCH"], select: ["id", "course_id", "saved", "created_at"], writable: ["course_id", "saved"], ...mine },
  // Applying to a programme (S3); its questions are a Forms form, linked when the Forms door lands (`doors.ts`).
  {
    table: "applications",
    methods: ["GET", "POST"],
    select: ["id", "programme_id", "term_id", "state", "decided_at"],
    writable: ["programme_id", "term_id"],
    defaults: { state: "sent" },
    maxOpen: { column: "state", values: ["sent"], n: 3 },
    humanCheck: true,
    ...mine,
  },
  {
    table: "waiting_list",
    methods: ["GET", "POST"],
    select: ["id", "course_id", "class_id", "state", "offered_at", "offer_ends_at"],
    writable: ["course_id", "class_id"],
    defaults: { state: "waiting" },
    maxOpen: { column: "state", values: ["waiting", "offered"], n: 10 },
    ...mine,
  },
  // Peer review (S12): the work a learner was given to review, without its author.
  { table: "peer_assignments", methods: ["GET"], select: ["id", "assignment_id", "submission_id", "due_at"], claimedBy: { table: "people", column: "reviewer_id" }, level: "verified" },
  { table: "submissions", methods: ["GET"], select: ["id", "assignment_id", "body", "handed_in_at"], ...under("peer_assignments", "submission_id") },
  // S12's feedback (LA35): one per review given, never a mark (D7); sent is the server's stamp.
  { table: "peer_reviews", methods: ["GET", "POST"], select: ["id", "peer_assignment_id", "submitted_at"], writable: ["peer_assignment_id", "feedback"], ...under("peer_assignments", "peer_assignment_id") },

  // ── guardians (G2, D21, D39; LA10) ───────────────────────────────────────────
  // An absence note, from the student or, for them, a guardian (stamped as theirs).
  {
    table: "absence_notes",
    methods: ["GET", "POST"],
    select: ["id", "from_on", "to_on", "reason", "note", "guardian_id", "seen_at", "created_at"],
    writable: ["from_on", "to_on", "reason", "note"],
    ...mine,
    guardian: { writes: ["POST"], stamp: "guardian_id" },
  },
  // A minor's purchase waits for a guardian's yes (D39): only a guardian answers it, stamped as theirs (LA45, T19b A2);
  // the student reads it and writes nothing.
  {
    table: "approvals",
    methods: ["GET", "PATCH"],
    select: ["id", "offer_id", "course_id", "state", "decided_at", "start_now_at", "created_at"],
    writable: ["state", "start_now_at"],
    writableValues: { state: ["approved", "refused"] },
    claimedBy: { table: "people", column: "student_id" },
    level: "verified",
    guardian: { writes: ["PATCH"], stamp: "guardian_id", only: true },
  },
  // A minor asks a guardian to approve an offer (S5): the ask is theirs, waiting; only a guardian answers it (above).
  {
    table: "approvals",
    name: "ask",
    methods: ["POST"],
    select: ["id", "offer_id", "state", "created_at"],
    writable: ["offer_id"],
    claimedBy: { table: "people", column: "student_id" },
    level: "verified",
  },

  // ── company seats (S21; LA6) ──────────────────────────────────────────────
  { table: "seats", methods: ["GET"], select: ["id", "offer_id", "company", "count", "state", "opened_at"], claimedBy: { table: "people", column: "buyer_id" }, level: "verified" },
  // The buyer invites by address and takes an invitation back; Adminium caps it at the seats bought and moves a
  // taken seat at most once a period.
  {
    table: "seat_holders",
    methods: ["GET", "POST"],
    select: ["id", "seat_id", "email", "invited_at", "accepted_at", "removed_at"],
    writable: ["seat_id", "email"],
    visibleWith: { table: "seats", via: "seat_id" },
    level: "verified",
    seats: {
      count: "count",
      open: [{ column: "state", in: ["open"] }],
      email: "email",
      person: "person_id",
      invited: "invited_at",
      accepted: "accepted_at",
      removed: "removed_at",
      invitesPerDay: 20,
      movesWithinDays: 90,
    },
  },

  // ── money (S5, S20) ────────────────────────────────────────────────────────
  // The purchase door (S5): the learner buys an offer on sale, paid on the pay page this create answers. The page
  // names the offer, the start-now box, the buyer's country and the legal texts it showed; the price and the VAT are
  // the offer's. A guardian reads the purchases their yes made for a student, as theirs, and pays them (D39, LA10).
  {
    table: "purchases",
    methods: ["GET"],
    select: ["id", "ref", "learner_id", "offer_id", "kind", "refund_rule", "refund_terms", "price", "net", "vat", "vat_rate", "currency", "parts", "parts_paid", "due", "start_now", "start_now_at", "approval_id", "state", "created_at", "paid_at", "no_right", "kept", "refund"],
    claimedBy: { table: "people", column: "buyer_id" },
    level: "verified",
  },
  {
    table: "purchases",
    name: "buy",
    methods: ["POST"],
    select: ["id", "ref", "offer_id", "price", "currency", "due", "state"],
    writable: ["offer_id", "start_now", "buyer_country", "legal_version", "referral_id"],
    claimedBy: { table: "people", column: "buyer_id" },
    level: "verified",
    humanCheck: true,
    pay: true,
    requirePayments: "on",
  },
  {
    table: "payments",
    methods: ["GET"],
    select: ["id", "ref", "purchase_id", "amount", "currency", "part", "method", "paid_at", "refunded"],
    filters: [{ column: "voided", op: "eq", value: false }],
    ...under("purchases", "purchase_id"),
  },
  // S7: the courses a membership opens by an unlock (a credit's, or a course being paid in parts, D36), the learner's own.
  { table: "course_unlocks", name: "my_unlocks", methods: ["GET"], select: ["id", "course_id", "kind", "period", "recalled_at"], ...mine },
  // A withdrawal by anybody, without signing in (§ 356a BGB): it writes a notice and hands back its number and moment, the
  // same for every address. A proof of work, two a day for one address and three an hour from one place.
  withdrawEntry({ table: "withdrawal_notices" }),
  { table: "withdrawals", methods: ["GET"], select: ["id", "purchase_id", "received_at", "refund_by", "kind", "sessions_had", "sessions_of", "kept", "refund", "refunded_at", "state"], ...mine },

  // ── a course's own rows, held through the course (S9–S12; LA35) ─────────────
  { table: "courses", name: "held", methods: ["GET"], select: ["id", "title", "grade_scale", "pass_mark"], level: "verified", holds: HELD_COURSES },
  // S9, S10: the course's questions, replies and room posts, by short name (LA39); a hidden post is read by nobody here.
  {
    table: "posts",
    name: "talk",
    methods: ["GET"],
    select: ["id", "course_id", "lesson_id", "room_id", "parent_id", "person_id", "author_name", "staff_author", "body", "answered_at", "created_at"],
    filters: [{ column: "hidden", op: "eq", value: false }],
    ...heldBy(),
  },
  // A learner's own question, reply or room post, on a course they hold; and their own posts read back, a hidden one
  // with it (S9: only its author sees it, with the reason).
  {
    table: "posts",
    name: "mine",
    methods: ["GET", "POST"],
    select: ["id", "course_id", "lesson_id", "room_id", "parent_id", "author_name", "body", "hidden", "created_at"],
    writable: ["course_id", "lesson_id", "room_id", "parent_id", "body"],
    ...mine,
    ...heldBy(),
  },
  // S20m and G1 (the Fees part, O5): the invoices that bill this person, sent or void (never a draft), and the credit
  // notes on them, each read by the person's own row; a guardian who pays reads why a student's access is paused (D38).
  {
    table: "fee_invoices",
    name: "my_invoices",
    module: "fees",
    methods: ["GET"],
    select: ["id", "number", "title", "status", "issued_on", "due_on", "total", "paid", "balance", "credited", "currency", "student_id", "pause_overdue", "pause_counts"],
    filters: [{ column: "status", op: "in", value: ["sent", "void"] }],
    // The printed invoice, and by this claim whose it is: the one it bills.
    documents: ["invoice"],
    claimedBy: { table: "people", column: "buyer_id" },
    level: "verified",
  },
  {
    table: "fee_credit_notes",
    name: "my_credit_notes",
    module: "fees",
    methods: ["GET"],
    select: ["id", "number", "document_id", "issued_on", "amount", "reason"],
    documents: ["credit-note"],
    claimedBy: { table: "people", column: "buyer_id" },
    level: "verified",
  },
  // S7's notices (T14): an announcement sent to a course the learner holds, or to a class they are in (not left). A
  // draft is nobody's. A guardian is sent a copy by e-mail (LA44): a guardian's session reads through no course gate.
  {
    table: "announcements",
    name: "course_notices",
    methods: ["GET"],
    select: ["id", "audience", "course_id", "title", "body", "sent_at"],
    filters: [
      { column: "audience", op: "eq", value: "course" },
      { column: "sent_at", op: "not-after-now" },
    ],
    ...heldBy(),
  },
  {
    table: "announcements",
    name: "class_notices",
    methods: ["GET"],
    select: ["id", "audience", "class_id", "title", "body", "sent_at"],
    filters: [
      { column: "audience", op: "eq", value: "class" },
      { column: "sent_at", op: "not-after-now" },
    ],
    level: "verified",
    holds: { rows: [{ table: "class_members", by: "person_id", where: [{ column: "left_on", empty: true }], match: { column: "class_id", row: "class_id" } }] },
  },
  // Why a post of the learner's own was hidden (D18): the decision's reason, never who reported it.
  { table: "report_decisions", methods: ["GET"], select: ["id", "post_id", "decision", "reason"], level: "verified", visibleWith: { table: "posts", via: "post_id", entry: "mine" } },
  // "Report a post" (D18): the reporter is never named to the author; one post read through the course's talk.
  {
    table: "reports",
    methods: ["POST"],
    select: ["id", "post_id", "reason"],
    writable: ["post_id", "reason", "note"],
    defaults: { state: "open" },
    claimedBy: { table: "people", column: "reporter_id" },
    level: "verified",
    holds: { via: { column: "post_id", table: "posts", entry: "talk" } },
  },
  // S10: a held course's study rooms, how many are in each, and which the learner is in.
  { table: "rooms", methods: ["GET"], select: ["id", "course_id", "name", "open", "meeting_link", "members"], filters: [{ column: "open", op: "eq", value: true }], ...heldBy() },
  { table: "room_members", methods: ["GET"], select: ["id", "room_id", "person_id"], ...mine },
  // S11, S12: the course's work and its rubrics; the learner's own draft and hand-in, on work of a course they hold.
  {
    table: "assignments",
    methods: ["GET"],
    select: ["id", "course_id", "lesson_id", "kind", "title", "instructions", "opens_at", "due_at", "points", "rubric_id", "late_allowed", "peer_ends_at", "attempts", "minutes"],
    filters: [{ column: "opens_at", op: "not-after-now", orEmpty: true }],
    ...heldBy(),
  },
  { table: "rubrics", methods: ["GET"], select: ["id", "course_id", "title", "criteria"], ...heldBy() },
  {
    table: "conversations",
    methods: ["GET", "POST"],
    select: ["id", "course_id", "subject", "state", "copies_guardian", "created_at"],
    writable: ["course_id", "subject"],
    defaults: { state: "open" },
    maxOpen: { column: "state", values: ["open"], n: 10 },
    ...mine,
  },
  {
    table: "conversation_messages",
    methods: ["GET", "POST"],
    select: ["id", "conversation_id", "from", "staff_author", "body", "read_at", "created_at"],
    writable: ["conversation_id", "body"],
    defaults: { from: "person" },
    ...under("conversations", "conversation_id"),
  },

  // ── affiliates (S23) ───────────────────────────────────────────────────────
  // S23: the affiliate's own row, and their tax details (D58), written by them before the first payout.
  {
    table: "affiliates",
    name: "my_affiliate",
    methods: ["GET", "PATCH"],
    select: ["id", "code", "state", "rate", "tax_data_at", "tax_name", "tax_country", "tax_id", "tax_address", "tax_business"],
    writable: ["tax_name", "tax_country", "tax_id", "tax_address", "tax_business"],
    ...mine,
  },
  { table: "referrals", methods: ["GET"], select: ["id", "state", "refused_why", "payable_at", "created_at"], visibleWith: { table: "affiliates", via: "affiliate_id", entry: "my_affiliate" }, level: "verified" },
  // The referral link (D49): `/r/<code>` reads the name it shows by that code alone, and only once the visitor allows
  // it is the click kept, on the server, and the cookie set after. A purchase names the buyer's own click.
  {
    table: "affiliates",
    name: "link",
    methods: ["GET"],
    select: ["id", "link_name"],
    filters: [{ column: "state", op: "eq", value: "active" }],
    unlockBy: { header: true, column: "code", self: true, length: 10 },
  },
  {
    table: "referrals",
    name: "click",
    methods: ["POST"],
    select: ["id"],
    writable: ["affiliate_id"],
    // The visitor's own once they are signed in: the click their purchase names.
    claimedBy: { table: "people", column: "person_id", optional: true },
    level: "verified",
    anonymous: { perIpHour: 10, perKeyHour: 1000 },
  },
  { table: "referrals", name: "my_clicks", methods: ["GET"], select: ["id", "affiliate_id", "own", "created_at"], ...mine },
];

/**
 * The certificate check (S22, LA8): anyone who types a certificate's code
 * (or scans its QR) reads that one certificate, and only with the code. The
 * code is ten characters after `CRT-`, past what the guess limits let anyone
 * try. The name it shows (D53, LA52) is the holder's initials unless they
 * chose their full name: Adminium's copy of `people.shown_name`.
 */
export const CHECK_ACCESS = [
  {
    table: "certificates",
    methods: ["GET"],
    select: ["title", "course_id", "holder_name", "issued_on", "expires_on", "revoked_at"],
    unlockBy: { header: true, column: "code", self: true, length: 10 },
  },
];

/**
 * An affiliate's own lines in Earnings, read from the school's pages (S23, LA54; Adminium 0.4.1's `publicReads`):
 * Earnings' `lines` of the payee their own affiliate row links, through the one entry above that reads it (`mine`).
 * Only Earnings' public columns, and never a write. Made while Earnings is here for the app.
 */
export const PUBLIC_READS = [
  {
    addOn: "earnings",
    table: "lines",
    select: ["id", "on", "kind", "label", "amount", "currency", "payable_on", "filed"],
    through: { table: "affiliates", entry: "my_affiliate", link: "payee_id", via: "payee_id" },
  },
];
