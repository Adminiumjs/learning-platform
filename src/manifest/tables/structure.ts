/**
 * Structure and results (plan 92 §7): programmes, years and terms, classes and
 * their timetable, live sessions, attendance, absence notes, applications,
 * report cards and certificates.
 *
 * Rules this group carries:
 *   - D19: a live session says whether it is recorded before it starts; the
 *     app keeps that the notice was shown before the student joined;
 *     recordings are served only through LA3, only to the class, and removed
 *     after the school's days (D28).
 *   - D21: an absence note takes "absent", "family" or "other", never a
 *     reason: "ill" is health data.
 *   - D23: meeting links are pasted; D24/LA20: attendance by a session code,
 *     checked in core.
 *   - D26: terms copy public holidays from a pasted list.
 *   - D53: the certificate check shows a minor's full name only by choice.
 *
 * Modules (D2): an academy and a school share programmes, terms, classes and
 * sessions, so those tables belong to no module (a table names one); their
 * pages are cut by module. Only what a school alone has — years, absence
 * notes, report cards — sits in `school`.
 */
import { at, bool, choice, createdAt, date, decimal, fk, hhmm, id, int, money, opt, stampNow, table, text, WEEKDAYS, type Column, type Table } from "../columns.ts";
import { l } from "../labels.ts";

function longText(ref: string, label: string): Column {
  return { ref, type: "text", label: l(label), nullable: true };
}
function staffColumn(ref: string, label: string): Column {
  return { ref, type: "text", maxLength: 64, nullable: true, label: l(label), rules: { staff: true } };
}

export const PROGRAMMES: Table = table(
  "programmes",
  "Programme",
  "Programmes",
  [
    id,
    createdAt,
    text("title", 140, "Title"),
    // A track of terms (an academy), or years with classes (a school).
    choice("kind", "Kind", { track: "Terms in a row", years: "School years" }, { default: "track" }),
    longText("description", "Description"),
    choice("state", "Status", { draft: "Draft", open: "Taking applications", running: "Running", ended: "Ended" }, {
      default: "draft",
      tones: { draft: "neutral", open: "info", running: "pos", ended: "neutral" },
    }),
    bool("applications_on", "Takes applications", false),
  ],
  { keyField: "title" },
);

export const YEAR_LEVELS: Table = table(
  "year_levels",
  "Year",
  "Years",
  [
    id,
    fk("programme_id", "programmes", "Programme"),
    text("name", 60, "Name"),
    int("position", "Order", { default: 1 }),
    // What the year teaches, in a line (O1), and its fee per term: what the term's invoices charge (O5).
    text("curriculum", 140, "Curriculum", opt),
    money("term_fee", "Fee per term", opt),
  ],
  { keyField: "name", module: "school" },
);

export const PROGRAMME_COURSES: Table = table(
  "programme_courses",
  "Course in a programme",
  "Courses in programmes",
  [
    id,
    fk("programme_id", "programmes", "Programme"),
    fk("course_id", "courses", "Course"),
    fk("year_level_id", "year_levels", "Year", true),
    int("position", "Order", { default: 1 }),
  ],
  { unique: [["programme_id", "course_id"]] },
);

export const TERMS: Table = table(
  "terms",
  "Term",
  "Terms",
  [
    id,
    text("name", 60, "Name"),
    text("school_year", 9, "School year", opt),
    date("starts_on", "Starts"),
    date("ends_on", "Ends"),
  ],
  { keyField: "name" },
);

/** Breaks and public holidays, pasted from a list (D26). */
export const TERM_BREAKS: Table = table(
  "term_breaks",
  "Break or holiday",
  "Breaks and holidays",
  [
    id,
    fk("term_id", "terms", "Term", true),
    text("name", 80, "Name"),
    choice("kind", "Kind", { break: "Break", holiday: "Public holiday" }, { default: "holiday" }),
    date("from_on", "From"),
    date("to_on", "To"),
  ],
  { keyField: "name" },
);

/** A course taught to a group in a term: its own teachers, room or meeting link, releases and roster. */
export const CLASSES: Table = table(
  "classes",
  "Class",
  "Classes",
  [
    id,
    createdAt,
    text("name", 80, "Name"),
    fk("course_id", "courses", "Course"),
    fk("term_id", "terms", "Term", true),
    fk("year_level_id", "year_levels", "Year", true),
    text("room", 40, "Room", opt),
    // The school's own meeting tool, pasted (D23).
    text("meeting_link", 500, "Meeting link", { ...opt, rules: { validation: { format: "url" } } }),
    int("places", "Places", opt),
    // Recorded live sessions (D19).
    bool("recorded", "Sessions are recorded", false),
    choice("state", "Status", { planned: "Planned", running: "Running", ended: "Ended" }, { default: "planned", tones: { planned: "info", running: "pos", ended: "neutral" } }),
  ],
  { keyField: "name" },
);

export const CLASS_MEMBERS: Table = table(
  "class_members",
  "Class member",
  "Class members",
  [
    id,
    fk("class_id", "classes", "Class"),
    fk("person_id", "people", "Student"),
    date("joined_on", "Joined", opt),
    date("left_on", "Left", opt),
    // Extra time on timed work (LA4), set by staff.
    int("extra_time", "Extra time (%)", opt),
    // D38: the latest due day of the place's fees that pause access and are not paid (`fee_invoices.pause_counts`).
    // Empty while there is none; the gate opens the place only while it is empty or not yet past.
    date("fee_due_on", "Fee due (access paused after)", { ...opt, rules: { rollup: { from: "fee_invoices", via: "place_id", latest: { of: "due_on", by: "due_on" }, where: { column: "pause_counts", eq: 1 } } } }),
  ],
  { unique: [["class_id", "person_id"]] },
);

export const CLASS_STAFF: Table = table(
  "class_staff",
  "Class teacher",
  "Class teachers",
  [
    id,
    fk("class_id", "classes", "Class"),
    fk("staff_id", "staff", "Staff member"),
    choice("role", "Role", { teacher: "Teacher", assistant: "Assistant", substitute: "Substitute" }, { default: "teacher" }),
    bool("grades", "May grade", true),
  ],
  { unique: [["class_id", "staff_id"]] },
);

/** A lesson released to one class on its own moment (LA1 per-class release). */
export const CLASS_RELEASES: Table = table(
  "class_releases",
  "Class release",
  "Class releases",
  [id, fk("class_id", "classes", "Class"), fk("lesson_id", "lessons", "Lesson"), at("opens_at", "Opens")],
  { unique: [["class_id", "lesson_id"]] },
);

/** More time for one student on one piece of work (§4.6). */
export const EXTENSIONS: Table = table(
  "extensions",
  "Extension",
  "Extensions",
  [
    id,
    createdAt,
    fk("assignment_id", "assignments", "Assignment"),
    fk("person_id", "people", "Student"),
    at("until", "New due time"),
    choice("state", "Status", { asked: "Asked", granted: "Granted", refused: "Refused" }, { default: "asked", tones: { asked: "info", granted: "pos", refused: "neutral" } }),
    staffColumn("decided_by", "Decided by"),
  ],
  { unique: [["assignment_id", "person_id"]] },
);

export const TIMETABLE_SLOTS: Table = table(
  "timetable_slots",
  "Timetable slot",
  "Timetable",
  [
    id,
    fk("class_id", "classes", "Class"),
    choice("weekday", "Weekday", WEEKDAYS),
    hhmm("starts", "Starts"),
    hhmm("ends", "Ends"),
    text("room", 40, "Room", opt),
  ],
);

/** A one-off change to the timetable (O2): moved, another room, a substitute, cancelled. */
export const TIMETABLE_CHANGES: Table = table(
  "timetable_changes",
  "Timetable change",
  "Timetable changes",
  [
    id,
    createdAt,
    fk("class_id", "classes", "Class"),
    fk("slot_id", "timetable_slots", "Slot", true),
    date("on_date", "On"),
    choice("kind", "Change", { room: "Another room", substitute: "A substitute", moved: "Moved", cancelled: "Cancelled" }),
    text("room", 40, "Room", opt),
    fk("staff_id", "staff", "Substitute", true),
    hhmm("starts", "Starts", true),
    hhmm("ends", "Ends", true),
    text("note", 300, "Note", opt),
  ],
);

/** A live session of a class (D19, D24, D25). */
export const SESSIONS: Table = table(
  "sessions",
  "Live session",
  "Live sessions",
  [
    id,
    fk("class_id", "classes", "Class"),
    fk("course_id", "courses", "Course"),
    fk("lesson_id", "lessons", "Lesson", true),
    int("n", "Session"),
    // The class's name, copied in: what a learner's calendar feed calls the session (LA7).
    text("title", 80, "Title", { ...opt, rules: { copy: { via: "class_id", from: "name" } } }),
    at("starts_at", "Starts"),
    at("ends_at", "Ends"),
    // The code students type to mark themselves present (LA20, D24): a new one each time staff show it.
    text("code", 16, "Session code", { ...opt, rules: { code: { length: 6, renew: { on: { column: "code_opened_at", changed: true } } } } }),
    at("code_opened_at", "Code shown", opt),
    text("meeting_link", 500, "Meeting link", { ...opt, rules: { validation: { format: "url" } } }),
    bool("recorded", "Recorded", false),
    choice("state", "Status", { planned: "Planned", live: "Live", done: "Done", cancelled: "Cancelled" }, {
      default: "planned",
      tones: { planned: "info", live: "accent", done: "neutral", cancelled: "neutral" },
    }),
  ],
  { unique: [["class_id", "n"]] },
);

/** A session's recording (D19): a link from the meeting tool or an uploaded file, removed on its day (D28). */
export const RECORDINGS: Table = table(
  "recordings",
  "Recording",
  "Recordings",
  [
    id,
    createdAt,
    fk("session_id", "sessions", "Session"),
    fk("class_id", "classes", "Class"),
    choice("kind", "Kind", { link: "Link from the meeting tool", file: "Uploaded file" }),
    text("link", 500, "Link", { ...opt, rules: { validation: { format: "url" } } }),
    text("file", 500, "File", { ...opt, rules: { file: { accept: ["mp4", "webm", "mp3"], maxBytes: 100 * 1024 * 1024 } } }),
    date("remove_on", "Removed on"),
  ],
);

export const ATTENDANCE: Table = table(
  "attendance",
  "Attendance",
  "Attendance",
  [
    id,
    fk("session_id", "sessions", "Session"),
    // The session's class, copied in: a student names the session only.
    fk("class_id", "classes", "Class", false, { rules: { copy: { via: "session_id", from: "class_id" } } }),
    fk("person_id", "people", "Student"),
    // The session's start, copied in: when the mark was made, for a guardian's weekly summary (G2, LA10).
    at("session_at", "Session", { ...opt, rules: { copy: { via: "session_id", from: "starts_at" } } }),
    // The session's course, and the student's enrolment on it, matched by Adminium: a session had counts on the
    // enrolment, and so on the purchase it came from (what a service keeps on withdrawal, D55).
    fk("course_id", "courses", "Course", true, { rules: { copy: { via: "session_id", from: "course_id" } } }),
    fk("enrolment_id", "enrolments", "Enrolment", true, { rules: { linkBy: { table: "enrolments", on: [{ column: "person_id", equals: "person_id" }, { column: "course_id", equals: "course_id" }] } } }),
    choice("mark", "Mark", { present: "Present", late: "Late", absent: "Absent", excused: "Excused" }, {
      tones: { present: "pos", late: "warn", absent: "danger", excused: "neutral" },
    }),
    int("had", "Session had", { default: 0, rules: { formula: { if: [{ or: [{ eq: ["mark", "present"] }, { eq: ["mark", "late"] }] }, 1, 0] } } }),
    // By the session code (LA20), or marked by staff.
    choice("by", "Marked by", { code: "Session code", staff: "Staff" }, { default: "staff" }),
    // The "this session is recorded" notice, shown before joining (D19): stamped when the student marks themself
    // present by the code, which they do from the join screen that shows it.
    at("recorded_notice_at", "Saw the recording notice", { ...opt, rules: stampNow("by", ["code"]) }),
  ],
  { unique: [["session_id", "person_id"]] },
);

/** An absence note from a student or a guardian (D21): no reason needed. */
export const ABSENCE_NOTES: Table = table(
  "absence_notes",
  "Absence note",
  "Absence notes",
  [
    id,
    createdAt,
    fk("person_id", "people", "Student"),
    fk("guardian_id", "people", "Sent by guardian", true),
    date("from_on", "From"),
    date("to_on", "To"),
    choice("reason", "Reason", { absent: "Absent", family: "Family", other: "Other" }, { default: "absent" }),
    text("note", 300, "Note", opt),
    staffColumn("seen_by", "Seen by"),
    at("seen_at", "Seen", opt),
  ],
  { module: "school" },
);

export const APPLICATIONS: Table = table(
  "applications",
  "Application",
  "Applications",
  [
    id,
    createdAt,
    fk("person_id", "people", "Applicant"),
    fk("programme_id", "programmes", "Programme"),
    fk("term_id", "terms", "Term", true),
    choice("state", "Status", { sent: "Sent", accepted: "Accepted", refused: "Refused", withdrawn: "Withdrawn" }, {
      default: "sent",
      tones: { sent: "info", accepted: "pos", refused: "neutral", withdrawn: "neutral" },
    }),
    // The answers, kept by Forms (slice 5 links it).
    { ref: "response_id", type: "text", maxLength: 36, nullable: true, label: l("Answers"), rules: { addOnLink: { addOn: "forms", table: "answers" } } },
    at("decided_at", "Decided", { ...opt, rules: stampNow("state", ["accepted", "refused"]) }),
    staffColumn("decided_by", "Decided by"),
  ],
);

export const REPORT_CARDS: Table = table(
  "report_cards",
  "Report card",
  "Report cards",
  [
    id,
    createdAt,
    fk("person_id", "people", "Student"),
    fk("class_id", "classes", "Class", true),
    fk("term_id", "terms", "Term", true),
    text("title", 140, "Title"),
    choice("scale", "Scale", { percent: "Percent", twenty: "0–20", letters: "Letters" }, { default: "percent" }),
    decimal("pass_mark", "Pass mark", 2, opt),
    decimal("attendance", "Attendance (%)", 1, opt),
    longText("comment", "Comment"),
    text("outcome", 140, "Outcome", opt),
    choice("state", "Status", { draft: "Draft", published: "Published" }, { default: "draft", tones: { draft: "neutral", published: "pos" } }),
    at("published_at", "Published", { ...opt, rules: stampNow("state", ["published"]) }),
    date("due_on", "Due", opt),
    staffColumn("teacher", "Teacher"),
  ],
  { module: "school" },
);

export const REPORT_CARD_LINES: Table = table(
  "report_card_lines",
  "Report card line",
  "Report card lines",
  [
    id,
    fk("report_card_id", "report_cards", "Report card"),
    // T19b A1: the card's class, so a teacher's own lines are two links from them, not three.
    fk("class_id", "classes", "Class", true, { rules: { copy: { via: "report_card_id", from: "class_id", mode: "always" } } }),
    // The card's student: a hold on them keeps the lines with the card (`record-classes.ts`).
    fk("person_id", "people", "Student", true, { rules: { copy: { via: "report_card_id", from: "person_id", mode: "always" } } }),
    text("area", 80, "Area"),
    decimal("mark", "Mark", 2, opt),
    text("comment", 500, "Comment", opt),
    int("position", "Order", { default: 1 }),
  ],
  { module: "school" },
);

/** A certificate (D20, D53, LA8): checked publicly by its code, the name by the person's choice. */
export const CERTIFICATES: Table = table(
  "certificates",
  "Certificate",
  "Certificates",
  [
    id,
    createdAt,
    text("code", 16, "Code", { unique: true, rules: { code: { prefix: "CRT-", length: 10 } } }),
    fk("person_id", "people", "Student"),
    // The holder's name as it was when the certificate was given: a name changed later changes no certificate. The school
    // may correct it.
    text("full_name", 120, "Holder's name", { ...opt, rules: { copy: { via: "person_id", from: "name" } } }),
    // What the check shows of it (D53, LA52): the initials, or the full name while the holder chooses so.
    text("shown_as", 8, "Name on the check", { ...opt, rules: { copy: { via: "person_id", from: "certificate_name", mode: "always", follow: true } } }),
    text("holder_name", 120, "Holder's name on the check", { ...opt, rules: { formula: { if: [{ eq: ["shown_as", "full"] }, "full_name", { initials: "full_name" }] } } }),
    fk("course_id", "courses", "Course", true),
    fk("report_card_id", "report_cards", "Report card", true),
    // The enrolment whose completion made it (LA32): one certificate per enrolment, however often it completes.
    fk("enrolment_id", "enrolments", "Enrolment", true),
    text("title", 140, "Title"),
    date("issued_on", "Issued"),
    // Who gave it, when the school did by hand; empty on one Adminium made as the course was completed.
    text("issued_by", 120, "Issued by", opt),
    // Expiry (§4.6): set when it is issued, from the course's months; empty = never. Changing a course's months later
    // never moves a certificate already issued.
    date("expires_on", "Valid until", opt),
    at("revoked_at", "Revoked", opt),
    // Revoked with a reason the student is sent (E14s); the check page says only "Revoked by the school" and the date.
    text("revoked_reason", 500, "Why it was revoked", opt),
    text("revoked_by", 120, "Revoked by", opt),
  ],
);

export const STRUCTURE_TABLES: Table[] = [
  PROGRAMMES,
  YEAR_LEVELS,
  PROGRAMME_COURSES,
  TERMS,
  TERM_BREAKS,
  CLASSES,
  CLASS_MEMBERS,
  CLASS_STAFF,
  CLASS_RELEASES,
  EXTENSIONS,
  TIMETABLE_SLOTS,
  TIMETABLE_CHANGES,
  SESSIONS,
  RECORDINGS,
  ATTENDANCE,
  ABSENCE_NOTES,
  APPLICATIONS,
  REPORT_CARDS,
  REPORT_CARD_LINES,
  CERTIFICATES,
];
