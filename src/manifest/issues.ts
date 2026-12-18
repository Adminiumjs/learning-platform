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
];
