/**
 * Whose rows are whose (`table.belongs`), so a teacher's role reaches their
 * own courses and classes and nobody else's (plan 92 §6).
 *
 *   - a course is its teachers' (listed in `course_staff`) and its
 *     open-teaching instructor's;
 *   - a class is its teachers' (`class_staff`) and its course's;
 *   - everything that hangs off a course or a class is whoever's that is.
 *
 * A staff row holds the person who signs in (`staff.user_id`), so each way
 * names it through `person`.
 */
const courseWays = [
  { through: { table: "course_staff", link: "course_id", user: "staff_id", person: "user_id" } },
  { column: "instructor_id", person: "user_id" },
];
const classWays = [{ through: { table: "class_staff", link: "class_id", user: "staff_id", person: "user_id" } }, { via: "course_id" }];
const viaCourse = [{ via: "course_id" }];
const viaClass = [{ via: "class_id" }];

/** The tables whose rows hang off a course. */
export const COURSE_ROWS = [
  "modules",
  "lessons",
  "lesson_media",
  "lesson_prerequisites",
  "rubrics",
  "assignments",
  "attempts",
  "submissions",
  "peer_assignments",
  "peer_reviews",
  "grade_categories",
  "grade_items",
  "grades",
  "enrolments",
  "progress",
  "notes",
  "posts",
  "rooms",
  "reviews_seen",
  "waiting_list",
];
/** The tables whose rows hang off a class. */
export const CLASS_ROWS = ["class_members", "class_releases", "timetable_slots", "timetable_changes", "sessions", "recordings", "attendance"];

/**
 * T15b: the rows a teacher writes from E6, E10 and E16 that hang off a course or a class through a link: an extension
 * through its assignment, an announcement through its course or its class (one to everyone, or to a year, is the
 * office's), a conversation through its course (one with none is the office's), a message through its conversation.
 */
export const TALK_ROWS = ["extensions", "announcements", "conversations", "conversation_messages"];

/**
 * T19b A1, A9: the rows of a class's school year a teacher writes (E15) and reads (S10's rooms): a report card through
 * its class (a year's card with no class stays the office's), its lines through the card's class and a report's
 * decision through the report's post (both copied: a row is two links from its teacher at most), a study room's
 * members through the room.
 */
export const REPORT_ROWS = ["report_cards", "report_card_lines", "report_decisions", "room_members"];

/**
 * LA47 (T19b A4): a person is a teacher's while they hold a place in one of the teacher's classes they have not left, or
 * an enrolment on one of the teacher's courses that has not ended; their absence notes, guardian links and year moves
 * follow them. A guardian is nobody's student: a teacher reads the guardian's name on the link (`guardian_name`).
 */
export const PERSON_ROWS = ["people", "absence_notes", "guardian_links", "year_moves"];
const personWays = [
  { through: { table: "class_members", link: "person_id", via: "class_id", while: { column: "left_on", isNull: true } } },
  { through: { table: "enrolments", link: "person_id", via: "course_id", while: { column: "state", in: ["active", "paused"] } } },
];

export const BELONGS: Record<string, unknown[]> = {
  courses: courseWays,
  classes: classWays,
  ...Object.fromEntries(COURSE_ROWS.map((ref) => [ref, viaCourse])),
  ...Object.fromEntries(CLASS_ROWS.map((ref) => [ref, viaClass])),
  // A report is about a post, which is its course's.
  reports: [{ via: "post_id" }],
  // A course's certificate is its course's (E14); a school year's (a report card's) is the office's alone.
  certificates: viaCourse,
  extensions: [{ via: "assignment_id" }],
  announcements: [{ via: "course_id" }, { via: "class_id" }],
  conversations: viaCourse,
  conversation_messages: [{ via: "conversation_id" }],
  report_cards: viaClass,
  report_card_lines: viaClass,
  report_decisions: [{ via: "post_id" }],
  // LA49: a progress row is also its enrolment's, so the enrolment's count of it is every row a teacher reaches; the
  // course's way stays for a row no enrolment links (a bundle's, a seat's).
  progress: [{ via: "course_id" }, { via: "enrolment_id" }],
  // So is an attendance mark (LA26): its enrolment's count of sessions had is every mark a teacher reaches.
  attendance: [...viaClass, { via: "enrolment_id" }],
  room_members: [{ via: "room_id" }],
  people: personWays,
  absence_notes: [{ via: "person_id" }],
  guardian_links: [{ via: "student_id" }],
  year_moves: [{ via: "person_id" }],
  // A staff row is the person who signs in as it; their payee link is theirs: an instructor's Earnings lines are reached
  // through it (`roles.ts`).
  staff: [{ column: "user_id" }],
  staff_payees: [{ column: "staff_id", person: "user_id" }],
};
