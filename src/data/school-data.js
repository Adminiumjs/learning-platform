// Copied from the Adminium repo's designs/plan-92/school-data.js (plan 92 P0), the sample the comps draw. Keep the two the same:
// a change to the sample is made there, then copied here, and `npm run sample` re-run.
// Tessera Languages — the plan-92 sample (prompt P0). An ES module importing nothing.
// Every derived figure (sessions, credits, money, ledger, withdrawals) is computed here from the rules at import time,
// so no figure is typed twice. Dates are local dates in Europe/Lisbon ('YYYY-MM-DD'); times are 'HH:MM' local.
// SAMPLE: a made-up school, people and address. Product research, not legal advice.

// ---------- calendar ----------
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const parse = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
const iso = (dt) => dt.toISOString().slice(0, 10);
export const addDays = (d, n) => { const t = parse(d); t.setUTCDate(t.getUTCDate() + n); return iso(t); };
export const weekday = (d) => DOW[parse(d).getUTCDay()];
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const fmtDay = (d) => `${weekday(d)} ${parse(d).getUTCDate()} ${MON[parse(d).getUTCMonth()]}`;
export const fmtDate = (d) => `${parse(d).getUTCDate()} ${MON[parse(d).getUTCMonth()]} ${parse(d).getUTCFullYear()}`;
export const fmtTime = (t) => t;
export const monthEnd = (m) => { const [y, mo] = m.split('-').map(Number); return iso(new Date(Date.UTC(y, mo, 0))); };
export const fmtMoney = (cents) => (cents < 0 ? '−' : '') + '€' + (Math.abs(cents) / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtMark = (v, scale) => scale === 'percent' ? `${v}%` : `${v} / 20`;

// ---------- the school ----------
export const SCHOOL = {
  name: 'Tessera Languages', city: 'Lisbon', address: 'Rua das Flores 41, 1200-194 Lisboa (SAMPLE)', zone: 'Europe/Lisbon', currency: 'EUR', languageUi: 'en',
  shape: ['creator', 'academy', 'school'], minimumAge: 16, ageOfMajority: 18, vatOnCourses: 23,
  gradeScales: { academy: { kind: 'percent', pass: 60 }, school: { kind: '0-20', pass: 10 } }, releaseDay: 'Monday', keepYears: 5,
  sessionLimits: { keepSignedInDays: 30, idleDays: 7 }, players: ['YouTube (no-cookie)', 'Vimeo'], recordingsKeepDays: 90, fernusgNotice: false,
  meetingLink: 'https://meet.example.com/tessera-b1', phone: '+351 21 000 0000 (SAMPLE)', email: 'office@tessera.example',
};
export const CLOCK = { date: '2026-10-13', time: '09:20' };
export const LIVE_CLOCK = { date: '2026-10-13', time: '19:05' }; // the live-class boards' own time, the same evening
export const TERMS = [
  { id: 't1', name: 'Term 1', from: '2026-09-14', to: '2026-12-18' },
  { id: 't2', name: 'Term 2', from: '2027-01-04', to: '2027-03-26' },
];
export const BREAKS = [{ name: 'Winter break', from: '2026-12-21', to: '2027-01-03' }];
export const HOLIDAYS = [
  { date: '2026-10-05', name: 'Republic Day' }, { date: '2026-11-01', name: 'All Saints' },
  { date: '2026-12-01', name: 'Restoration of Independence' }, { date: '2026-12-08', name: 'Immaculate Conception' },
];
const isHoliday = (d) => HOLIDAYS.some((h) => h.date === d);
export const termWeek = (d, term = TERMS[0]) => Math.floor(daysBetween(term.from, d) / 7) + 1;
export const termWeeks = (term = TERMS[0]) => Math.ceil((daysBetween(term.from, term.to) + 1) / 7);

// ---------- staff ----------
export const STAFF = [
  { id: 'ines', name: 'Inês Carvalho', ini: 'IC', role: 'Owner and head', factor: true },
  { id: 'rui', name: 'Rui Matos', ini: 'RM', role: 'Office', factor: true },
  { id: 'beatriz', name: 'Beatriz Lopes', ini: 'BL', role: 'Finance', factor: true },
  { id: 'daniel', name: 'Daniel Okafor', ini: 'DO', role: 'Teacher', factor: true },
  { id: 'sofia', name: 'Sofia Brandão', ini: 'SB', role: 'Teacher', factor: true },
  { id: 'marta', name: 'Marta Ferreira', ini: 'MF', role: 'Teacher', factor: true },
  { id: 'tomas', name: 'Tomás Reis', ini: 'TR', role: 'Teacher', factor: true },
  { id: 'leonor', name: 'Leonor Dias', ini: 'LD', role: 'Assistant', factor: true },
  { id: 'kofi', name: 'Kofi Mensah', ini: 'KM', role: 'Open-teaching instructor', factor: false },
];
export const staff = (id) => STAFF.find((s) => s.id === id);

// ---------- people (one claimed table) ----------
const P = (id, name, extra = {}) => ({ id, name, ...extra });
export const PEOPLE = [
  P('aylin', 'Aylin Demir', { adult: true, guest: true }),
  P('leo', 'Leo Santos', { age: 16 }), P('maya', 'Maya Costa', { age: 17 }), P('joana', 'Joana Pires', { age: 19, adult: true }),
  P('priyanka', 'Priyanka Rao', { adult: true }), P('tom', 'Tom Becker', { adult: true }), P('hugo', 'Hugo Martins', { adult: true }),
  P('grace', 'Grace Kim', { adult: true }), P('samir', 'Samir Haddad', { adult: true }), P('bruno', 'Bruno Teixeira', { adult: true }),
  P('nuno', 'Nuno Alves', { adult: true, company: 'Harbourline Logística S.L.', companyCity: 'Vigo, Spain', vat: 'ES-B00000000 (SAMPLE)' }),
  P('carla', 'Carla Santos', { adult: true, guardian: true }), P('rita', 'Rita Costa', { adult: true, guardian: true }),
  P('paulo', 'Paulo Pires', { adult: true, guardian: true }), P('andre', 'André Pires', { adult: true, guardian: true }),
  P('ella', 'Ella Fischer', { adult: true, affiliate: true }),
  P('clara', 'Clara Santos', { age: 16 }),
];
export const SEAT_HOLDERS = ['Ana P.', 'Bruno C.', 'Carmen L.', 'David R.', 'Elena M.', 'Fernando G.', 'Gloria S.'].map((n, i) => ({ id: 'h' + (i + 1), name: n, status: ['Started', 'Started', 'Finished', 'Not started', 'Started', 'Not started', 'Started'][i] }));
export const ROSTERS = {
  c7: ['Aylin Demir', 'Joana Pires', 'Rafael Gomes', 'Mei Lin', 'Lucas Ferreira', 'Amara Okeke', 'Sven Larsson', 'Chiara Bianchi', 'Omar Benali', 'Elif Kaya', 'Tiago Almeida', 'Nadia Petrova', 'Kenji Sato', 'Fatima Zahra'],
  c8: ['Leo Santos', 'Maya Costa', 'Duarte Sousa', 'Matilde Rocha', 'Gonçalo Pinto', 'Carolina Nunes', 'Rodrigo Vieira', 'Lara Mendes', 'Afonso Correia', 'Mariana Silva', 'Salvador Moreira', 'Yasmin Aziz'],
  c9: ['Clara Santos', 'Henrique Faria', 'Vasco Ribeiro', 'Alice Cardoso', 'Miguel Barros', 'Benedita Ramos', 'Santiago Cruz', 'Aisha Diallo', 'Noah Weber', 'Lucía Romero'],
  c10: ['Rafael Gomes', 'Amara Okeke', 'Kenji Sato', 'Chiara Bianchi', 'Tiago Almeida', 'Fatima Zahra', 'Lucas Ferreira', 'Mei Lin', 'Omar Benali', 'Priyanka Rao', 'Hugo Martins', 'Grace Kim'],
};
export const person = (id) => PEOPLE.find((p) => p.id === id);
export const isMinor = (id) => { const p = person(id); return !!p && !p.adult && (p.age ?? 99) < SCHOOL.ageOfMajority; };
export const firstInitial = (name) => { const [f, ...r] = name.split(' '); return `${f} ${r.length ? r[r.length - 1][0] + '.' : ''}`.trim(); };
export const initials = (name) => name.split(' ').map((w) => w[0] + '.').join(' ');

// ---------- courses, bundles, programmes, plans ----------
export const COURSES = [
  { id: 'c1', title: 'Portuguese for Newcomers (A1)', kind: 'recorded', price: 8900, teacher: 'sofia', lessons: 24, modules: 6, level: 'A1', lang: 'Portuguese', icon: 'book-open', plans: ['library'], credit: true },
  { id: 'c2', title: 'Business English Emails', kind: 'recorded', price: 5900, teacher: 'daniel', lessons: 12, modules: 3, level: 'B1', lang: 'English', icon: 'mail', plans: ['work'], credit: true, bundle: 'work' },
  { id: 'c3', title: 'Meetings in English', kind: 'recorded', price: 5900, teacher: 'daniel', lessons: 10, modules: 3, level: 'B1', lang: 'English', icon: 'presentation', plans: ['work'], credit: true, bundle: 'work' },
  { id: 'c4', title: 'Pronunciation Lab: English sounds', kind: 'recorded', price: 3900, teacher: 'kofi', lessons: 16, modules: 4, level: 'A2–B2', lang: 'English', icon: 'mic', plans: ['library'], credit: true, openTeaching: true, share: 50 },
  { id: 'c5', title: 'Café Portuguese', kind: 'open', price: 0, teacher: 'sofia', lessons: 6, modules: 1, level: 'A1', lang: 'Portuguese', icon: 'message-circle', open: true },
  { id: 'c6', title: 'Spanish Starter', kind: 'recorded', price: 0, teacher: 'sofia', lessons: 8, modules: 4, level: 'A1', lang: 'Spanish', icon: 'languages', free: true, drip: 'one module a week from enrolment' },
  { id: 'c7', title: 'B1 Evenings — Term 1', kind: 'live online', price: 42000, parts: { n: 3, each: 14000 }, teachers: ['daniel', 'sofia'], assistant: 'leonor', level: 'B1', lang: 'English', icon: 'video', programme: 'b1', days: ['Tue', 'Thu'], from: '19:00', to: '20:30', recorded: true, lessons: 26, modules: 10 },
  { id: 'c8', title: 'Teen B1 — 2026/27', kind: 'in person', fee: 36000, teacher: 'marta', level: 'B1', lang: 'English', icon: 'school', programme: 'teen', year: 'Teen B1', days: ['Mon', 'Wed', 'Fri'], from: '16:30', to: '18:00', room: 'Room 2' },
  { id: 'c9', title: 'Teen B2 — 2026/27', kind: 'in person', fee: 36000, teacher: 'tomas', level: 'B2', lang: 'English', icon: 'school', programme: 'teen', year: 'Teen B2', days: ['Tue', 'Thu'], from: '16:30', to: '18:00', room: 'Room 3' },
  { id: 'c10', title: 'German A2 Intensive', kind: 'in person', price: 29000, teacher: 'tomas', level: 'A2', lang: 'German', icon: 'languages', places: 12, waiting: ['Nadia Petrova', 'Sven Larsson', 'Elif Kaya'], days: ['Sat'], from: '10:00', to: '13:00', room: 'Room 1' },
];
export const course = (id) => COURSES.find((c) => c.id === id);
export const BUNDLES = [{ id: 'work', title: 'Work English', courses: ['c2', 'c3'], price: 9900 }];
export const PROGRAMMES = [
  { id: 'b1', title: 'B1 Evenings', kind: 'track', terms: ['Term 1', 'Term 2', 'Term 3'], courses: ['c7'] },
  { id: 'teen', title: 'Teen Programme', kind: 'years', years: ['Teen A2', 'Teen B1', 'Teen B2'], courses: ['c8', 'c9'] },
];
export const PLANS = [
  { id: 'library', name: 'Library', price: 1900, covers: ['c1', 'c4'], text: 'All recorded courses' },
  { id: 'work', name: 'Work collection', price: 1400, covers: ['c2', 'c3'], text: 'Business English Emails and Meetings in English' },
  { id: 'pick3', name: 'Pick 3', price: 1200, credits: 3, text: '3 credits a month for any credit-able course' },
];
export const plan = (id) => PLANS.find((p) => p.id === id);

// ---------- live sessions (generated from the days, the term and the holidays) ----------
function sessionsOf(c, term = TERMS[0]) {
  const out = [];
  for (let d = term.from; d <= term.to; d = addDays(d, 1)) if (c.days.includes(weekday(d)) && !isHoliday(d)) out.push({ n: out.length + 1, date: d, from: c.from, to: c.to });
  return out;
}
export const SESSIONS = { c7: sessionsOf(course('c7')), c8: sessionsOf(course('c8')), c9: sessionsOf(course('c9')) };
export const SESSION_TODAY = SESSIONS.c7.find((s) => s.date === CLOCK.date);
export const SESSION_CODE = { session: SESSION_TODAY.n, code: '7QK4MZ', expires: '19:20' };
export const TIMETABLE_CHANGES = [
  { course: 'c8', date: '2026-10-14', kind: 'room', text: 'Room 4 this Wednesday', room: 'Room 4' },
  { course: 'c8', date: '2026-10-16', kind: 'teacher', text: 'Tomás Reis teaches this Friday', teacher: 'tomas' },
];
export const RECORDINGS = SESSIONS.c7.filter((s) => s.n === 7 || s.n === 8).map((s) => ({ session: s.n, date: s.date, removeOn: addDays(s.date, SCHOOL.recordingsKeepDays), how: s.n === 7 ? 'link from the meeting tool' : 'uploaded file' }));

// ---------- memberships and credits (plan 90's, for this app) ----------
export const MEMBERSHIPS = [
  { person: 'aylin', plan: 'pick3', status: 'current', since: '2026-09-01', paidThrough: '2026-10-31', way: 'Online · Stripe', periods: ['2026-09-01', '2026-10-01'] },
  { person: 'priyanka', plan: 'library', status: 'current', since: '2026-08-01', paidThrough: '2026-10-31', way: 'Online · Stripe', periods: ['2026-08-01', '2026-09-01', '2026-10-01'] },
  { person: 'tom', plan: 'pick3', status: 'lapsed', since: '2026-09-01', paidThrough: '2026-09-30', lapsedOn: '2026-09-30', way: 'Online · Stripe', periods: ['2026-09-01'], failed: '2026-09-30' },
  { person: 'rafael', name: 'Rafael Gomes', plan: 'library', status: 'current', since: '2026-09-01', paidThrough: '2026-10-31', way: 'Online · Stripe', periods: ['2026-09-01', '2026-10-01'] },
  { person: 'mei', name: 'Mei Lin', plan: 'library', status: 'current', since: '2026-09-01', paidThrough: '2026-10-31', way: 'Online · PayPal', periods: ['2026-09-01', '2026-10-01'] },
];
export const CREDITS = [
  { person: 'aylin', period: '2026-10', given: 3, used: [{ course: 'c2', on: '2026-10-02' }], until: '2026-10-31' },
  { person: 'aylin', period: '2026-09', given: 3, used: [], until: '2026-09-30' },
  { person: 'tom', period: '2026-09', given: 3, used: [{ course: 'c3', on: '2026-09-03' }], until: '2026-09-30', closedOn: '2026-09-30', progress: { c3: [4, 10] } },
];
export const creditsLeft = (personId, period = CLOCK.date.slice(0, 7)) => { const c = CREDITS.find((x) => x.person === personId && x.period === period); return c ? c.given - c.used.length : 0; };

// ---------- enrolments: who holds what, with the source row and its writer ----------
// writtenBy: 'payments' (the payments engine), 'engine' (the enrol action for free/open), 'staff:<id>' (an enrol right), 'membership' (plan 90's gate).
export const ENROLMENTS = [
  { person: 'aylin', course: 'c1', way: 'Paid once', from: '2026-06-02', writtenBy: 'payments', completed: '2026-09-28' },
  { person: 'aylin', course: 'c2', way: 'A Pick 3 credit', from: '2026-10-02', writtenBy: 'membership', whileCurrent: 'aylin', progress: [3, 12] },
  { person: 'aylin', course: 'c7', way: 'Paying in parts', from: '2026-09-13', writtenBy: 'payments', parts: { paid: 2, of: 3, next: '2026-11-13' }, progress: [9, 26] },
  { person: 'aylin', course: 'c6', way: 'Free with sign-up', from: '2026-09-20', writtenBy: 'engine', progress: [3, 8] },
  { person: 'joana', course: 'c7', way: 'Paid once', from: '2026-09-01', writtenBy: 'payments' },
  { person: 'leo', course: 'c8', way: 'Enrolled by the office', from: '2026-09-02', writtenBy: 'staff:rui' },
  { person: 'clara', course: 'c9', way: 'Enrolled by the office', from: '2026-09-02', writtenBy: 'staff:rui' },
  { person: 'maya', course: 'c8', way: 'Enrolled by the office', from: '2026-09-28', writtenBy: 'staff:rui' },
  { person: 'priyanka', course: 'c1', way: 'Library membership', from: '2026-08-01', writtenBy: 'membership', whileCurrent: 'priyanka' },
  { person: 'priyanka', course: 'c4', way: 'Library membership', from: '2026-08-01', writtenBy: 'membership', whileCurrent: 'priyanka' },
  { person: 'tom', course: 'c3', way: 'A Pick 3 credit', from: '2026-09-03', to: '2026-09-30', writtenBy: 'membership', whileCurrent: 'tom', progress: [4, 10], closed: 'membership ended' },
  { person: 'hugo', course: 'c2', way: 'Paid once', from: '2026-10-07', writtenBy: 'payments', affiliate: 'ella' },
  { person: 'grace', course: 'c3', way: 'Paid once', from: '2026-10-09', to: '2026-10-11', writtenBy: 'payments', closed: 'refunded' },
  { person: 'nuno', course: 'c2', way: 'Company seats', from: '2026-10-02', writtenBy: 'payments', seats: true },
];
export function holds(personId, courseId, at = CLOCK.date, session = 'student') {
  if (session !== 'student') return { yes: false, why: 'A guardian or token session never holds a course' };
  const c = course(courseId);
  if (c.open) return { yes: true, way: 'Open course', sourceRow: null, writtenBy: null };
  const e = ENROLMENTS.find((x) => x.person === personId && x.course === courseId);
  if (!e) return { yes: false };
  if (e.to && at > e.to) return { yes: false, why: e.closed, sourceRow: e };
  if (e.whileCurrent) { const m = MEMBERSHIPS.find((x) => x.person === e.whileCurrent); if (!m || m.status !== 'current' || at > m.paidThrough) return { yes: false, why: 'membership ended', sourceRow: e }; }
  return { yes: true, way: e.way, sourceRow: e, writtenBy: e.writtenBy };
}

// ---------- guardians ----------
export const GUARDIAN_LINKS = [
  { guardian: 'carla', student: 'leo', state: 'active', mailboxProved: '2026-09-01', confirmed: { by: 'office', how: 'code on a letter', on: '2026-09-02' } },
  { guardian: 'carla', student: 'clara', state: 'active', mailboxProved: '2026-09-01', confirmed: { by: 'office', how: 'code on a letter', on: '2026-09-02' } },
  { guardian: 'rita', student: 'maya', state: 'invited', invited: '2026-10-08', mailboxProved: '2026-10-09', confirmed: null, waitingFor: 'office' },
  { guardian: 'paulo', student: 'joana', state: 'invited', invited: '2026-10-10', mailboxProved: '2026-10-10', confirmed: null, waitingFor: 'student' },
  { guardian: 'andre', student: 'joana', state: 'ended', invited: '2026-09-03', mailboxProved: '2026-09-03', confirmed: { by: 'student', on: '2026-09-04' }, ended: { by: 'student', on: '2026-09-20' } },
];
export const guardianLinkState = (g, s) => (GUARDIAN_LINKS.find((l) => l.guardian === g && l.student === s) || {}).state || 'none';
export const APPROVALS = [{ id: 'ap1', student: 'leo', guardian: 'carla', course: 'c4', asked: { date: '2026-10-12', time: '20:14' }, state: 'waiting', charged: false }];
export const ABSENCE_NOTES = [{ student: 'leo', by: 'carla', dates: ['2026-10-12'], reason: 'Family', note: '', sent: { date: '2026-10-11', time: '18:40' }, seenBy: 'marta' }];

// ---------- work: quizzes, assignments, peer review, talk ----------
export const QUIZZES = [
  { id: 'q-u4', course: 'c7', title: 'Unit 4 check', minutes: 20, attempts: 2, opens: { date: '2026-10-08', time: '20:30' }, closes: { date: '2026-10-18', time: '23:59' }, reveal: 'after the window closes', poolDraw: null,
    questions: [
      { n: 1, kind: 'single', points: 2, text: 'Choose the most polite request.', options: ['Give me the report.', 'Could you send me the report, please?', 'Report now.', 'You send report.'] },
      { n: 2, kind: 'single', points: 2, text: '"I look forward to ___ from you."', options: ['hear', 'hearing', 'heard', 'to hear'] },
      { n: 3, kind: 'multiple', points: 4, text: 'Which openings suit a complaint e-mail? Choose all that apply.', options: ['I am writing to complain about…', 'Hey!!!', 'I would like to draw your attention to…', 'Whatever.'] },
      { n: 4, kind: 'short', points: 2, text: 'One word: "Please accept our ___ for the delay."' },
      { n: 5, kind: 'short', points: 2, text: 'Past tense of "send".' },
      { n: 6, kind: 'single', points: 2, text: '"The meeting has been ___ to Friday."', options: ['postponed', 'postpone', 'postponing', 'post'] },
      { n: 7, kind: 'multiple', points: 4, text: 'Which closings are formal? Choose all that apply.', options: ['Kind regards', 'Cheers mate', 'Yours sincerely', 'Bye'] },
      { n: 8, kind: 'essay', points: 10, text: 'Write 80–100 words: complain about a late delivery and ask for a solution.' },
    ] },
  { id: 'q-v3', course: 'c8', title: 'Vocabulary 3', minutes: 20, attempts: 1, opens: { date: '2026-10-12', time: '09:00' }, closes: { date: '2026-10-16', time: '23:59' }, reveal: 'after the window closes', poolDraw: { draw: 6, of: 10 } },
];
// The server's scoring rule (no keys here): single — all or nothing; multiple — exactly the right set; short — trimmed, any case.
export function scoreOne(q, answer, key) {
  if (q.kind === 'single') return answer === key.single ? q.points : 0;
  if (q.kind === 'multiple') { const a = [...(answer || [])].sort().join(), k = [...key.multiple].sort().join(); return a === k ? q.points : 0; }
  if (q.kind === 'short') return key.short.includes(String(answer || '').trim().toLowerCase()) ? q.points : 0;
  return 0;
}
export const EXTRA_TIME = [{ person: 'leo', quizCourse: 'c8', percent: 25 }];
export const ATTEMPTS = [
  { quiz: 'q-u4', person: 'aylin', n: 1, started: { date: '2026-10-11', time: '21:20' }, handedIn: { date: '2026-10-11', time: '21:40' }, answers: { 1: 1, 2: 1, 3: [0], 4: 'Apologies', 5: 'sent', 6: 0, 7: [0, 2], 8: 'Dear Sir or Madam, I am writing to complain about my order 4471, which arrived nine days late… (94 words)' }, essay: 'waiting' },
];
export const ASSIGNMENTS = [
  { id: 'a-complaint', course: 'c7', title: 'A complaint e-mail', due: { date: '2026-10-15', time: '23:59' }, draft: { person: 'aylin', saved: { date: '2026-10-12', time: '22:05' } }, extensions: [{ person: 'joana', to: { date: '2026-10-18', time: '23:59' } }] },
];
export const EXTENSION_REQUESTS = [{ person: 'Chiara Bianchi', assignment: 'a-complaint', asked: '2026-10-12', until: '2026-10-17' }];
export const PEER_REVIEWS = [{ id: 'pr-u3', course: 'c7', title: 'Unit 3 opinion paragraph', ends: { date: '2026-10-14', time: '23:59' }, reviewer: 'aylin', toReview: 2, done: 1, perParagraph: 2 }];
export const POSTS = [
  { id: 'p1', course: 'c7', lesson: 'Unit 4 · Making polite requests', by: 'Aylin Demir', at: { date: '2026-10-10', time: '18:02' }, text: 'Is "Could you possibly…" too formal for a colleague?', answer: { by: 'leonor', at: { date: '2026-10-10', time: '19:15' }, text: 'It is fine for a request that asks a lot. For small things, "Could you…" is enough.' } },
  { id: 'p2', course: 'c7', lesson: 'Unit 4 · Making polite requests', by: 'Mei Lin', at: { date: '2026-10-12', time: '08:40' }, text: 'When do we use "would you mind" + -ing?' },
  { id: 'p3', course: 'c7', lesson: 'Unit 4 · Complaints', by: 'Kenji Sato', at: { date: '2026-10-12', time: '13:12' }, text: 'Can a complaint e-mail start with "Dear team"?' },
  { id: 'p4', course: 'c7', lesson: 'Unit 3 · Opinions', by: 'Tiago Almeida', at: { date: '2026-10-12', time: '21:30' }, text: 'Is "In my humble opinion" OK in an essay?' },
  { id: 'p5', course: 'c7', lesson: 'Class discussion', by: 'Omar Benali', at: { date: '2026-10-11', time: '11:05' }, text: '(hidden)', hidden: { reason: 'Off-topic', by: 'daniel', reports: 1 } },
];
export const GRADING_QUEUE = [
  { person: 'Aylin Demir', item: 'Unit 4 check · essay', handedIn: { date: '2026-10-11', time: '21:40' } },
  { person: 'Rafael Gomes', item: 'Unit 4 check · essay', handedIn: { date: '2026-10-11', time: '22:10' } },
  { person: 'Elif Kaya', item: 'Unit 3 opinion paragraph', handedIn: { date: '2026-10-12', time: '07:55' } },
  { person: 'Sven Larsson', item: 'Unit 4 check · essay', handedIn: { date: '2026-10-12', time: '19:30' } },
];
export const GRADEBOOK = {
  c7: { scale: 'percent', categories: [['Homework', 30], ['Quizzes', 30], ['Final', 40]],
    items: [['Homework 1', 'Homework'], ['Homework 2', 'Homework'], ['Homework 3', 'Homework'], ['Unit 1 check', 'Quizzes'], ['Unit 2 check', 'Quizzes'], ['Unit 3 check', 'Quizzes'], ['Final', 'Final']],
    marks: { 'Aylin Demir': [78, 85, 82, 80, 72, 88, null], 'Joana Pires': [70, 74, 0, 65, 70, 68, null], 'Rafael Gomes': [90, 88, 92, 94, 86, 90, null], 'Mei Lin': [82, 80, 84, 76, 82, 85, null], 'Lucas Ferreira': [64, 70, 68, 60, 58, 66, null], 'Amara Okeke': [88, 90, 86, 84, 92, 89, null] } },
  c8: { scale: '0-20', categories: [['Classwork', 40], ['Tests', 60]],
    items: [['Speaking 1', 'Classwork'], ['Writing 1', 'Classwork'], ['Test 1 (paper)', 'Tests'], ['Vocabulary 3', 'Tests']],
    marks: { 'Leo Santos': [15, 14, 16, null], 'Maya Costa': [13, 15, 12, null], 'Duarte Sousa': [11, 12, 10, null], 'Matilde Rocha': [17, 16, 18, null], 'Gonçalo Pinto': [12, 11, 13, null] } },
};
export const REPORT_CARDS = [
  { student: 'leo', title: '2025/26 · Term 3 · Teen A2', published: '2026-07-10', scale: '0-20', lines: [['Speaking', 15, 'Speaks with confidence in pairs.'], ['Listening', 14, 'Follows longer recordings.'], ['Reading', 16, 'Reads graded readers easily.'], ['Writing', 13, 'Needs to plan paragraphs.'], ['Grammar', 14, 'Past tenses secure.']], attendance: 96, comment: 'A steady year. Leo should read in English every week over the summer.', teacher: 'marta', outcome: 'Promoted to Teen B1' },
  { course: 'c8', title: '2026/27 · Term 1 · Teen B1', state: 'draft', due: '2026-12-18' },
];
export const YEAR_MOVES = [{ student: 'leo', from: 'Teen A2', to: 'Teen B1', year: '2025/26', kind: 'Promoted' }];
export const CERTIFICATES = [
  { code: 'TSR-C-4KX9-2P', person: 'aylin', course: 'c1', on: '2026-09-28', fullName: true },
  { code: 'TSR-C-7HQ3-8M', person: 'leo', title: 'Teen A2 — 2025/26', on: '2026-07-10', fullName: false },
];
export const ATTENDANCE = (() => {
  const out = {}; const roster = ROSTERS.c7;
  for (const s of SESSIONS.c7.filter((x) => x.n <= 8)) out[s.n] = roster.map((name, i) => ({ name, mark: (i * 7 + s.n * 3) % 17 === 0 ? 'absent' : (i * 5 + s.n) % 13 === 0 ? 'late' : 'present' }));
  out[9] = roster.map((name, i) => ({ name, mark: i === 4 ? 'absent' : (i === 6 || i === 11) ? 'late' : i >= 12 ? 'not yet' : 'present', note: i === 4 ? 'Note from the student: travelling' : null }));
  return out;
})();

// ---------- money (cents; prices include VAT) ----------
const VAT = SCHOOL.vatOnCourses;
export const netOf = (gross) => Math.round(gross * 100 / (100 + VAT));
export const stripeFee = (gross) => Math.round(gross * 0.015) + 25;
export const PAYMENTS = [];
let pn = 1000;
const pay = (o) => { const p = { code: 'TSR-P-' + (++pn), ...o }; p.net = o.b2b ? o.gross : netOf(o.gross); p.vat = o.gross - p.net; p.fee = o.way === 'Online · Stripe' ? stripeFee(o.gross) : 0; PAYMENTS.push(p); return p; };
pay({ person: 'aylin', what: 'c1', kind: 'sale', gross: 8900, date: '2026-06-02', way: 'Online · Stripe' });
pay({ person: 'aylin', what: 'c7', kind: 'part 1 of 3', gross: 14000, date: '2026-09-13', way: 'Online · Stripe' });
pay({ person: 'aylin', what: 'c7', kind: 'part 2 of 3', gross: 14000, date: '2026-10-13', time: '06:00', way: 'Online · Stripe' });
for (const m of MEMBERSHIPS) for (const d of m.periods) pay({ person: m.person, what: 'plan:' + m.plan, kind: 'membership period', gross: plan(m.plan).price, date: d, way: m.way });
pay({ person: 'joana', what: 'c7', kind: 'sale', gross: 42000, date: '2026-09-01', way: 'Online · PayPal' });
const bruno = pay({ person: 'bruno', what: 'c7', kind: 'sale', gross: 42000, date: '2026-09-07', way: 'Online · Stripe', startNow: 'service' });
const kofiSales = [['Lucas Ferreira', '2026-09-04'], ['Amara Okeke', '2026-09-09'], ['Sven Larsson', '2026-09-12'], ['Chiara Bianchi', '2026-09-15'], ['Elif Kaya', '2026-09-18'], ['Nadia Petrova', '2026-09-21'], ['Kenji Sato', '2026-10-01'], ['Fatima Zahra', '2026-10-08']]
  .map(([n, d]) => pay({ person: n, what: 'c4', kind: 'sale', gross: 3900, date: d, way: 'Online · Stripe' }));
const hugo = pay({ person: 'hugo', what: 'c2', kind: 'sale', gross: 5900, date: '2026-10-07', way: 'Online · Stripe', affiliate: 'ella' });
const ellaOwn = pay({ person: 'ella', what: 'c2', kind: 'sale', gross: 5900, date: '2026-10-05', way: 'Online · Stripe', affiliate: 'ella' });
const grace = pay({ person: 'grace', what: 'c3', kind: 'sale', gross: 5900, date: '2026-10-09', time: '14:10', way: 'Online · Stripe', startNow: null });
pay({ person: 'nuno', what: 'seats', kind: 'invoice TSR-2026-0130', gross: 99000, b2b: true, date: '2026-10-02', way: 'Recorded by the office · bank transfer' });
export const REFUNDS = [
  { payment: kofiSales[5].code, amount: 3900, date: '2026-09-22', why: 'Asked within 14 days, before starting' },
  { payment: grace.code, amount: 5900, date: '2026-10-12', why: 'Withdrawal' },
  { payment: bruno.code, amount: 42000 - Math.floor(42000 * 2 / 26), date: '2026-10-01', why: 'Withdrawal after 2 of 26 sessions' },
];
export const INVOICES = [
  ...ROSTERS.c8.map((name, i) => ({ no: 'TSR-2026-' + String(141 + i).padStart(4, '0'), to: name + "'s family", student: name, what: 'Teen B1 · Term 1 fee', amount: 36000,
    state: name === 'Duarte Sousa' ? 'due' : 'paid', due: '2026-10-16', paid: name === 'Leo Santos' ? '2026-09-25' : name === 'Duarte Sousa' ? null : '2026-09-18', way: name === 'Duarte Sousa' ? null : 'Recorded by the office · bank transfer' })),
  { no: 'TSR-2026-0130', to: 'Harbourline Logística S.L.', what: '10 seats · Work English', amount: 99000, perSeat: 9900, seats: 10, reverseCharge: true, state: 'paid', paid: '2026-10-02', way: 'Recorded by the office · bank transfer', recordedBy: 'beatriz' },
];
export const CREDIT_NOTES = [{ no: 'TSR-CN-2026-0004', invoice: 'TSR-2026-0142', amount: 12000, date: '2026-10-02', why: 'Started two weeks late (Mon 28 Sep)' }];
export const SEATS = { company: 'Harbourline Logística S.L.', buyer: 'nuno', bought: 10, holders: SEAT_HOLDERS, invitePending: { email: 'h…@harbourline.example', sent: '2026-10-12' } };

// ---------- the ledger (Earnings add-on): append-only, dated lines ----------
// Share rule (Q22 A): per member and month, shareable = net − provider fee; the instructors' part = 50% of it,
// split across the courses that member completed lessons in, by those lessons; a school-owned course's part stays with the school.
export const COMPLETED_LESSONS = { // member → month → course → completed lessons (a lesson counts after 70% of its video or a passed check)
  priyanka: { '2026-09': { c4: 4, c1: 6 } }, rafael: { '2026-09': { c4: 8 } }, mei: { '2026-09': { c1: 5 } },
};
export const LEDGER = (() => {
  const lines = []; let id = 0;
  const L = (o) => lines.push({ id: 'L' + (++id), ...o });
  for (const s of kofiSales) {
    const payee = Math.round((s.net - s.fee) * course('c4').share / 100);
    L({ payee: 'kofi', date: s.date, kind: 'sale', course: 'c4', ref: s.code, gross: s.gross, vat: s.vat, fee: s.fee, school: s.net - s.fee - payee, amount: payee });
    const r = REFUNDS.find((x) => x.payment === s.code);
    if (r) L({ payee: 'kofi', date: r.date, kind: 'refund', course: 'c4', ref: s.code, gross: -s.gross, vat: -s.vat, fee: 0, school: -(s.net - payee), amount: -payee });
  }
  const shares = [];
  for (const [member, months] of Object.entries(COMPLETED_LESSONS)) for (const [month, byCourse] of Object.entries(months)) {
    const p = PAYMENTS.find((x) => x.person === member && x.what.startsWith('plan:') && x.date.startsWith(month));
    const shareable = p.net - p.fee, part = Math.round(shareable * 50 / 100);
    const total = Object.values(byCourse).reduce((a, b) => a + b, 0);
    const kofiLessons = byCourse.c4 || 0, kofiAmount = Math.round(part * kofiLessons / total);
    shares.push({ member, month, gross: p.gross, net: p.net, fee: p.fee, shareable, part, total, kofiLessons, kofiAmount });
    if (kofiAmount) L({ payee: 'kofi', date: monthEnd(month), kind: 'membership share', course: 'c4', ref: `${member} · ${month}`, gross: 0, vat: 0, fee: 0, school: 0, amount: kofiAmount, member });
  }
  const sepTotal = lines.filter((l) => l.payee === 'kofi' && l.date.startsWith('2026-09')).reduce((a, l) => a + l.amount, 0);
  L({ payee: 'kofi', date: '2026-10-05', kind: 'payout', ref: 'Statement Sep 2026 · bank transfer outside Adminium', gross: 0, vat: 0, fee: 0, school: 0, amount: -sepTotal });
  const hugoNet = hugo.net, ellaCut = Math.round(hugoNet * 20 / 100);
  L({ payee: 'ella', date: hugo.date, kind: 'referral', course: 'c2', ref: hugo.code, gross: hugo.gross, vat: hugo.vat, fee: hugo.fee, school: hugoNet - hugo.fee - ellaCut, amount: ellaCut, payableFrom: addDays(hugo.date, 30) });
  L({ payee: 'ella', date: ellaOwn.date, kind: 'refused', course: 'c2', ref: ellaOwn.code, gross: ellaOwn.gross, vat: ellaOwn.vat, fee: ellaOwn.fee, school: ellaOwn.net - ellaOwn.fee, amount: 0, why: 'No commission on your own purchase' });
  return { lines, shares };
})();
export const STATEMENTS = [{ payee: 'kofi', month: '2026-09', issued: '2026-10-01', kind: 'self-billed invoice', no: 'TSR-SB-2026-0009', amount: LEDGER.lines.filter((l) => l.payee === 'kofi' && l.date.startsWith('2026-09')).reduce((a, l) => a + l.amount, 0) }];
export const PAYEE_TAX = { kofi: 'On file (Portugal, self-employed)', ella: 'Not yet given: needed before the first payout' };

// ---------- withdrawals ----------
export const WITHDRAWALS = [
  { person: 'grace', course: 'c3', kind: 'digital', bought: { date: '2026-10-09', time: '14:10' }, started: false, received: { date: '2026-10-11', time: '10:02' }, refundBy: addDays('2026-10-11', 14), refunded: '2026-10-12', kept: 0, back: 5900 },
  { person: 'bruno', course: 'c7', kind: 'service', bought: { date: '2026-09-07', time: '12:30' }, sessionsHeld: 2, of: 26, received: { date: '2026-09-19', time: '09:15' }, refundBy: addDays('2026-09-19', 14), refunded: '2026-10-01', kept: Math.floor(42000 * 2 / 26), back: 42000 - Math.floor(42000 * 2 / 26) },
];
export const APPLICATIONS = [{ person: 'samir', for: 'B1 Evenings — Term 2', sent: '2026-10-10', state: 'waiting', answers: [['Current level', 'A2, self-assessed'], ['Why this course', 'I start a job in Lisbon in January.'], ['Evenings free', 'Tue, Thu']] }];
export const ANNOUNCEMENTS = [{ to: 'Teen B1', by: 'marta', at: { date: '2026-10-12', time: '17:50' }, text: 'Wednesday we meet in Room 4. Bring your reading log.', guardiansCopied: true }];
export const SHARE_RULES = [{ course: 'c4', payee: 'kofi', percent: 50, of: 'net of VAT and the provider fee' }];
