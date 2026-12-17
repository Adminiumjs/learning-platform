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
const mine = { claimedBy: { table: "people", column: "person_id" }, level: "verified" } as const;
const under = (table: string, via: string) => ({ visibleWith: { table, via }, level: "verified" }) as const;

const COURSE_CARD = ["id", "title", "subtitle", "description", "cover", "level", "subject", "icon", "kind", "open", "free_signup", "credit_able", "instructor_id", "published_at", "retires_on", "places", "waiting_list_on", "certificate_on", "drip_days", "grade_scale", "pass_mark"];

export const PUBLIC_ACCESS = [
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
      "sells_eu",
      "eu_on",
    ],
  },
  {
    table: "courses",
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
  { table: "programmes", methods: ["GET"], select: ["id", "title", "kind", "description", "applications_on"], filters: [{ column: "state", op: "in", value: ["open", "running"] }] },
  { table: "programme_courses", methods: ["GET"], select: ["id", "programme_id", "course_id", "year_level_id", "position"] },
  { table: "year_levels", methods: ["GET"], select: ["id", "programme_id", "name", "position"] },
  // The plans and what each opens (S2's ways in, S4, S18): Adminium's `memberships.available` names the price, not what a plan opens.
  {
    table: "membership_plans",
    methods: ["GET"],
    select: ["id", "name", "description", "price", "period", "period_count", "covers", "credits", "content_kind", "sort"],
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
    select: ["id", "name", "language", "age_confirmed", "minor", "certificate_name"],
    claim: { verify: "email-link", email: "email" },
    humanCheck: true,
    // "Erase my account" (S20): Adminium blanks these and the copies `people.ts` names; money stays for the tax years.
    forget: { columns: ["name", "email", "birth_date", "note"], copies: true },
  },
  {
    table: "people",
    methods: ["PATCH"],
    select: ["id", "name", "language", "certificate_name", "age_confirmed"],
    writable: ["name", "language", "certificate_name", "age_confirmed"],
    writableValues: { age_confirmed: [true], certificate_name: ["initials", "full"] },
    claimedBy: { table: "people", column: "id" },
    level: "verified",
  },

  // ── a learner's own rows (S7, S11, S14, S15) ───────────────────────────────
  {
    table: "enrolments",
    methods: ["GET"],
    select: ["id", "course_id", "class_id", "way", "starts_at", "ends_at", "state", "lessons_done", "lessons_of", "completed_at"],
    ...mine,
  },
  { table: "progress", methods: ["GET"], select: ["id", "course_id", "lesson_id", "seconds", "position", "marked_done_at", "completed_at"], ...mine },
  { table: "submissions", methods: ["GET"], select: ["id", "assignment_id", "course_id", "state", "body", "saved_at", "handed_in_at", "late"], ...mine },
  { table: "attempts", methods: ["GET"], select: ["id", "assignment_id", "course_id", "n", "started_at", "ends_at", "handed_in_at", "state", "score", "score_of"], ...mine },
  // A mark shows once its teacher releases it.
  {
    table: "grades",
    methods: ["GET"],
    select: ["id", "grade_item_id", "course_id", "mark", "comment", "graded_at"],
    filters: [{ column: "released", op: "eq", value: true }],
    ...mine,
  },
  // S14: a mark's item and its category, reached through the learner's own released grade.
  { table: "grade_items", methods: ["GET"], select: ["id", "course_id", "category_id", "title", "out_of", "position"], ...under("grades", "grade_item_id") },
  { table: "grade_categories", methods: ["GET"], select: ["id", "course_id", "name", "weight", "position"], ...under("grade_items", "category_id") },
  { table: "attendance", methods: ["GET"], select: ["id", "session_id", "class_id", "mark"], ...mine },
  { table: "class_members", methods: ["GET"], select: ["id", "class_id", "joined_on", "left_on", "extra_time"], ...mine },
  { table: "certificates", methods: ["GET"], select: ["id", "code", "course_id", "title", "issued_on", "expires_on", "revoked_at", "revoked_reason"], ...mine },
  {
    table: "report_cards",
    methods: ["GET"],
    select: ["id", "class_id", "term_id", "title", "scale", "pass_mark", "attendance", "comment", "outcome", "published_at", "teacher"],
    filters: [{ column: "state", op: "eq", value: "published" }],
    ...mine,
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

  // ── money (S5, S20) ────────────────────────────────────────────────────────
  {
    table: "purchases",
    methods: ["GET"],
    select: ["id", "ref", "learner_id", "offer_id", "kind", "refund_rule", "price", "net", "vat", "vat_rate", "currency", "parts", "parts_paid", "start_now", "state", "created_at"],
    claimedBy: { table: "people", column: "buyer_id" },
    level: "verified",
  },
  {
    table: "payments",
    methods: ["GET"],
    select: ["id", "ref", "purchase_id", "amount", "currency", "part", "method", "paid_at", "refunded"],
    filters: [{ column: "voided", op: "eq", value: false }],
    ...under("purchases", "purchase_id"),
  },
  { table: "withdrawals", methods: ["GET"], select: ["id", "purchase_id", "received_at", "refund_by", "kind", "kept", "refund", "refunded_at", "state"], ...mine },

  // ── messages with the school (S19) ─────────────────────────────────────────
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
  { table: "affiliates", methods: ["GET"], select: ["id", "code", "state", "rate", "tax_data_at"], ...mine },
  { table: "referrals", methods: ["GET"], select: ["id", "state", "refused_why", "payable_at", "created_at"], ...under("affiliates", "affiliate_id") },
];

/**
 * The certificate check (S22, LA8): anyone who types a certificate's code
 * (or scans its QR) reads that one certificate, and only with the code. The
 * code is ten characters after `CRT-`, past what the guess limits let anyone
 * try. The name it shows (D53: initials unless the student chose their full
 * name) waits on a formula column (`doors.ts`).
 */
export const CHECK_ACCESS = [
  {
    table: "certificates",
    methods: ["GET"],
    select: ["title", "course_id", "issued_on", "expires_on", "revoked_at"],
    unlockBy: { header: true, column: "code", self: true, length: 10 },
  },
];
