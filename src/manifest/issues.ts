/**
 * Rows Adminium makes when another moves (`issues`, plan 92 LA32; Adminium 0.4.0-rc.17).
 *
 * A certificate: made once per enrolment on a course that gives certificates, when `certify` says so
 * (`tables/access.ts`): the learner earned it by finishing its last lesson, or its teacher or the head gave it by hand
 * (E14). Whoever gives it says only yes: the title, the day, the code (`CRT-` + 10) and how long it is valid are
 * Adminium's, from the course.
 */
export const ISSUES = [
  // A course paid in parts (D36). While its parts are being paid it is the membership's: an unlock of the course, made
  // when the first part is paid, open only while the membership is current (a missed part closes it, progress kept).
  {
    key: "parts-open",
    when: { table: "memberships", column: "status", to: ["active"] },
    where: [{ column: "in_parts", in: [1] }],
    make: "course_unlocks",
    link: "membership_id",
    per: ["person_id", "course_id", "period"],
    values: { person_id: { from: "person_id" }, course_id: { from: "parts_course_id" }, period: { from: "unlock_code" }, kind: { from: "parts_way" } },
  },
  // Every part paid, the membership over: the course is the buyer's for good, an enrolment as a full purchase leaves. A
  // membership that ends with parts unpaid makes none, and its unlock closes with it.
  {
    key: "parts-kept",
    when: { table: "memberships", column: "status", to: ["ended"] },
    where: [{ column: "parts_done", in: [1] }],
    make: "enrolments",
    link: "membership_id",
    per: ["person_id", "course_id"],
    values: { person_id: { from: "person_id" }, course_id: { from: "parts_course_id" }, way: { from: "parts_way" }, written_by: { from: "parts_by" }, starts_at: { from: "joined_at" } },
  },
  {
    key: "certificate",
    when: { table: "enrolments", column: "certify", to: [1, 2] },
    where: [{ column: "course_id.certificate_on", in: [true] }],
    make: "certificates",
    link: "enrolment_id",
    values: {
      person_id: { from: "person_id" },
      course_id: { from: "course_id" },
      title: { from: "course_id.title" },
      issued_on: { today: true },
      expires_on: { today: true, months: "course_id.certificate_months" },
      issued_by: { from: "certified_by" },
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
    values: { person_id: { from: "person_id" }, course_id: { from: "course_id" }, month: { monthOf: "reached_at" } },
  },
  // And each completed lesson's own row in its month, which the course month counts.
  {
    key: "lesson-month",
    when: { table: "progress", column: "reached", to: [1] },
    where: [{ column: "enrolment_id.way", in: ["membership", "credit"] }],
    make: "lesson_months",
    link: "progress_id",
    values: { person_id: { from: "person_id" }, course_id: { from: "course_id" }, month: { monthOf: "reached_at" } },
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
  // A course bought and paid (S5, the purchase door; or a payment the office records): its enrolment, the learner's
  // (the buyer's when bought on the school's pages), made when the purchase moves to paid. A bundle opens through its
  // purchase (gates).
  {
    key: "paid-course",
    when: { table: "purchases", column: "state", to: ["paid"] },
    where: [{ column: "offer_id.bundle", in: [false] }],
    make: "enrolments",
    link: "purchase_id",
    per: ["person_id", "course_id"],
    values: {
      person_id: { from: "opens_for" },
      course_id: { from: "course_id" },
      way: { from: "opens_way" },
      written_by: { from: "opens_by" },
      starts_at: { from: "paid_at" },
    },
  },
  // A guardian's yes to a minor's purchase (D39, LA10): the guardian's purchase for the student, which they then pay
  // on the pay page from their own session; paid, it opens the course for the student.
  {
    key: "approved-purchase",
    when: { table: "approvals", column: "state", to: ["approved"] },
    make: "purchases",
    link: "approval_id",
    values: {
      buyer_id: { from: "guardian_id" },
      learner_id: { from: "student_id" },
      opens_for: { from: "student_id" },
      offer_id: { from: "offer_id" },
      start_now_at: { from: "start_now_at" },
    },
  },
];
