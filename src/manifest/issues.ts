/**
 * Rows Adminium makes when another moves (`issues`, plan 92 LA32; Adminium 0.4.0-rc.17).
 *
 * A certificate (D20, D54): made once per enrolment, when it completes, on a course that gives certificates and needs
 * no passed check (a course that needs one has its certificates issued by its teacher, E14). The code is Adminium's
 * (`CRT-` + 10); the title is the course's; it is valid from today for the course's months, or for ever.
 */
export const ISSUES = [
  {
    key: "certificate",
    when: { table: "enrolments", column: "complete", to: [1] },
    where: [
      { column: "course_id.certificate_on", in: [true] },
      { column: "course_id.certificate_needs_check", in: [false] },
    ],
    make: "certificates",
    link: "enrolment_id",
    values: {
      person_id: { from: "person_id" },
      course_id: { from: "course_id" },
      title: { from: "course_id.title" },
      issued_on: { today: true },
      expires_on: { today: true, months: "course_id.certificate_months" },
    },
  },
  // A member's course in a month (Q22 A, LA56): one per member, course and month, made by the first lesson completed
  // (watched long enough: a mark-done never counts for money, D46), the month by its moment on the school's calendar.
  // A lesson completed after a month is closed counts in the month it was completed in, never the closed one. Only a
  // lesson of a course the membership opened counts (its enrolment's way: the plan's or a credit's): one the member
  // bought pays its instructor through its own sale.
  {
    key: "course-month",
    when: { table: "progress", column: "reached", to: [1] },
    where: [{ column: "enrolment_id.way", in: ["membership", "credit"] }],
    make: "course_months",
    link: "first_progress_id",
    per: ["person_id", "course_id", "month"],
    values: { person_id: { from: "person_id" }, course_id: { from: "course_id" }, month: { monthOf: "completed_at" } },
  },
  // And each completed lesson's own row in its month, which the course month counts.
  {
    key: "lesson-month",
    when: { table: "progress", column: "reached", to: [1] },
    where: [{ column: "enrolment_id.way", in: ["membership", "credit"] }],
    make: "lesson_months",
    link: "progress_id",
    values: { person_id: { from: "person_id" }, course_id: { from: "course_id" }, month: { monthOf: "completed_at" } },
  },
  // A member's month (LA56): one per payment of a membership's period, with what was paid, shared at finance's close.
  {
    key: "member-month",
    when: { table: "payments", column: "period_kind", to: ["period"] },
    make: "member_months",
    link: "payment_id",
    values: {
      person_id: { from: "member_id" },
      month: { monthOf: "period_from" },
      amount: { from: "amount" },
      vat_rate: { from: "vat_rate" },
      fee: { from: "fee" },
      currency: { from: "currency" },
      paid_at: { from: "paid_at" },
      plan_id: { from: "plan_id" },
      plan_label: { from: "plan_label" },
    },
  },
];
