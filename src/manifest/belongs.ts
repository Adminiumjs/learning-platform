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
  "share_rules",
  "waiting_list",
];
/** The tables whose rows hang off a class. */
export const CLASS_ROWS = ["class_members", "class_releases", "timetable_slots", "timetable_changes", "sessions", "recordings", "attendance"];

export const BELONGS: Record<string, unknown[]> = {
  courses: courseWays,
  classes: classWays,
  ...Object.fromEntries(COURSE_ROWS.map((ref) => [ref, viaCourse])),
  ...Object.fromEntries(CLASS_ROWS.map((ref) => [ref, viaClass])),
  // A report is about a post, which is its course's.
  reports: [{ via: "post_id" }],
  // A course's certificate is its course's (E14); a school year's (a report card's) is the office's alone.
  certificates: viaCourse,
};
