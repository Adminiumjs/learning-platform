/**
 * The school's e-mails in English (P6). The layout is `../emails.ts`; a language is only these words, so no language
 * can lose a block another has. Marks in braces are the outbox's variables, expanded by `emails.ts`, so a translator
 * never retypes a `{{…}}`:
 *
 *   {N} the reader's first name · {SCHOOL} the school's name · {COURSE} the course · {YEARS} the years a course is kept
 *   {STUDENT} the student a guardian mail is about · {CLASS} the class · {WHEN} a date and time · {DAY} a date
 *   {PRICE} an amount · {LESSON} a lesson · {CODE} a certificate's code · {TERM} a report card's title
 *   {PLAN} a membership plan · {RENEWS} its next renewal · {ENDS} what is paid through · {TRIAL} a trial's end
 *   {MOVES} the day a new price begins · {NEXTPRICE} the new price · {REFUND} a refund · {BY} a refund deadline
 *   {REASON} a reason given · {FROM} who wrote · {PROGRAMME} a programme · {UNTIL} a place held until
 *   {BUYER} who gave a seat · {COMPANY} their company · {ROOM} a room · {WAS} what it was
 *
 * Product research, not legal advice: the lawyer reads every member-facing text in German and English (D30).
 */
export const EN_US = {
  why: "Why you got this: you have an account with {SCHOOL}.",
  whyGuardian: "Why you got this: you follow {STUDENT} at {SCHOOL} as their guardian.",
  whyInvited: "Why you got this: {SCHOOL} invited you as a guardian.",
  whySeat: "Why you got this: your company gave you a seat.",
  enrolled: {
    subject: "You’re in: {COURSE}",
    preview: "Your place in {COURSE} has begun.",
    heading: "You’re in, {N}",
    paid: "Paid",
    yours: "Yours",
    yoursText: "While {SCHOOL} offers it, for at least {YEARS} years",
    startNow: "Start now",
    startNowAsked: "Asked on {WHEN}",
    startNowNot: "Not asked · you can withdraw within 14 days",
    button: "Start the course",
  },
  withdrawal_received: {
    subject: "We received your withdrawal",
    preview: "{COURSE}. The money comes back within 14 days.",
    heading: "We received your withdrawal",
    body: "Received {WHEN} for {COURSE}. We refund what is due by {BY}.",
  },
  withdrawal_outcome: {
    subject: "Your withdrawal from {COURSE}",
    preview: "What happens to your money.",
    heading: "Your withdrawal from {COURSE}",
    paid: "Paid",
    kept: "Kept for {HELD} of {OF} sessions held",
    refund: "Refund",
    refunded: "We refunded {REFUND} on {DAY}.",
    refused: "We could not take your withdrawal back as a refund. Reply to this e-mail if you think this is wrong.",
    startedNote: "You asked to start early, so you pay for the sessions held.",
  },
  course_changes: {
    subject: "{COURSE} is changing",
    preview: "You can end it within 30 days and get money back.",
    heading: "{COURSE} is changing",
    body: "On {DAY}, {SCHOOL} gave notice that this course is changing. If this matters to you, you can end it within 30 days of that day for a refund of the part you haven’t used.",
    button: "See the course",
  },
  member_welcome: {
    subject: "Welcome to {PLAN}, {N}",
    preview: "Your membership is running.",
    heading: "You’re a member, {N}",
    gives: "Plan",
    renews: "Next renewal",
    button: "Open your courses",
    note: "A course you open with your membership stays open while it is current. Cancel online at any time from Your membership.",
  },
  member_failed: {
    subject: "Your payment for {PLAN} didn’t go through",
    preview: "Update your card to keep your courses.",
    heading: "Your payment didn’t go through, {N}",
    status: "Your renewal of {PLAN} didn’t go through.",
    body: "Update your card to keep your courses open.",
    button: "Update your card",
  },
  member_ending: {
    subject: "Your {PLAN} ends {ENDS}",
    preview: "Your courses stay open until then.",
    heading: "Your membership ends {ENDS}",
    body: "You cancelled {PLAN}. Your courses stay open until {ENDS}; your progress is kept after that.",
    button: "Keep my membership",
  },
  member_ended: {
    subject: "Your {PLAN} has ended",
    preview: "Your progress is kept. Join again any time.",
    heading: "Your membership has ended",
    body: "Thanks for being a member. The courses you opened with your membership are closed; your progress is kept.",
    button: "Join again",
  },
  member_lapsed: {
    subject: "Your {PLAN} has lapsed",
    preview: "Your courses are closed. Your progress is kept.",
    heading: "Your membership has lapsed",
    status: "The courses your membership opened are closed. Your progress is kept.",
    button: "Pay and come back",
  },
  member_trial_soon: {
    subject: "Your {PLAN} trial ends {TRIAL}",
    preview: "Keep it for {PRICE}.",
    heading: "Your trial ends {TRIAL}",
    body: "Keep {PLAN} for {PRICE}.",
    button: "Keep my membership",
  },
  member_price: {
    subject: "A new price for {PLAN} from {MOVES}",
    preview: "Your price changes at your first renewal at least 30 days from today.",
    heading: "A new price for {PLAN}",
    body: "From {MOVES}, {PLAN} is {NEXTPRICE}.",
    note: "Renewals before then stay at the price you pay now.",
    button: "Manage your membership",
  },
  lessons_opened: {
    subject: "{LESSON} opens today",
    preview: "{CLASS}: new lessons at {WHEN}.",
    heading: "{LESSON} opens today",
    body: "For {CLASS}, at {WHEN}.",
    button: "Open the lesson",
  },
  class_changed: {
    subject: "A change for {CLASS} on {DAY}",
    preview: "{CLASS}, {DAY}.",
    heading: "A change for {DAY}",
    room: "Room",
    note: "Note",
    guardianNote: "Guardians who follow a student get a copy.",
  },
  recording_up: {
    subject: "The recording of {CLASS} is up",
    preview: "For this class only, until {DAY}.",
    heading: "The recording is up",
    body: "{CLASS}. For this class only, until {DAY}.",
    button: "Watch",
  },
  graded: {
    subject: "Graded: {LESSON}",
    preview: "Your work in {COURSE} has a grade.",
    heading: "Your {LESSON} is graded",
    body: "Your teacher marked your work in {COURSE}.",
    button: "See your grade",
  },
  answered: {
    subject: "Your question has an answer",
    preview: "{COURSE}",
    heading: "Your question has an answer",
    body: "A teacher answered your question in {COURSE}.",
    button: "Read the answer",
  },
  announcement: {
    subject: "From {SCHOOL}: {TITLE}",
    preview: "{TITLE}",
    heading: "{TITLE}",
  },
  certificate: {
    subject: "Your certificate: {COURSE}",
    preview: "Code {CODE}.",
    heading: "You finished it, {N}",
    card: "Certificate of completion",
    course: "Course",
    code: "Code",
    button: "See your certificate",
  },
  certificate_revoked: {
    subject: "Your certificate for {COURSE} was withdrawn",
    preview: "Code {CODE}.",
    heading: "Your certificate was withdrawn",
    body: "{SCHOOL} withdrew your certificate for {COURSE} (code {CODE}). Anyone who checks the code now sees that it is no longer valid.",
    reason: "Reason: {REASON}",
    note: "Reply to this e-mail if you think this is wrong.",
  },
  report_card: {
    subject: "{STUDENT}’s report card is ready",
    preview: "{TERM}.",
    heading: "{STUDENT}’s report card is ready",
    body: "{TERM}.",
    button: "Open the report card",
  },
  absence: {
    subject: "{STUDENT} was absent",
    preview: "{CLASS}, {WHEN}.",
    heading: "{STUDENT} was absent",
    body: "{CLASS}, {WHEN}. Send an absence note from My students if you haven’t yet.",
    button: "Open My students",
  },
  guardian_invite: {
    subject: "Follow {STUDENT}’s learning at {SCHOOL}",
    preview: "First, prove this is your e-mail.",
    heading: "Follow {STUDENT}’s learning",
    body: "{SCHOOL} invited you as {STUDENT}’s guardian. Prove this is your e-mail with the button; then the school checks with you outside the app before you see anything.",
    button: "Prove my e-mail",
    note: "If you don’t know this student, ignore this e-mail: nothing is shared.",
  },
  approval_asked: {
    subject: "{STUDENT} asked to buy {COURSE}",
    preview: "Nothing is charged until you approve.",
    heading: "{STUDENT} asked to buy {COURSE}",
    body: "Nothing is charged until you approve.",
    button: "Approve or decline",
  },
  seat_invite: {
    subject: "You have a seat at {SCHOOL}",
    preview: "{COMPANY} pays for it.",
    heading: "You have a seat at {SCHOOL}",
    body: "{COMPANY} gave you a seat. They see whether you’ve started; never your marks.",
    button: "Start",
  },
  waiting_place: {
    subject: "A place opened: {COURSE}",
    preview: "It’s held for you until {UNTIL}.",
    heading: "A place opened for you",
    body: "{COURSE}. We hold it for you until {UNTIL}.",
    button: "Take the place",
  },
  application_received: {
    subject: "We received your application",
    preview: "{PROGRAMME}.",
    heading: "We received your application",
    body: "{PROGRAMME}. The office replies soon.",
  },
  application_decided: {
    subject: "Your application to {PROGRAMME}",
    preview: "The office has decided.",
    heading: "Your application to {PROGRAMME}",
    body: "The office has decided. Open your account to see the answer and what comes next.",
    button: "Open your account",
  },
  post_hidden: {
    subject: "Your post was hidden",
    preview: "In {COURSE}.",
    heading: "Your post was hidden",
    body: "The class’s teachers hid your post in {COURSE}. You can edit it and ask again.",
  },
};

export type MailWords = typeof EN_US;
