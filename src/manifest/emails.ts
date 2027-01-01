/**
 * The school's e-mail templates (P6), one per outbox kind (`mail.ts`), in every language the app ships.
 *
 * The layout is written once here; a language is only its words (`mail-words/<tag>.ts`), so no language can lose a
 * block another has. Each kind says what its marks read (`{COURSE}` → `{{course.title}}`), so a translator never
 * types a `{{…}}`. The engine draws the frame P6 draws (the school's mark and name, a card, plain text beside it,
 * light and dark, right to left for Arabic); a line that has nothing to say is left out by `showWhen`, never sent
 * empty.
 */
import { LOCALES, type Tag } from "./labels.ts";
import { KINDS, templateKey, type MailKind } from "./mail.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";
import type { MailWords } from "./mail-words/en-US.ts";

type Block = { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string }; otherwise?: string };
type Marks = Record<string, string>;

/** What every mail may read. */
const COMMON: Marks = {
  "{N}": "{{recipient.first_name}}",
  "{SCHOOL}": "{{practice.school_name}}",
  "{YEARS}": "{{practice.keep_years}}",
};

/** An invoice's marks (the Invoices shape's columns). */
const INVOICE: Marks = { "{NO}": "{{invoice.number}}", "{TOTAL}": "{{invoice.total.money}}", "{BALANCE}": "{{invoice.balance.money}}", "{DUE}": "{{invoice.due_on}}" };

/** Each kind's marks: the variables its words may name. */
const MARKS: Record<MailKind, Marks> = {
  enrolled: { "{COURSE}": "{{course.title}}", "{WHEN}": "{{purchase.start_now_at.date}}, {{purchase.start_now_at.time}}" },
  withdrawal_received: { "{COURSE}": "{{purchase.offer.title}}", "{WHEN}": "{{withdrawal.received_at.date}}, {{withdrawal.received_at.time}}", "{BY}": "{{withdrawal.refund_by}}" },
  withdrawal_outcome: {
    "{COURSE}": "{{purchase.offer.title}}",
    "{HELD}": "{{withdrawal.sessions_had}}",
    "{OF}": "{{withdrawal.sessions_of}}",
    "{REFUND}": "{{withdrawal.refund.money}}",
    "{DAY}": "{{withdrawal.refunded_at.date}}",
  },
  withdrawal_notice: {
    "{NO}": "{{notice.number}}",
    "{NAME}": "{{recipient.name}}",
    "{CONTRACT}": "{{notice.order_ref}}",
    "{WHEN}": "{{notice.received_at.date}}, {{notice.received_at.time}}",
  },
  course_changes: { "{COURSE}": "{{course.title}}", "{DAY}": "{{course.change_notice_at.date}}" },
  member_welcome: { "{PLAN}": "{{membership.plan.name}}" },
  member_failed: { "{PLAN}": "{{membership.plan.name}}" },
  member_ending: { "{PLAN}": "{{membership.plan.name}}", "{ENDS}": "{{membership.paid_through}}" },
  member_ended: { "{PLAN}": "{{membership.plan.name}}" },
  member_lapsed: { "{PLAN}": "{{membership.plan.name}}" },
  member_trial_soon: { "{PLAN}": "{{membership.plan.name}}", "{TRIAL}": "{{membership.trial_ends_at.date}}", "{PRICE}": "{{membership.plan.price.money}}" },
  member_price: { "{PLAN}": "{{membership.plan.name}}", "{MOVES}": "{{membership.price_moves_at.date}}", "{NEXTPRICE}": "{{membership.next_plan.price.money}}" },
  lessons_opened: { "{LESSON}": "{{release.lesson.title}}", "{CLASS}": "{{release.class.name}}", "{WHEN}": "{{release.opens_at.time}}" },
  class_changed: { "{CLASS}": "{{change.class.name}}", "{DAY}": "{{change.on_date}}" },
  recording_up: { "{CLASS}": "{{recording.class.name}}", "{DAY}": "{{recording.remove_on}}" },
  graded: { "{LESSON}": "{{grade.grade_item.title}}", "{COURSE}": "{{course.title}}" },
  answered: { "{COURSE}": "{{course.title}}" },
  announcement: { "{TITLE}": "{{announcement.title}}" },
  certificate: { "{COURSE}": "{{course.title}}", "{CODE}": "{{certificate.code}}" },
  certificate_revoked: { "{COURSE}": "{{course.title}}", "{CODE}": "{{certificate.code}}", "{REASON}": "{{certificate.revoked_reason}}" },
  report_card: { "{STUDENT}": "{{report_card.person.name}}", "{TERM}": "{{report_card.title}}" },
  absence: { "{STUDENT}": "{{attendance.person.name}}", "{CLASS}": "{{attendance.class.name}}", "{WHEN}": "{{attendance.session_at.date}}, {{attendance.session_at.time}}" },
  guardian_invite: { "{STUDENT}": "{{guardian_link.student.name}}", "{UNTIL}": "{{guardian_link.invite_ends_at.date}}" },
  student_invite: {},
  approval_asked: { "{STUDENT}": "{{approval.student.name}}", "{COURSE}": "{{course.title}}" },
  seat_invite: { "{COMPANY}": "{{seat_holder.seat.company}}" },
  waiting_place: { "{COURSE}": "{{course.title}}", "{UNTIL}": "{{waiting.offer_ends_at.date}}, {{waiting.offer_ends_at.time}}" },
  application_received: { "{PROGRAMME}": "{{application.programme.title}}" },
  application_decided: { "{PROGRAMME}": "{{application.programme.title}}" },
  post_hidden: { "{COURSE}": "{{course.title}}" },
  class_tomorrow: { "{CLASS}": "{{session.class.name}}", "{WHEN}": "{{session.starts_at.date}}, {{session.starts_at.time}}" },
  saved_class_opens: { "{COURSE}": "{{class.course.title}}", "{CLASS}": "{{class.name}}" },
  work_due: { "{WORK}": "{{assignment.title}}", "{COURSE}": "{{assignment.course.title}}", "{WHEN}": "{{assignment.due_at.date}}, {{assignment.due_at.time}}" },
  peer_feedback: { "{COURSE}": "{{peer_review.course.title}}" },
  guardian_week: { "{STUDENT}": "{{guardian_link.student.name}}" },
  questions_waiting: { "{COURSE}": "{{course.title}}", "{COUNT}": "{{course.questions_waiting}}" },
  to_grade: { "{COURSE}": "{{course.title}}", "{COUNT}": "{{course.to_grade}}" },
  post_reported: { "{COURSE}": "{{report.post.course.title}}", "{REASON}": "{{report.reason}}" },
  course_reviewed: { "{COURSE}": "{{course.title}}" },
  "invoice-sent": INVOICE,
  "invoice-rung-1": INVOICE,
  "invoice-rung-2": INVOICE,
  "invoice-rung-3": INVOICE,
  "payment-receipt": { "{NO}": "{{payment.document.number}}", "{AMOUNT}": "{{payment.amount.money}}", "{DAY}": "{{payment.paid_on}}" },
};

/** The kinds that go to staff (LA42): their footer says they teach here. */
const TO_STAFF = new Set<MailKind>(["questions_waiting", "to_grade", "post_reported", "course_reviewed"]);

/** The kinds a guardian reads about a student (their footer says why). */
const ABOUT_A_STUDENT: Partial<Record<MailKind, string>> = { absence: "{{attendance.person.name}}", approval_asked: "{{approval.student.name}}", guardian_week: "{{guardian_link.student.name}}" };

export function fillMarks(text: string, kind: MailKind): string {
  return text.replace(/\{[A-Z]+\}/g, (mark) => MARKS[kind][mark] ?? COMMON[mark] ?? mark);
}

/** A link on the school's own pages (`outbox.pages`): the customer side's front page and a path under it. */
const page = (path: string) => `{{booking_url}}${path}`;

function blocks(kind: MailKind, w: MailWords): Block[] {
  const f = (text: string) => fillMarks(text, kind);
  const heading = (text: string): Block => ({ block: "email.heading", id: "heading", data: { text: f(text) } });
  const para = (id: string, ...paras: string[]): Block => ({ block: "email.text", id, data: { paras: paras.map(f) } });
  const note = (id: string, text: string): Block => ({ block: "email.text", id, data: { paras: [f(text)], tone: "muted" } });
  const button = (label: string, url: string): Block => ({ block: "email.button", id: "button", data: { label: f(label), url } });
  const card = (id: string, kicker: string, ...rows: [string, string][]): Block => ({
    block: "email.tax-breakdown",
    id,
    data: { kicker: f(kicker), lines: rows.map(([label, amount]) => ({ label: f(label), amount: f(amount) })) },
  });
  const status = (text: string): Block => ({ block: "email.box", id: "status", data: { label: f(text) } });
  const when = (variable: string, block: Block, otherwise?: string): Block => ({ ...block, showWhen: { var: variable }, ...(otherwise === undefined ? {} : { otherwise: f(otherwise) }) });

  switch (kind) {
    case "enrolled": {
      const k = w.enrolled;
      return [
        heading(k.heading),
        card("course", "{COURSE}", [k.yours, k.yoursText]),
        when("purchase.price", card("paid", k.paid, [k.paid, "{{purchase.price.money}}"])),
        when("purchase.id", when("purchase.start_now_at", para("start-now", `${k.startNow}: ${k.startNowAsked}`), `${k.startNow}: ${k.startNowNot}`)),
        button(k.button, page("courses/{{course.id}}")),
      ];
    }
    case "withdrawal_received":
      return [heading(w.withdrawal_received.heading), para("body", w.withdrawal_received.body)];
    case "withdrawal_outcome": {
      const k = w.withdrawal_outcome;
      return [
        heading(k.heading),
        card("money", "{COURSE}", [k.paid, "{{purchase.price.money}}"], [k.refund, "{{withdrawal.refund.money}}"]),
        when("withdrawal.kept", card("kept", k.kept, [k.kept, "{{withdrawal.kept.money}}"])),
        when("withdrawal.refunded_at", para("outcome", k.refunded), k.refused),
        when("withdrawal.kept", note("started", k.startedNote)),
      ];
    }
    case "withdrawal_notice": {
      // The receipt (§ 356a BGB): what was sent, as it was typed, and the moment it arrived. No link: the reader may be anybody.
      const k = w.withdrawal_notice;
      return [heading(k.heading), para("body", k.body), card("declared", "{NO}", [k.name, "{NAME}"], [k.contract, "{CONTRACT}"], [k.received, "{WHEN}"]), para("after", k.after)];
    }
    case "course_changes":
      return [heading(w.course_changes.heading), para("body", w.course_changes.body), button(w.course_changes.button, page("courses/{{course.id}}"))];
    case "member_welcome": {
      const k = w.member_welcome;
      return [
        heading(k.heading),
        card("plan", "{PLAN}", [k.gives, "{{membership.plan.price.money}}"]),
        when("membership.renews_at", card("renews", k.renews, [k.renews, "{{membership.renews_at.date}}"])),
        button(k.button, page("learning")),
        note("note", k.note),
      ];
    }
    case "member_failed":
      return [heading(w.member_failed.heading), status(w.member_failed.status), para("body", w.member_failed.body), button(w.member_failed.button, page("membership"))];
    case "member_ending":
      return [heading(w.member_ending.heading), para("body", w.member_ending.body), button(w.member_ending.button, page("membership"))];
    case "member_ended":
      return [heading(w.member_ended.heading), para("body", w.member_ended.body), button(w.member_ended.button, page("membership"))];
    case "member_lapsed":
      return [heading(w.member_lapsed.heading), status(w.member_lapsed.status), button(w.member_lapsed.button, page("membership"))];
    case "member_trial_soon":
      return [heading(w.member_trial_soon.heading), para("body", w.member_trial_soon.body), button(w.member_trial_soon.button, page("membership"))];
    case "member_price":
      return [heading(w.member_price.heading), para("body", w.member_price.body), note("note", w.member_price.note), button(w.member_price.button, page("membership"))];
    case "lessons_opened":
      return [heading(w.lessons_opened.heading), para("body", w.lessons_opened.body), button(w.lessons_opened.button, page("lesson/{{release.lesson_id}}"))];
    case "class_changed": {
      const k = w.class_changed;
      return [
        heading(k.heading),
        card("change", "{CLASS}", [k.room, "{{change.room|—}}"]),
        when("change.note", para("note", `${k.note}: {{change.note}}`)),
        note("copy", k.guardianNote),
      ];
    }
    case "recording_up":
      return [heading(w.recording_up.heading), para("body", w.recording_up.body), button(w.recording_up.button, page("class"))];
    case "graded":
      return [heading(w.graded.heading), para("body", w.graded.body), button(w.graded.button, page("grades"))];
    case "answered":
      return [heading(w.answered.heading), para("body", w.answered.body), button(w.answered.button, page("courses/{{course.id}}"))];
    case "announcement":
      return [heading(w.announcement.heading), para("body", "{{announcement.body}}")];
    case "certificate": {
      const k = w.certificate;
      return [heading(k.heading), card("certificate", k.card, [k.course, "{COURSE}"], [k.code, "{CODE}"]), button(k.button, page("check/{{certificate.code}}"))];
    }
    case "certificate_revoked": {
      const k = w.certificate_revoked;
      return [heading(k.heading), para("body", k.body), when("certificate.revoked_reason", para("reason", k.reason)), note("note", k.note)];
    }
    case "report_card":
      return [heading(w.report_card.heading), para("body", w.report_card.body), button(w.report_card.button, page("report/{{report_card.id}}"))];
    case "absence":
      return [heading(w.absence.heading), para("body", w.absence.body), button(w.absence.button, page("students"))];
    case "student_invite":
      return [heading(w.student_invite.heading), para("body", w.student_invite.body), button(w.student_invite.button, "{{inviteLink}}"), note("note", w.student_invite.note)];
    case "guardian_invite":
      return [
        heading(w.guardian_invite.heading),
        para("body", w.guardian_invite.body),
        button(w.guardian_invite.button, "{{signInLink}}"),
        // LA43: an invitation the office gave an end says when it ends.
        when("guardian_link.invite_ends_at", note("ends", w.guardian_invite.ends)),
        note("note", w.guardian_invite.note),
      ];
    case "approval_asked":
      return [heading(w.approval_asked.heading), para("body", w.approval_asked.body), button(w.approval_asked.button, page("students"))];
    case "seat_invite":
      return [heading(w.seat_invite.heading), para("body", w.seat_invite.body), button(w.seat_invite.button, page("seat/{{seat_holder.id}}-{{seat_holder.code}}"))];
    case "waiting_place":
      return [heading(w.waiting_place.heading), para("body", w.waiting_place.body), button(w.waiting_place.button, page("courses/{{course.id}}"))];
    case "application_received":
      return [heading(w.application_received.heading), para("body", w.application_received.body)];
    case "application_decided":
      return [heading(w.application_decided.heading), para("body", w.application_decided.body), button(w.application_decided.button, page("account"))];
    case "invoice-sent":
    case "invoice-rung-1":
    case "invoice-rung-2":
    case "invoice-rung-3": {
      const k = w[kind];
      return [heading(k.heading), para("body", k.body), card("money", "{NO}", [k.heading, "{BALANCE}"]), button(k.button, page("account/money"))];
    }
    case "payment-receipt":
      return [heading(w["payment-receipt"].heading), para("body", w["payment-receipt"].body)];
    case "post_hidden":
      return [heading(w.post_hidden.heading), para("body", w.post_hidden.body)];
    case "class_tomorrow": {
      const k = w.class_tomorrow;
      // D19: a recorded class says so before it meets.
      return [heading(k.heading), para("body", k.body), when("session.recorded", note("recorded", k.recorded)), button(k.button, page("class"))];
    }
    case "saved_class_opens":
      return [heading(w.saved_class_opens.heading), para("body", w.saved_class_opens.body), button(w.saved_class_opens.button, page("courses/{{class.course_id}}"))];
    case "work_due":
      return [heading(w.work_due.heading), para("body", w.work_due.body), button(w.work_due.button, page("work"))];
    case "peer_feedback":
      return [heading(w.peer_feedback.heading), para("body", w.peer_feedback.body), button(w.peer_feedback.button, page("work"))];
    case "guardian_week":
      return [heading(w.guardian_week.heading), para("body", w.guardian_week.body), button(w.guardian_week.button, page("students"))];
    // To staff: what waits, and where; they open it on the staff side, which the mail does not link.
    case "questions_waiting":
      return [heading(w.questions_waiting.heading), para("body", w.questions_waiting.body)];
    case "to_grade":
      return [heading(w.to_grade.heading), para("body", w.to_grade.body)];
    case "post_reported":
      return [heading(w.post_reported.heading), para("body", w.post_reported.body)];
    case "course_reviewed":
      return [heading(w.course_reviewed.heading), para("body", w.course_reviewed.body)];
  }
}

/** The footer: the school, its address, and why the reader got this. */
function footer(kind: MailKind, w: MailWords): string {
  const why =
    kind === "guardian_invite"
      ? w.whyInvited
      : kind === "withdrawal_notice"
      ? w.whyNotice
      : TO_STAFF.has(kind)
        ? w.whyStaff
        : kind === "seat_invite"
        ? w.whySeat
        : ABOUT_A_STUDENT[kind] !== undefined
          ? w.whyGuardian.replace("{STUDENT}", ABOUT_A_STUDENT[kind])
          : w.why;
  return `{{practice.school_name}} · {{practice.address}}\n${fillMarks(why, kind)}`;
}

/** The invoice goes with the mail that sends it (the Invoices shape's printed invoice, LA62). */
const ATTACH: Partial<Record<MailKind, unknown>> = { "invoice-sent": { kind: "invoice", link: "invoice" } };

function content(kind: MailKind, w: MailWords) {
  const k = w[kind] as { subject: string; preview: string };
  return { subject: fillMarks(k.subject, kind), preheader: fillMarks(k.preview, kind), blocks: blocks(kind, w), footer: footer(kind, w) };
}

/** Every template, in every language. */
export function emailTemplates() {
  return KINDS.map((kind) => ({
    key: templateKey(kind),
    name: kind,
    ...(ATTACH[kind] === undefined ? {} : { attach: ATTACH[kind] }),
    locales: Object.fromEntries(LOCALES.map((tag: Tag) => [tag, content(kind, MAIL_WORDS[tag])])),
  }));
}
