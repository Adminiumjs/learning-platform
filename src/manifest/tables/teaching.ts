/**
 * Teaching (plan 92 §7): staff, courses, what is sold, the course's content,
 * the work students hand in and the marks they get.
 *
 * Rules this group carries (the engine words come in T13 slice 6 and with the
 * core asks; the columns are here now):
 *   - D12: every paid offer has a kind — recorded, live online, in person or
 *     mixed. The kind picks the withdrawal text and refund rule, never the VAT.
 *   - D46: a lesson counts as completed only after time on it or a passed
 *     check; D54: a course may require a passed check for its certificate.
 *   - D47: teaching text is Markdown, no raw HTML, through one renderer.
 *   - D50: an open-teaching instructor's edit after approval goes back to
 *     review (`courses.state`).
 *   - D44/LA4: a quiz is an `assignments` row of kind `quiz` whose questions
 *     are a Forms form; its answer key lives in the engine's key store, never
 *     in a table a door, role, export or sample reads.
 *   - LA5: an attempt's `score` and a grade's engine part are written only by
 *     the engine; marks by staff with grading rights on the class.
 *   - D7: peers give feedback, never grades.
 */
import { at, bool, choice, clientKey, createdAt, decimal, fk, id, int, money, opt, stampNow, table, text, type Column, type Table } from "../columns.ts";
import { QUIZZES } from "../add-ons.ts";
import { l } from "../labels.ts";

/** Markdown (D47): no raw HTML; links `https:` and `mailto:` only; images only from the school's files. */
function markdown(ref: string, label: string, maxLength?: number, more: Partial<Column> = {}): Column {
  // Long text has no length at all: Adminium keeps a bounded text to 1,000 characters.
  if (maxLength === undefined || maxLength > 1000) return { ref, type: "text", label: l(label), ...opt, ...more };
  return text(ref, maxLength, label, { ...opt, ...more });
}

/** A staff member's sign-in (`rules.staff`): the id of a person who signs in to Adminium, or nothing. */
function staffColumn(ref: string, label: string): Column {
  return { ref, type: "text", maxLength: 64, nullable: true, label: l(label), rules: { staff: true } };
}

export const OFFER_KINDS = { recorded: "Recorded", live_online: "Live online", in_person: "In person", mixed: "Mixed" };

export const STAFF: Table = table(
  "staff",
  "Staff member",
  "Staff",
  [
    id,
    createdAt,
    text("name", 120, "Name", { semantic: "name" }),
    text("email", 254, "E-mail", { semantic: "email", rules: { validation: { format: "email" } } }),
    staffColumn("user_id", "Signs in as"),
    choice("kind", "Works as", {
      teacher: "Teacher",
      instructor: "Open-teaching instructor",
      assistant: "Assistant",
      office: "Office",
      finance: "Finance",
      head: "Head",
    }),
    bool("active", "Active", true),
    // Whether the person has a second factor set up, yes or no (O4, LA63): Adminium's to keep, read by whoever reads
    // the staff (the owner and the head); nobody writes it.
    bool("has_second_factor", "Has a second factor", false, { rules: { secondFactor: { user: "user_id" } } }),
    markdown("bio", "About", 2000),
    text("photo", 500, "Photo", { ...opt, semantic: "image" }),
    // Payees (D58): tax details before the first payout; how they are paid, outside Adminium.
    at("tax_data_at", "Tax details received", opt),
    text("payout_note", 300, "How they are paid", opt),
  ],
  { keyField: "name" },
);

/**
 * A staff member's payee in the Earnings add-on (D48): the lines, statements and payouts an instructor reads as their
 * own, through this row. A table of its own, so the sample's rows for Earnings bring the link with the payees (a staff
 * row is the app's sample's, which can name no row of Earnings).
 */
export const STAFF_PAYEES: Table = table(
  "staff_payees",
  "Staff payee",
  "Staff payees",
  [
    id,
    fk("staff_id", "staff", "Staff member", false, { unique: true }),
    int("payee_id", "Earnings payee", { ...opt, rules: { addOnLink: { addOn: "earnings", table: "payees" } } }),
  ],
);

export const COURSES: Table = table(
  "courses",
  "Course",
  "Courses",
  [
    id,
    createdAt,
    clientKey,
    text("title", 140, "Title"),
    // A short code no two courses share ("B1-EVE"): what a file of what each student owns names a course by (O3, LA11).
    text("code", 24, "Code", { ...opt, unique: true }),
    text("subtitle", 200, "Subtitle", opt),
    markdown("description", "Description", 20000),
    text("cover", 500, "Cover", { ...opt, semantic: "image" }),
    text("level", 20, "Level", opt),
    text("subject", 60, "Subject", opt),
    text("icon", 40, "Icon", opt),
    // The offer kind of the course itself (D12); its offers carry their own, sold.
    choice("kind", "Kind", OFFER_KINDS, { default: "recorded" }),
    // Ways in that need no offer (plan §4.2): open (no sign-in), or free with sign-up.
    bool("open", "Open to everyone, no sign-in", false),
    bool("free_signup", "Free with sign-up", false),
    bool("credit_able", "Can be unlocked with a membership credit", false),
    // Who owns it (Q2): the school, or an open-teaching instructor whose edits go through review (D50).
    choice("owner", "Made by", { school: "The school", instructor: "An open-teaching instructor" }, { default: "school" }),
    fk("instructor_id", "staff", "Instructor", true),
    choice("state", "Status", { draft: "Draft", review: "In review", published: "Published", retiring: "Retiring", retired: "Retired" }, {
      default: "draft",
      tones: { draft: "neutral", review: "info", published: "pos", retiring: "warn", retired: "neutral" },
    }),
    at("published_at", "Published", { ...opt, rules: stampNow("state", ["published"]) }),
    // Changing or retiring a sold course (D56): notice first, then 30 days in which a buyer may end the contract.
    at("change_notice_at", "Change notice sent", opt),
    at("retires_on", "Retires on", opt),
    // Drip (LA1): one module every N days from the enrolment date; none = all at once.
    int("drip_days", "Release a module every (days)", opt),
    // The certificate needs a passed check (D54); its words follow the settings (D20).
    bool("certificate_needs_check", "Certificate needs a passed check", false),
    // How many lessons it has now, counted by Adminium from the lessons themselves, whoever adds or takes one away.
    int("lessons", "Number of lessons", { default: 0, rules: { rollup: { from: "lessons", via: "course_id", count: true } } }),
    bool("certificate_on", "Certificate on completion", true),
    // How long its certificates are valid (§4.6, E14): empty = never expires.
    int("certificate_months", "Certificates valid for (months)", opt),
    // The scale its marks are on, and the pass mark (S11 "Marked on the course's scale", S14's chip): a school's default per kind.
    choice("grade_scale", "Grade scale", { percent: "Percent", twenty: "0–20", letters: "Letters" }, { default: "percent" }),
    decimal("pass_mark", "Pass mark", 2, opt),
    int("places", "Places", opt),
    bool("waiting_list_on", "Waiting list when full", true),
    bool("reviews_on", "Reviews", true),
    // Recorded live sessions (D19): shown before each session starts.
    bool("records_sessions", "Live sessions are recorded", false),
    // FernUSG (Q19 A, §4.7; E2): one switch turns off every way to ask or be marked on this course, so it stays self-study.
    bool("self_study", "Self-study only: no questions, no marking", false),
    // How long before a class or a due date its reminder goes (L2, L6); empty: the school's (LA41).
    int("reminder_hours", "Reminders before a class or a due date (hours)", { ...opt, rules: { validation: { min: 1, max: 72 } } }),
    // The morning mails to its teachers (T1, T2; LA42): what waits, counted by Adminium, and whether anything does.
    int("questions_waiting", "Questions waiting", { default: 0, rules: { rollup: { from: "posts", via: "course_id", count: true, where: { column: "waiting", eq: 1 } } } }),
    int("has_questions", "Has questions waiting", { rules: { formula: { if: [{ gt: [{ coalesce: ["questions_waiting", 0] }, 0] }, 1, 0] } } }),
    int("to_grade", "Work to mark", { default: 0, rules: { rollup: { from: "submissions", via: "course_id", count: true, where: { column: "state", eq: "handed_in" } } } }),
    int("has_to_grade", "Has work to mark", { rules: { formula: { if: [{ gt: [{ coalesce: ["to_grade", 0] }, 0] }, 1, 0] } } }),
  ],
  { keyField: "title" },
);

export const COURSE_STAFF: Table = table(
  "course_staff",
  "Course teacher",
  "Course teachers",
  [
    id,
    fk("course_id", "courses", "Course"),
    fk("staff_id", "staff", "Staff member"),
    choice("role", "Role", { teacher: "Teacher", assistant: "Assistant", instructor: "Instructor" }, { default: "teacher" }),
    // Grading rights on the course (LA5): an assistant grades only when the teacher allows it.
    bool("grades", "May grade", true),
  ],
  { unique: [["course_id", "staff_id"]] },
);

/**
 * What the school sells (plan §4.2, D12, D36, D59): one course, or a bundle of
 * courses, at a price — paid at once, or in parts that buy access in step.
 */
export const OFFERS: Table = table(
  "offers",
  "Offer",
  "Offers",
  [
    id,
    createdAt,
    text("title", 140, "Title"),
    fk("course_id", "courses", "Course", true),
    bool("bundle", "A bundle of courses", false),
    choice("kind", "Kind", OFFER_KINDS, { default: "recorded" }),
    money("price", "Price"),
    // Paying in parts (D36): N periods of a membership on the course; a failed part pauses access.
    int("parts", "Parts", { default: 1 }),
    money("part_price", "Each part", opt),
    // The live sessions a live or mixed offer sells: what a service started at once keeps of the price on withdrawal is
    // the sessions had of these (D55, LM4), frozen on the purchase at sale.
    int("sessions", "Live sessions", opt),
    // Materials and fees are their own lines (D12).
    money("materials", "Materials", opt),
    // The lowest price of the last 30 days, shown beside a struck-through price (D59).
    money("lowest_30d", "Lowest price in the last 30 days", opt),
    // When the current price began, so a cut knows the 30 days before it (D59; T18).
    at("price_since", "Price since", opt),
    at("on_sale_from", "On sale from", opt),
    at("on_sale_until", "On sale until", opt),
    choice("state", "Status", { draft: "Draft", on_sale: "On sale", paused: "Paused", ended: "Ended" }, {
      default: "draft",
      tones: { draft: "neutral", on_sale: "pos", paused: "warn", ended: "neutral" },
    }),
    // Company seats (LA6, D60): B2B, no withdrawal right.
    bool("seats", "Sold as company seats", false),
    // The refund rule a sale freezes (D57, E2's Ways in): never below the law, never presented as the law.
    choice("refund_rule", "Refund rule", { law: "14 days, never below the law", d30: "30 days" }, { default: "law" }),
  ],
  { keyField: "title" },
);

/** A bundle's courses. */
export const OFFER_COURSES: Table = table(
  "offer_courses",
  "Course in an offer",
  "Courses in offers",
  [id, fk("offer_id", "offers", "Offer"), fk("course_id", "courses", "Course")],
  { unique: [["offer_id", "course_id"]] },
);

/**
 * The course's status on each row of its content (T19b A6, D50): a copy that follows the course, so an open-teaching
 * instructor's limit can hold their changes to a course the school has not yet approved (`roles.ts`).
 */
const courseState = (): Column =>
  choice("course_state", "Course status", { draft: "Draft", review: "In review", published: "Published", retiring: "Retiring", retired: "Retired" }, {
    ...opt,
    rules: { copy: { via: "course_id", from: "state", mode: "always", follow: true } },
  });

export const MODULES: Table = table(
  "modules",
  "Module",
  "Modules",
  [
    id,
    fk("course_id", "courses", "Course"),
    courseState(),
    text("title", 140, "Title"),
    int("position", "Order", { default: 1 }),
    markdown("summary", "Summary", 2000),
  ],
  { keyField: "title" },
);

export const LESSONS: Table = table(
  "lessons",
  "Lesson",
  "Lessons",
  [
    id,
    createdAt,
    // A lesson somebody has begun stays in its course: their progress is that course's.
    fk("course_id", "courses", "Course", false, { rules: { changes: [{ while: { column: "begun", isNull: true } }] } }),
    // The newest progress on it, by its number; empty until somebody opens it.
    int("begun", "Newest progress on it", { ...opt, rules: { rollup: { from: "progress", via: "lesson_id", latest: { of: "id", by: "id" } } } }),
    courseState(),
    fk("module_id", "modules", "Module", true),
    text("title", 140, "Title"),
    int("position", "Order", { default: 1 }),
    choice("kind", "Kind", { video: "Video", text: "Reading", live: "Live session", quiz: "Quiz", assignment: "Assignment", file: "File", link: "Link" }, {
      default: "text",
    }),
    markdown("body", "Text", 50000),
    // Its length, for "completed after a share of the video" (D46).
    int("minutes", "Length (minutes)", opt),
    bool("preview", "Free preview", false),
    // Released on this moment for everyone on the course (LA2); classes may release on their own day (`class_releases`).
    at("opens_at", "Opens", opt),
    // A passed check completes it (D46).
    bool("needs_check", "Completed by a passed check", false),
    // How a student finishes it, worked out here and taken onto their progress: 2 by passing its check, 1 by watching its
    // film (also while nobody has said how long it is: a click alone never finishes a film), 0 by their own "Mark done".
    // A film of less than a minute (length 0) is a tick, as a text is.
    int("finish", "How it is finished", {
      rules: { formula: { if: [{ eq: ["needs_check", true] }, 2, { if: [{ and: [{ eq: ["kind", "video"] }, { gt: [{ coalesce: ["minutes", 1] }, 0] }] }, 1, 0] }] } },
    }),
    // The length as a number that is always there, for the rule that reads it onto somebody's progress (`progress.ts`).
    int("watch_minutes", "Minutes to watch", { default: 0, rules: { formula: { coalesce: ["minutes", 0] } } }),
    // An open course (S2c): read by anyone with no sign-in, kept in step with the course's own switch.
    bool("course_open", "Open course", false, { rules: { copy: { via: "course_id", from: "open", mode: "always", follow: true } } }),
  ],
  { keyField: "title" },
);

/**
 * A lesson's media (LA3, D19, D51): an uploaded video or audio, a link to one
 * of the players the owner switched on, captions, a file. Served only through
 * the engine's gated media route.
 */
export const LESSON_MEDIA: Table = table(
  "lesson_media",
  "Lesson media",
  "Lesson media",
  [
    id,
    fk("lesson_id", "lessons", "Lesson"),
    fk("course_id", "courses", "Course"),
    courseState(),
    // An open course (S2c): read by anyone with no sign-in, kept in step with the course's own switch.
    bool("course_open", "Open course", false, { rules: { copy: { via: "course_id", from: "open", mode: "always", follow: true } } }),
    choice("kind", "Kind", { video: "Video", video_link: "Video link", audio: "Audio", captions: "Captions", file: "File" }),
    text("file", 500, "File", { ...opt, rules: { file: { accept: ["mp4", "webm", "mp3", "wav", "ogg", "m4a", "vtt", "pdf", "office", "zip", "text"], maxBytes: 100 * 1024 * 1024 } } }),
    text("link", 500, "Link", { ...opt, rules: { validation: { format: "url" } } }),
    text("captions_language", 16, "Captions language", opt),
    int("seconds", "Length (seconds)", opt),
    int("position", "Order", { default: 1 }),
  ],
);

/** "The earlier lesson is complete" (LA1). */
export const LESSON_PREREQUISITES: Table = table(
  "lesson_prerequisites",
  "Lesson prerequisite",
  "Lesson prerequisites",
  [id, fk("course_id", "courses", "Course"), courseState(), fk("lesson_id", "lessons", "Lesson"), fk("needs_lesson_id", "lessons", "Needs")],
  { unique: [["lesson_id", "needs_lesson_id"]] },
);

export const RUBRICS: Table = table(
  "rubrics",
  "Rubric",
  "Rubrics",
  [
    id,
    fk("course_id", "courses", "Course"),
    courseState(),
    text("title", 140, "Title"),
    // Criteria and levels, as `[{ name, levels: [{ label, points }] }]`.
    { ref: "criteria", type: "json", label: l("Criteria") },
  ],
  { keyField: "title" },
);

/**
 * Work a student does: a quiz (questions in Forms, LA4), a piece of work handed
 * in, or work reviewed by peers. Its rules are the host row's: attempts, the
 * time limit, the window, the reveal, opened live by staff.
 */
export const ASSIGNMENTS: Table = table(
  "assignments",
  "Assignment",
  "Assignments",
  [
    id,
    createdAt,
    fk("course_id", "courses", "Course"),
    courseState(),
    fk("lesson_id", "lessons", "Lesson", true),
    choice("kind", "Kind", { quiz: "Quiz", work: "Work to hand in", peer: "Peer review" }, { default: "work" }),
    text("title", 140, "Title"),
    markdown("instructions", "Instructions", 20000),
    at("opens_at", "Opens", opt),
    at("due_at", "Due", opt),
    // Staff "open now" for a live quiz (LA2).
    at("opened_live_at", "Opened live", opt),
    decimal("points", "Points", 2, opt),
    fk("rubric_id", "rubrics", "Rubric", true),
    // Quiz rules (LA4).
    int("attempts", "Attempts allowed", { default: 1 }),
    int("minutes", "Time limit (minutes)", opt),
    int("pool_draw", "Questions drawn from the pool", opt),
    choice("reveal", "Show answers", { after_close: "After the window closes", after_hand_in: "After handing in", never: "Never" }, { default: "after_close" }),
    // The Forms form that holds the questions: Forms keys its rows by a uuid (`randomKey()`), so the link is text (T15a, F1).
    { ref: "form_id", type: "text", maxLength: 36, nullable: true, label: l("Questions"), rules: { addOnLink: { addOn: "forms", table: "forms" } } },
    // Questions and key can't change once an attempt exists (LA4): "Publish changes" is refused.
    bool("locked", "Locked by attempts", false),
    // Peer review (Q13, D7): how many each student reviews, and when the window ends.
    int("peer_count", "Reviews each student writes", opt),
    at("peer_ends_at", "Peer review ends", opt),
    bool("late_allowed", "Late hand-in allowed", false),
  ],
  { keyField: "title" },
);

/** One student's go at a quiz (LA4): fixed at start, scored by the engine. */
export const ATTEMPTS: Table = table(
  "attempts",
  "Attempt",
  "Attempts",
  [
    id,
    createdAt,
    fk("assignment_id", "assignments", "Quiz"),
    fk("course_id", "courses", "Course"),
    fk("person_id", "people", "Student"),
    // The student's short name, kept in step with theirs (LA39): an instructor reads it, never the person (D50).
    text("student_name", 80, "Student's short name", { ...opt, rules: { copy: { via: "person_id", from: "short_name", mode: "always", follow: true } } }),
    int("n", "Attempt"),
    at("started_at", "Started"),
    // The limit with the student's extra time, fixed at start; the server clock refuses a later hand-in.
    at("ends_at", "Must hand in by", opt),
    int("extra_time", "Extra time (%)", opt),
    at("handed_in_at", "Handed in", opt),
    choice("state", "Status", { open: "In progress", handed_in: "Handed in", scored: "Scored", graded: "Graded", void: "Void" }, {
      default: "open",
      tones: { open: "info", handed_in: "warn", scored: "pos", graded: "pos", void: "neutral" },
    }),
    // The engine's score of the scored part (LA5): written only by the engine.
    decimal("score", "Score", 2, opt),
    decimal("score_of", "Out of", 2, opt),
    // An essay waiting for a teacher's mark.
    bool("essay_waiting", "Essay waiting for a grade", false),
    // The questions drawn and the copy hash fixed at start.
    text("copy_hash", 64, "Copy", opt),
    { ref: "response_id", type: "text", maxLength: 36, nullable: true, label: l("Answers"), rules: { addOnLink: { addOn: "forms", table: "answers" } } },
    // Passed by the key's pass mark (empty while a question waits, or with no pass mark), and the answers handed in.
    { ref: "passed", type: "bool", nullable: true, label: l("Passed") },
    // A passed one that still stands finishes its lesson: matched by Adminium to the student's progress on it.
    fk("lesson_id", "lessons", "Lesson", true, { rules: { copy: { via: "assignment_id", from: "lesson_id" } } }),
    fk("progress_id", "progress", "Lesson progress", true, { rules: { linkBy: { table: "progress", on: [{ column: "person_id", equals: "person_id" }, { column: "lesson_id", equals: "lesson_id" }] } } }),
    int("counts", "Passed and standing", { rules: { formula: { if: [{ and: [{ eq: ["passed", true] }, { neq: ["state", "void"] }] }, 1, 0] } } }),
    { ref: "answers", type: "json", nullable: true, label: l("Answers handed in") },
  ],
  {
    unique: [["assignment_id", "person_id", "n"]],
    // The quiz door (LA4, Forms' quiz forms): a go is started, saved, handed in and scored by Adminium alone; staff
    // grade or void one. The rules are the assignment's; the questions and the key are Forms' and Adminium's.
    quiz: {
      by: { addOn: "forms" },
      needs: QUIZZES,
      host: "assignment_id",
      form: "form_id",
      person: "person_id",
      number: "n",
      state: "state",
      started: "started_at",
      ends: "ends_at",
      handedIn: "handed_in_at",
      score: "score",
      scoreOf: "score_of",
      copyHash: "copy_hash",
      answers: "response_id",
      essayWaiting: "essay_waiting",
      extraTime: "extra_time",
      kept: "answers",
      passed: "passed",
      fill: { course_id: "course_id" },
      rules: { attempts: "attempts", minutes: "minutes", opens: "opens_at", closes: "due_at", openedLive: "opened_live_at", draw: "pool_draw", reveal: "reveal", locked: "locked" },
      extraTimeFrom: { table: "class_members", person: "person_id", column: "extra_time", via: ["class_id", "course_id"], equals: "course_id" },
      extension: { table: "extensions", person: "person_id", host: "assignment_id", until: "until", while: { column: "state", in: ["granted"] } },
      staffMoves: ["graded", "void"],
    },
  },
);

export const SUBMISSIONS: Table = table(
  "submissions",
  "Submission",
  "Submissions",
  [
    id,
    createdAt,
    fk("assignment_id", "assignments", "Assignment"),
    // The work's course, copied by Adminium: a learner names the work, never the course (LA35).
    fk("course_id", "courses", "Course", false, { rules: { copy: { via: "assignment_id", from: "course_id" } } }),
    fk("person_id", "people", "Student"),
    // The student's short name, kept in step with theirs (LA39): an instructor reads it, never the person (D50).
    text("student_name", 80, "Student's short name", { ...opt, rules: { copy: { via: "person_id", from: "short_name", mode: "always", follow: true } } }),
    choice("state", "Status", { draft: "Draft", handed_in: "Handed in", returned: "Returned", graded: "Graded" }, {
      default: "draft",
      tones: { draft: "neutral", handed_in: "info", returned: "warn", graded: "pos" },
    }),
    markdown("body", "Text", 50000),
    // Word, zip and audio reach other students only after the scan passes (D51).
    // The learner uploads them from S11 (LA50): the same kinds, size and count.
    {
      ref: "files",
      type: "json",
      nullable: true,
      label: l("Files"),
      rules: {
        file: {
          accept: ["pdf", "office", "zip", "text", "png", "jpeg", "mp3", "wav", "ogg"],
          maxBytes: 20 * 1024 * 1024,
          maxCount: 5,
          upload: { kinds: ["pdf", "office", "zip", "text", "png", "jpg", "mp3", "wav", "ogg"], maxBytes: 20 * 1024 * 1024, maxCount: 5 },
        },
      },
    },
    at("saved_at", "Saved", opt),
    at("handed_in_at", "Handed in", { ...opt, rules: stampNow("state", ["handed_in"]) }),
    bool("late", "Late", false),
  ],
  { unique: [["assignment_id", "person_id"]] },
);

/** Who reviews whose work (Q13): names stripped from the files. */
export const PEER_ASSIGNMENTS: Table = table(
  "peer_assignments",
  "Peer review to do",
  "Peer reviews to do",
  [
    id,
    fk("assignment_id", "assignments", "Assignment"),
    fk("course_id", "courses", "Course"),
    fk("submission_id", "submissions", "Work reviewed"),
    fk("reviewer_id", "people", "Reviewer"),
    at("due_at", "Due", opt),
  ],
  { unique: [["submission_id", "reviewer_id"]] },
);

/** A peer's feedback (D7): words against the rubric, never a grade. */
export const PEER_REVIEWS: Table = table(
  "peer_reviews",
  "Peer review",
  "Peer reviews",
  [
    id,
    createdAt,
    fk("peer_assignment_id", "peer_assignments", "Review to do", false, { unique: true }),
    fk("course_id", "courses", "Course", false, { rules: { copy: { via: "peer_assignment_id", from: "course_id" } } }),
    // Who wrote it: a hold on them keeps it (`record-classes.ts`).
    fk("reviewer_id", "people", "Reviewer", true, { rules: { copy: { via: "peer_assignment_id", from: "reviewer_id", mode: "always" } } }),
    markdown("feedback", "Feedback", 5000),
    // Sent when the reviewer sends it: the row is made then (LA35), stamped by the server.
    at("submitted_at", "Sent", { ...opt, rules: { stamp: { set: "now", on: "create" } } }),
    bool("hidden", "Hidden by staff", false),
  ],
);

/** A gradebook's weighted categories (§4.6). */
export const GRADE_CATEGORIES: Table = table(
  "grade_categories",
  "Grade category",
  "Grade categories",
  [id, fk("course_id", "courses", "Course"), text("name", 80, "Name"), decimal("weight", "Weight (%)", 2), int("position", "Order", { default: 1 })],
  { keyField: "name" },
);

export const GRADE_ITEMS: Table = table(
  "grade_items",
  "Grade item",
  "Grade items",
  [
    id,
    fk("course_id", "courses", "Course"),
    fk("category_id", "grade_categories", "Category", true),
    fk("assignment_id", "assignments", "Assignment", true),
    text("title", 140, "Title"),
    decimal("out_of", "Out of", 2, opt),
    int("position", "Order", { default: 1 }),
    // Marked on paper and typed into the gradebook (E15m), not through grading a piece of work (E8).
    bool("typed", "Marks typed in the gradebook", false),
  ],
  { keyField: "title" },
);

export const GRADES: Table = table(
  "grades",
  "Grade",
  "Grades",
  [
    id,
    createdAt,
    fk("grade_item_id", "grade_items", "Grade item"),
    fk("course_id", "courses", "Course"),
    fk("person_id", "people", "Student"),
    decimal("mark", "Mark", 2, opt),
    markdown("comment", "Comment"),
    fk("attempt_id", "attempts", "Attempt", true),
    fk("submission_id", "submissions", "Submission", true),
    staffColumn("graded_by", "Graded by"),
    at("graded_at", "Graded", opt),
    bool("released", "Shown to the student", false),
  ],
  { unique: [["grade_item_id", "person_id"]] },
);

export const TEACHING_TABLES: Table[] = [
  STAFF,
  STAFF_PAYEES,
  COURSES,
  COURSE_STAFF,
  OFFERS,
  OFFER_COURSES,
  MODULES,
  LESSONS,
  LESSON_MEDIA,
  LESSON_PREREQUISITES,
  RUBRICS,
  ASSIGNMENTS,
  ATTEMPTS,
  SUBMISSIONS,
  PEER_ASSIGNMENTS,
  PEER_REVIEWS,
  GRADE_CATEGORIES,
  GRADE_ITEMS,
  GRADES,
];
