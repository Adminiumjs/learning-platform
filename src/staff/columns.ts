/**
 * Every column of the app's tables that is not plain text, by kind: n a number (int, decimal, money, a link), b a
 * yes/no, j JSON, d a calendar day, t an instant. Written out (not read from `manifest.json`, which carries every
 * label in eight languages) so the staff page stays small; `columns.test.ts` holds it to the manifest.
 */
export type ColumnKind = "n" | "b" | "j" | "d" | "t";

export const COLUMN_KINDS: Readonly<Record<string, Readonly<Record<string, ColumnKind>>>> = {
  settings: {id:"n",minimum_age:"n",age_of_majority:"n",keep_years:"n",keep_signed_in_days:"n",idle_days:"n",recordings_keep_days:"n",academy_pass:"n",school_pass:"n",grace_days:"n",vat_rate:"n",prices_include_vat:"b",complete_share:"n",fernusg_notice:"b",affiliates_on:"b",affiliate_rate:"n",affiliate_hold_days:"n",instructor_share:"n",peer_review_on:"b",reminder_hours:"n",study_rooms_on:"b",reviews_on:"b",sells_eu:"b",eu_on:"n"},
  people: {id:"n",created_at:"t",waiting_since:"t",age_confirmed:"b",too_young:"b",birth_date:"d",minor:"b",invited_at:"t",bounced_at:"t",bill_private:"b"},
  invitations: {id:"n",created_at:"t",person_id:"n"},
  sign_ups: {id:"n",created_at:"t",seat_holder_id:"n",person_id:"n"},
  first_visits: {id:"n",created_at:"t",person_id:"n",minor:"b",age_confirmed:"b"},
  guardian_links: {id:"n",created_at:"t",guardian_id:"n",student_id:"n",guardian_proved_at:"t",student_accepted_at:"t",office_confirmed_at:"t",ended_at:"t",invite_ends_at:"t"},
  affiliates: {id:"n",created_at:"t",person_id:"n",rate:"n",tax_business:"b",tax_data_at:"t",payee_id:"n"},
  consents: {id:"n",created_at:"t",person_id:"n",given_at:"t",withdrawn_at:"t"},
  staff: {id:"n",created_at:"t",active:"b",has_second_factor:"b",tax_data_at:"t"},
  staff_payees: {id:"n",staff_id:"n",payee_id:"n"},
  courses: {id:"n",created_at:"t",open:"b",free_signup:"b",credit_able:"b",instructor_id:"n",published_at:"t",change_notice_at:"t",retires_on:"t",drip_days:"n",certificate_needs_check:"b",lessons:"n",certificate_on:"b",certificate_months:"n",pass_mark:"n",places:"n",waiting_list_on:"b",reviews_on:"b",records_sessions:"b",self_study:"b",reminder_hours:"n",questions_waiting:"n",has_questions:"n",to_grade:"n",has_to_grade:"n"},
  course_staff: {id:"n",course_id:"n",staff_id:"n",grades:"b"},
  offers: {id:"n",created_at:"t",course_id:"n",bundle:"b",price:"n",parts:"n",part_price:"n",sessions:"n",materials:"n",lowest_30d:"n",price_since:"t",on_sale_from:"t",on_sale_until:"t",seats:"b"},
  offer_courses: {id:"n",offer_id:"n",course_id:"n"},
  modules: {id:"n",course_id:"n",position:"n"},
  lessons: {id:"n",created_at:"t",course_id:"n",begun:"n",module_id:"n",position:"n",minutes:"n",preview:"b",opens_at:"t",needs_check:"b",finish:"n",watch_minutes:"n",course_open:"b"},
  lesson_media: {id:"n",lesson_id:"n",course_id:"n",course_open:"b",seconds:"n",position:"n"},
  lesson_prerequisites: {id:"n",course_id:"n",lesson_id:"n",needs_lesson_id:"n"},
  rubrics: {id:"n",course_id:"n",criteria:"j"},
  assignments: {id:"n",created_at:"t",course_id:"n",lesson_id:"n",opens_at:"t",due_at:"t",opened_live_at:"t",points:"n",rubric_id:"n",attempts:"n",minutes:"n",pool_draw:"n",locked:"b",peer_count:"n",peer_ends_at:"t",late_allowed:"b"},
  attempts: {id:"n",created_at:"t",assignment_id:"n",course_id:"n",person_id:"n",n:"n",started_at:"t",ends_at:"t",extra_time:"n",handed_in_at:"t",score:"n",score_of:"n",essay_waiting:"b",passed:"b",lesson_id:"n",progress_id:"n",counts:"n",answers:"j"},
  submissions: {id:"n",created_at:"t",assignment_id:"n",course_id:"n",person_id:"n",files:"j",saved_at:"t",handed_in_at:"t",late:"b"},
  peer_assignments: {id:"n",assignment_id:"n",course_id:"n",submission_id:"n",reviewer_id:"n",due_at:"t"},
  peer_reviews: {id:"n",created_at:"t",peer_assignment_id:"n",course_id:"n",reviewer_id:"n",submitted_at:"t",hidden:"b"},
  grade_categories: {id:"n",course_id:"n",weight:"n",position:"n"},
  grade_items: {id:"n",course_id:"n",category_id:"n",assignment_id:"n",out_of:"n",position:"n",typed:"b"},
  grades: {id:"n",created_at:"t",grade_item_id:"n",course_id:"n",person_id:"n",mark:"n",attempt_id:"n",submission_id:"n",graded_at:"t",released:"b"},
  programmes: {id:"n",created_at:"t",applications_on:"b"},
  year_levels: {id:"n",programme_id:"n",position:"n",term_fee:"n"},
  programme_courses: {id:"n",programme_id:"n",course_id:"n",year_level_id:"n",position:"n"},
  terms: {id:"n",starts_on:"d",ends_on:"d"},
  term_breaks: {id:"n",term_id:"n",from_on:"d",to_on:"d"},
  classes: {id:"n",created_at:"t",course_id:"n",term_id:"n",year_level_id:"n",places:"n",recorded:"b"},
  class_members: {id:"n",class_id:"n",person_id:"n",joined_on:"d",left_on:"d",extra_time:"n",fee_due_on:"d"},
  class_staff: {id:"n",class_id:"n",staff_id:"n",grades:"b"},
  class_releases: {id:"n",class_id:"n",lesson_id:"n",opens_at:"t"},
  extensions: {id:"n",created_at:"t",assignment_id:"n",person_id:"n",until:"t"},
  timetable_slots: {id:"n",class_id:"n"},
  timetable_changes: {id:"n",created_at:"t",class_id:"n",slot_id:"n",on_date:"d",staff_id:"n"},
  sessions: {id:"n",class_id:"n",course_id:"n",lesson_id:"n",n:"n",starts_at:"t",ends_at:"t",code_opened_at:"t",recorded:"b"},
  recordings: {id:"n",created_at:"t",session_id:"n",class_id:"n",remove_on:"d"},
  attendance: {id:"n",session_id:"n",class_id:"n",person_id:"n",session_at:"t",course_id:"n",enrolment_id:"n",had:"n",recorded_notice_at:"t"},
  absence_notes: {id:"n",created_at:"t",person_id:"n",guardian_id:"n",from_on:"d",to_on:"d",seen_at:"t"},
  applications: {id:"n",created_at:"t",person_id:"n",programme_id:"n",term_id:"n",decided_at:"t"},
  report_cards: {id:"n",created_at:"t",person_id:"n",class_id:"n",term_id:"n",pass_mark:"n",attendance:"n",published_at:"t",due_on:"d"},
  report_card_lines: {id:"n",report_card_id:"n",class_id:"n",person_id:"n",mark:"n",position:"n"},
  certificates: {id:"n",created_at:"t",person_id:"n",course_id:"n",report_card_id:"n",enrolment_id:"n",issued_on:"d",expires_on:"d",revoked_at:"t"},
  enrolments: {id:"n",created_at:"t",person_id:"n",course_id:"n",class_id:"n",purchase_id:"n",bought:"n",bought_in_parts:"n",bought_at:"t",parts_paid_at:"t",is_bought:"n",bought_since_shut:"n",held_since_shut:"n",bought_since_end:"n",school_end:"t",reopened_at:"t",reopened:"n",past_its_end:"n",purchase_open:"n",opens_alone:"n",seat_holder_id:"n",membership_id:"n",starts_at:"t",ends_at:"t",ended_at:"t",paused_at:"t",lessons_done:"n",lessons_of:"n",sessions_had:"n",complete:"n",completed_at:"t",stands:"n",gives_certificate:"b",needs_check:"b",earns:"n",earned:"n",certify_asked:"b",certify:"n"},
  course_unlocks: {id:"n",created_at:"t",person_id:"n",course_id:"n",membership_id:"n",recalled_at:"t"},
  seats: {id:"n",created_at:"t",buyer_id:"n",offer_id:"n",count:"n",invoice_id:"n",opened_at:"t"},
  seat_holders: {id:"n",created_at:"t",seat_id:"n",person_id:"n",invited_at:"t",accepted_at:"t",removed_at:"t",moved_at:"t"},
  waiting_list: {id:"n",created_at:"t",course_id:"n",class_id:"n",person_id:"n",offered_at:"t",offer_ends_at:"t"},
  saved_courses: {id:"n",created_at:"t",person_id:"n",course_id:"n",saved:"b"},
  progress: {id:"n",person_id:"n",course_id:"n",lesson_id:"n",enrolment_id:"n",seconds:"n",position:"n",marked_done_at:"t",minutes:"n",finish:"n",facts_asked_at:"t",minutes_now:"n",finish_now:"n",reached:"n",reached_at:"t",checks_passed:"n",done:"n",completed_at:"t",done_before:"b",earned:"n",seen_at:"t",counted_at:"t"},
  notes: {id:"n",created_at:"t",person_id:"n",course_id:"n",lesson_id:"n",at_second:"n",removed_at:"t"},
  approvals: {id:"n",created_at:"t",student_id:"n",asked_guardian_id:"n",guardian_id:"n",offer_id:"n",course_id:"n",decided_at:"t",start_now_at:"t"},
  year_moves: {id:"n",created_at:"t",person_id:"n",from_year_id:"n",to_year_id:"n"},
  rooms: {id:"n",created_at:"t",class_id:"n",course_id:"n",open:"b",members:"n"},
  room_members: {id:"n",room_id:"n",person_id:"n"},
  posts: {id:"n",created_at:"t",course_id:"n",lesson_id:"n",room_id:"n",parent_id:"n",person_id:"n",hidden:"b",answered_at:"t",waiting:"n"},
  reports: {id:"n",created_at:"t",post_id:"n",reporter_id:"n"},
  report_decisions: {id:"n",created_at:"t",report_id:"n",post_id:"n",reporter_id:"n"},
  announcements: {id:"n",created_at:"t",course_id:"n",class_id:"n",year_level_id:"n",sent_at:"t"},
  conversations: {id:"n",created_at:"t",person_id:"n",course_id:"n",copies_guardian:"b"},
  conversation_messages: {id:"n",created_at:"t",conversation_id:"n",person_id:"n",read_at:"t"},
  reviews_seen: {id:"n",course_id:"n",created_at:"t"},
  purchases: {id:"n",created_at:"t",buyer_id:"n",learner_id:"n",for_other:"n",opens_for:"n",offer_id:"n",sold_at:"t",buyer_aged:"b",may_sell:"n",price:"n",vat_rate:"n",vat:"n",net:"n",parts:"n",parts_paid:"n",start_now_at:"t",company:"b",no_right:"n",sessions_of:"n",sessions_had:"n",kept:"n",refund:"n",legal_accepted_at:"t",referral_id:"n",affiliate_id:"n",approval_id:"n",course_id:"n",course_enrolment_id:"n",opens:"n",was_paid:"n",first_paid_at:"t",paid:"n",due:"n",buyer_minor:"b",pay_open:"n",paid_at:"t"},
  payments: {id:"n",created_at:"t",purchase_id:"n",period_id:"n",amount:"n",part:"n",paid_at:"t",fee:"n",refunded:"n",voided:"b",course_id:"n",offer_id:"n",vat_rate:"n",plan_id:"n",vat:"n",member_id:"n",period_from:"d"},
  money_events: {id:"n",created_at:"t",payment_id:"n",amount:"n",at:"t",member_month_id:"n"},
  withdrawals: {id:"n",created_at:"t",purchase_id:"n",person_id:"n",received_at:"t",refund_by:"t",sessions_had:"n",sessions_of:"n",kept:"n",refund:"n",refunded_at:"t"},
  withdrawal_notices: {id:"n",number_seq:"n",received_at:"t",order_id:"n",checked:"b",checked_at:"t"},
  referrals: {id:"n",created_at:"t",affiliate_id:"n",person_id:"n",affiliate_person_id:"n",own:"n",payable_at:"t"},
  outbox: {id:"n",person_id:"n",course_id:"n",purchase_id:"n",enrolment_id:"n",withdrawal_id:"n",notice_id:"n",membership_id:"n",release_id:"n",change_id:"n",recording_id:"n",grade_id:"n",post_id:"n",announcement_id:"n",certificate_id:"n",report_card_id:"n",attendance_id:"n",guardian_link_id:"n",approval_id:"n",seat_holder_id:"n",waiting_id:"n",application_id:"n",session_id:"n",class_id:"n",assignment_id:"n",peer_review_id:"n",report_id:"n",invited_id:"n",invitation_id:"n",invoice_id:"n",payment_id:"n",due_at:"t",sent_at:"t",created_at:"t"},
  membership_plans: {id:"n",created_at:"t",price:"n",period_count:"n",credits:"n",trial_days:"n",trial_notice_hours:"n",joining_fee:"n",max_periods:"n",parts_course_id:"n",minimum_periods:"n",active:"b",sort:"n"},
  plan_courses: {id:"n",plan_id:"n",course_id:"n"},
  memberships: {id:"n",person_id:"n",plan_id:"n",next_plan_id:"n",paid_through:"d",renews_at:"t",trial_ends_at:"t",pauses_at:"t",price_moves_at:"t",terms_accepted_at:"t",early_start:"b",joined_at:"t",parts_course_id:"n",parts_of:"n",parts_paid:"n",in_parts:"n",parts_done:"n",agreed_at:"t",course_enrolment_id:"n",parts_kept:"n",parts_were_kept:"n",parts_kept_at:"t"},
  membership_periods: {id:"n",membership_id:"n",person_id:"n",plan_id:"n",starts_on:"d",ends_on:"d",amount:"n",due:"n",created_at:"t"},
  member_months: {id:"n",payment_id:"n",person_id:"n",month:"d",amount:"n",vat_rate:"n",vat:"n",fee:"n",paid_at:"t",plan_id:"n",closed:"b",closed_at:"t",rest:"n",rest_vat:"n"},
  course_months: {id:"n",person_id:"n",course_id:"n",month:"d",first_progress_id:"n",lessons:"n",member_month_id:"n",slice:"n",slice_vat:"n"},
  lesson_months: {id:"n",progress_id:"n",person_id:"n",course_id:"n",month:"d",course_month_id:"n"},
  fee_quotes: {id:"n",number_seq:"n",valid_until:"d",tax_rate:"n",subtotal:"n",tax:"n",total:"n",sent_at:"t",decided_at:"t"},
  fee_quote_lines: {id:"n",document_id:"n",position:"n",qty:"n",rate:"n",discount:"n",amount:"n"},
  fee_invoices: {id:"n",number_seq:"n",issued_on:"d",due_on:"d",tax_rate:"n",buyer_private:"b",service_from:"d",service_to:"d",lines_tax:"n",rates_tax:"n",subtotal:"n",tax:"n",total:"n",paid:"n",balance:"n",refunded:"n",credited:"n",creditable:"n",sent_at:"t",voided_at:"t",from_quote_id:"n",share_pct:"n",buyer_id:"n",buyer_at:"t",details_said_at:"t",details_at:"t",anothers_details:"n",buyer_minor:"b",mail_again_at:"t",student_id:"n",class_id:"n",course_id:"n",term_id:"n",place_id:"n",pause_overdue:"b",pause_counts:"n"},
  fee_invoice_lines: {id:"n",document_id:"n",position:"n",service_on:"d",qty:"n",rate:"n",discount:"n",quote_id:"n",share_pct:"n",tax_rate:"n",amount:"n",tax:"n"},
  fee_invoice_payments: {id:"n",document_id:"n",number_seq:"n",amount:"n",refunded_amount:"n",net_amount:"n",paid_on:"d",recorded_at:"t",voided:"b",voided_at:"t"},
  fee_credit_notes: {id:"n",document_id:"n",number_seq:"n",issued_on:"d",amount:"n",tax_rate:"n",payment_id:"n",recorded_at:"t",buyer_id:"n"},
};

/**
 * A row as the screens read it, whichever engine answered: numbers as numbers (Postgres sends a decimal as text),
 * yes/no as booleans (MySQL sends 0 and 1), JSON parsed, days as `YYYY-MM-DD`, instants as ISO text.
 */
export function normalise(ref: string, raw: Record<string, unknown>): Record<string, unknown> {
  const kinds = COLUMN_KINDS[ref] ?? {};
  const out: Record<string, unknown> = { ...raw };
  for (const [col, kind] of Object.entries(kinds)) {
    const v = out[col];
    if (v === null || v === undefined) continue;
    if (kind === "n" && typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) out[col] = Number(v);
    else if (kind === "b") out[col] = v === true || v === 1 || v === "1" || v === "true" || v === "t";
    else if (kind === "j" && typeof v === "string") {
      try {
        out[col] = JSON.parse(v);
      } catch {
        /* left as it came */
      }
    } else if (kind === "d" && typeof v === "string" && v.length > 10) out[col] = v.slice(0, 10);
    else if (kind === "d" && v instanceof Date) out[col] = v.toISOString().slice(0, 10);
    else if (kind === "t" && v instanceof Date) out[col] = v.toISOString();
  }
  return out;
}
