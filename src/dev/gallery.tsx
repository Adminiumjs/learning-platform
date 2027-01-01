/**
 * DEV ONLY (never built: `vite.config.ts` builds `index.html` alone). One comp
 * board drawn from the real components, chosen by the address:
 * `gallery.html?b=<board>&theme=dark&dir=rtl`, at the width the viewport has.
 * The fidelity check screenshots each beside its board
 * (`workplan/92-t14/0-base.md`).
 */
import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import "../styles/classroom.css";
import "../styles/looks.css";

import { offered } from "../app/screens.ts";
import type { MenuShape } from "../app/menus.ts";
import { Shell } from "../components/Shell.tsx";
import { CantReach, Locked, NotFound, NothingYet, WaitingGrade } from "../components/States.tsx";
import { catalogueOf } from "../data/catalogue.ts";
import { SAMPLE_DEVICES, sampleCatalogueRows, sampleExtras, sampleSource, sampleRows } from "../data/sampleSource.ts";
import { SAMPLE_MOMENT } from "../data/sample.ts";
import { schoolOf } from "../data/schoolRow.ts";
import { I18nProvider, translator } from "../i18n/index.tsx";
import Compare from "../screens/customer/catalogue/Compare.tsx";
import CoursePage from "../screens/customer/catalogue/CoursePage.tsx";
import Courses from "../screens/customer/catalogue/Courses.tsx";
import Programmes from "../screens/customer/catalogue/Programmes.tsx";
import Saved from "../screens/customer/catalogue/Saved.tsx";
import SignIn from "../screens/customer/SignIn.tsx";
import Enrol, { type EnrolProps } from "../screens/customer/enrol/Enrol.tsx";
import Plans from "../screens/customer/enrol/Plans.tsx";
import type { EnrolWay } from "../screens/customer/enrol/route.ts";
import { firstLock, nextLesson } from "../screens/customer/learn/agenda.ts";
import Live, { type LiveStep } from "../screens/customer/learn/Live.tsx";
import Schedule, { Feed } from "../screens/customer/learn/Schedule.tsx";
import { AcademyToday, MyLearning, SchoolToday } from "../screens/customer/learn/Today.tsx";
import { termWeek } from "../data/catalogue.ts";
import { addDays, mondayOf } from "../i18n/format.ts";
import type { Step } from "../screens/customer/signInFlow.ts";
import Discussion, { ReportSheet } from "../screens/customer/talk/Discussion.tsx";
import Lesson, { type LessonTab } from "../screens/customer/talk/Lesson.tsx";
import Messages from "../screens/customer/talk/Messages.tsx";
import Rooms from "../screens/customer/talk/Rooms.tsx";
import Assignment from "../screens/customer/work/Assignment.tsx";
import PeerReview from "../screens/customer/work/PeerReview.tsx";
import { QuizResult, QuizRules, QuizTake } from "../screens/customer/work/Quiz.tsx";
import { WorkListRoute } from "../app/WorkRoutes.tsx";
import Check, { CheckResult } from "../screens/customer/results/Check.tsx";
import Account, { EndLink } from "../screens/customer/account/Account.tsx";
import { AbsenceNote, Invite, SeenNote, Student, Students, WardBand, Week, type StudentTab } from "../screens/guardian/Guardian.tsx";
import Money, { CancelSheet, WithdrawalNote, WithdrawMembershipSheet, WithdrawSteps, type MemberCard } from "../screens/customer/account/Money.tsx";
import Referrals from "../screens/customer/account/Referrals.tsx";
import Team from "../screens/customer/account/Team.tsx";
import Grades from "../screens/customer/results/Grades.tsx";
import ReportCard from "../screens/customer/results/ReportCard.tsx";
import { Help } from "../screens/customer/shared/Help.tsx";
import { Cancel } from "../screens/customer/leave/Cancel.tsx";
import { Withdraw } from "../screens/customer/leave/Withdraw.tsx";
import { LegalEmpty, LegalLinks, LegalPage, PrivacyLine, ReferralConsent } from "../screens/customer/shared/Legal.tsx";
import * as SampleText from "../data/school-sample-text.js";
import type { LegalKind } from "../data/port.ts";

const q = new URLSearchParams(location.search);
const board = q.get("b") ?? "index";
const theme = q.get("theme") === "dark" ? "dark" : "light";
const dir = q.get("dir") === "rtl" ? "rtl" : "ltr";
/** The language the boards speak (`?lang=ar-EG`; T17's eight). */
const lang = q.get("lang") ?? "en-US";
/** A look the boards wear (`?skin=soft|editorial`, P8 E). */
const skin = q.get("skin") ?? undefined;
const school = schoolOf(sampleRows()["settings"]?.[0] ?? {});
const t = translator("en-US");
const nop = () => undefined;

// The catalogue as the sample holds it, and Aylin's rows (S2b, S17).
const rows = sampleRows();
const cat = catalogueOf(sampleCatalogueRows(rows), sampleExtras(rows));
const aylin = sampleSource({ as: "aylin.demir@example.com" });
const [holdings, saved, applications, memberships] = await Promise.all([aylin.holdings(), aylin.saved(), aylin.applications(), aylin.memberships()]);
const leo = sampleSource({ as: "leo.santos@example.com" });
const leoGuardian = await leo.guardian();
const byTitle = (title: string) => {
  const c = cat.courses.find((x) => x.title === title);
  if (c === undefined) throw new Error(`no course "${title}" in the sample`);
  return c;
};
const emails = byTitle("Business English Emails");
const meetings = byTitle("Meetings in English");
const cafe = byTitle("Café Portuguese");
const outlineOf = async (id: string) => ({ status: "ready" as const, value: await aylin.outline(id) });
const [emailsOutline, meetingsOutline] = await Promise.all([outlineOf(emails.id), outlineOf(meetings.id)]);
const today = new Date(SAMPLE_MOMENT).toISOString().slice(0, 10);
const ALL = { checkout: true, free: true, credit: true, waiting: true };
const course = (c: typeof emails, outline: typeof emailsOutline, signedIn: boolean, picked: number) => (
  <CoursePage
    cat={cat}
    school={school}
    course={c}
    signedIn={signedIn}
    holding={undefined}
    saved={false}
    outline={outline}
    onSave={nop}
    onCompare={nop}
    member={signedIn ? memberships[0] : undefined}
    can={ALL}
    onEnrol={nop}
    onPlan={nop}
    picked={picked}
    now={new Date(SAMPLE_MOMENT).toISOString()}
  />
);

// Slice 3, at the sample's morning: Aylin's learning and week (S7, S7b, S15, S16), Leo's day (S7c).
const nowIso = new Date(SAMPLE_MOMENT).toISOString();
const monday = mondayOf(today);
const [aylinCerts, aylinWeek, leoWeek, live9] = await Promise.all([aylin.certificates(), aylin.agenda(monday, addDays(monday, 6)), leo.agenda(monday, addDays(monday, 6)), aylin.liveSession("9")]);
const going = holdings.filter((h) => h.state !== "ended");
const nexts = Object.fromEntries(await Promise.all(going.map(async (h) => [h.courseId, nextLesson(await aylin.outline(h.courseId), h.lessonsDone ?? 0, nowIso)] as const)));
const evOutline = await aylin.outline(byTitle("B1 Evenings — Term 1").id);
const tw = termWeek(cat, today)!;
const holidays = cat.breaks.filter((b) => b.kind === "holiday" && (b.termId === null || b.termId === tw.term.id));
const learning = (title?: string) => (
  <MyLearning cat={cat} school={school} holdings={holdings} certificates={aylinCerts} member={memberships[0]} next={nexts} title={title} onResume={nop} onCertificate={nop} onUseCredit={nop} onCourses={nop} />
);
const schedule = (mode: "week" | "list") => (
  <Schedule school={school} title={t("nav.schedule")} agenda={aylinWeek} monday={monday} today={today} week={{ week: tw.week, of: tw.of }} holidays={holidays} onFeed={nop} mode={mode} />
);
// S16 at 19:05 (during) and after the class, its recording up.
const LIVE_AT: Record<LiveStep, string> = { before: nowIso, during: "2026-10-13T18:05:00.000Z", after: "2026-10-13T19:40:00.000Z" };
const liveBoard = (step: LiveStep) => {
  const l = step === "after" ? { ...live9, present: true, recording: { url: "https://meet.example.com/recordings/tessera-b1-9", removeOn: null } } : live9;
  return (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} data-signed-in>
      <Live school={school} live={l} now={LIVE_AT[step]} step={step} sending={false} wrongCode={false} onJoin={nop} onCode={nop} onAsk={nop} onQuiz={nop} onBack={nop} />
    </div>
  );
};

// S5: Hugo buys Business English Emails; S5s every way, each as its own card.
const german = byTitle("German A2 Intensive");
const germanPlaces = await sampleSource({ as: "hugo.martins@example.com" }).places(german.id);
const enrol = (c: typeof emails, way: EnrolWay, over: Partial<EnrolProps> = {}) => (
  <Enrol
    cat={cat}
    school={school}
    course={c}
    way={way}
    me={{ minor: false }}
    member={undefined}
    places={null}
    guardian={null}
    done={null}
    sending={false}
    onEnrol={nop}
    onWait={nop}
    onCourse={nop}
    onPlans={nop}
    {...over}
  />
);
const offerOf = (c: typeof emails, bundle = false) => cat.offers.find((o) => o.courseIds.includes(c.id) && o.bundle === bundle && !o.seats)!.id;
const pron = byTitle("Pronunciation Lab: English sounds");
const evenings = byTitle("B1 Evenings — Term 1");
const ENROL_STATES: [string, ReactNode][] = [
  ["Free", enrol(byTitle("Spanish Starter"), { kind: "free" })],
  ["In parts", enrol(evenings, { kind: "offer", offerId: offerOf(evenings) })],
  ["Bundle", enrol(emails, { kind: "offer", offerId: offerOf(emails, true) })],
  ["Credit", enrol(meetings, { kind: "credit" }, { member: memberships[0] })],
  ["Waiting list", enrol(german, { kind: "wait" }, { places: germanPlaces })],
  ["A minor", enrol(pron, { kind: "offer", offerId: offerOf(pron) }, { me: { minor: true }, guardian: leoGuardian })],
  [
    "Confirmed",
    enrol(emails, { kind: "offer", offerId: offerOf(emails) }, { done: { kind: "paid", offerId: offerOf(emails), amount: 59, at: "2026-10-07T17:42:00Z", startNow: false, withdrawUntil: "2026-10-21T17:42:00Z" } }),
  ],
];

// Slice 4: Aylin's lesson, its notes, B1 Evenings' questions, her room; Leo's messages.
const lessonOf = (title: string) => String((rows["lessons"] ?? []).find((l) => l["title"] === title && String(l["course_id"]) === byTitle("B1 Evenings — Term 1").id)?.["id"]);
const polite = await aylin.lesson(lessonOf("Making polite requests"));
const politeNotes = await aylin.notes(polite.id);
const evId = byTitle("B1 Evenings — Term 1").id;
const evQuestions = await aylin.posts(evId, "lesson");
const aylinRooms = await aylin.rooms();
const leoMessages = await leo.conversations();
const lessonBoard = (lessonId: string, tab: LessonTab = "notes", failed = false) =>
  frame("academy", "Aylin Demir", "learn", <LessonBoard lessonId={lessonId} tab={tab} failed={failed} />);
function LessonBoard({ lessonId, tab, failed }: { lessonId: string; tab: LessonTab; failed: boolean }) {
  const l = LESSONS.get(lessonId)!;
  return (
    <Lesson school={school} lesson={l} tab={tab} notes={l.id === polite.id ? politeNotes : []} questions={evQuestions.filter((p) => p.lessonId === l.id)} sending={null} failed={failed} onTab={nop} onOpen={nop} onPosition={nop} onTime={nop} onMarkDone={nop} onAddNote={nop} onEditNote={nop} onDeleteNote={nop} onAsk={nop} onReply={nop} onReport={nop} />
  );
}
const LESSONS = new Map(
  await Promise.all([polite.id, lessonOf("Complaints"), lessonOf("Lesson 12")].map(async (id) => [id, await aylin.lesson(id)] as const)),
);
// Omar's own hidden post (S9's "what the author of a hidden post sees").
const omar = sampleSource({ as: "omar.benali@example.com" });
const omarHidden = (await omar.posts(evId, "class")).filter((p) => p.hidden !== null);

// Slice 5: Aylin's complaint e-mail, her peer review and Unit 4 check; Joana's extension; Leo's Vocabulary 3.
const assignmentOf = (title: string) => String((rows["assignments"] ?? []).find((a) => a["title"] === title)?.["id"]);
const complaint = await aylin.work(assignmentOf("A complaint e-mail"));
const joanaComplaint = await sampleSource({ as: "joana.pires@example.com" }).work(complaint.id);
const graded = {
  ...complaint,
  submission: { ...complaint.submission!, state: "graded" as const, handedInAt: "2026-10-15T20:10:00.000Z" },
  grade: { mark: 78, outOf: 100, comment: "Clear and polite. Your request at the end is good; add a date by which you need an answer.", by: "Daniel Okafor" },
};
const aylinPeer = await aylin.peerReview(assignmentOf("Unit 3 opinion paragraph"));
const unit4 = await aylin.quiz(assignmentOf("Unit 4 check"));
const vocab3 = await leo.quiz(assignmentOf("Vocabulary 3"));
const unit4Start = await aylin.startAttempt(unit4.id);
const unit4Take = "refused" in unit4Start ? null : { ...unit4Start, attempt: { ...unit4Start.attempt, endsAt: "2026-10-13T08:41:00.000Z" }, answers: { 1: 1, 2: 1, 3: [0] } };
const lateAttempt = { ...unit4.taken[0]!, id: "late", score: null, scoreOf: null, essayWaiting: false, state: "handed_in" as const, late: true, endsAt: "2026-10-13T08:41:00.000Z" };
// Slice 6: Aylin's grades and certificate, Leo's report card, the check.
const aylinGrades = (await aylin.grades()).filter((g) => g.title === "B1 Evenings — Term 1");
const leoCards = await leo.reportCards();
const checkOf = async (code: string) => (await sampleSource().checkCertificate(code))!;
const aylinCheck = await checkOf(aylinCerts[0]!.code!);
const leoCheck = await checkOf(String((rows["certificates"] ?? []).find((c) => c["course_id"] === null)?.["code"]));
const gradesBoard = (failed = false) =>
  frame(
    "academy",
    "Aylin Demir",
    "grades",
    <Grades school={school} grades={failed ? [] : aylinGrades} certificates={aylinCerts} reportCards={[]} name="Aylin Demir" checkAt="tessera.example/check" printing={null} onPrint={nop} onLinkedIn={nop} onCopy={nop} onReport={nop} />,
  );
// Slice 7: Joana's account, Leo's guardian, Aylin's money, Hugo's and Grace's and Bruno's withdrawals, Nuno's team, Ella's referrals.
const joana = sampleSource({ as: "joana.pires@example.com" });
const joanaMe = (await joana.me())!;
const leoMe = (await leo.me())!;
const [joanaLinks, leoLinks, aylinBought, aylinMembers, aylinHeld] = await Promise.all([joana.guardianLinks(), leo.guardianLinks(), aylin.purchases(), aylin.memberships(), aylin.holdings()]);
const hugo = sampleSource({ as: "hugo.martins@example.com" });
const hugoBought = await hugo.purchases();
const [graceW] = await sampleSource({ as: "grace.kim@example.com" }).withdrawals();
const [brunoW] = await sampleSource({ as: "bruno.teixeira@example.com" }).withdrawals();
const nunoTeam = (await sampleSource({ as: "nuno.alves@example.com" }).team())!;
const ellaRefs = (await sampleSource({ as: "ella.fischer@example.com" }).referrals())!;
const pick3 = cat.plans.find((p) => p.id === aylinMembers[0]!.planId)!;
const aylinMember: MemberCard = {
  membership: aylinMembers[0]!,
  planName: pick3.name,
  price: pick3.price,
  credits: pick3.credits,
  opened: aylinHeld.filter((h) => h.way === "credit").map((h) => ({ title: cat.courses.find((c) => c.id === h.courseId)?.title ?? "", done: h.lessonsDone, of: h.lessonsOf })),
  plans: cat.plans.filter((p) => p.id !== pick3.id).map((p) => ({ id: p.id, name: p.name, price: p.price })),
};
const sheet = (node: ReactNode, w = 440) => (
  <div className="dlg pad" style={{ width: w, maxWidth: "100%" }}>
    {node}
  </div>
);
const accountBoard = () =>
  frame(
    "academy",
    "Joana Pires",
    null,
    <Account zone={school.zone} me={joanaMe} applications={[]} links={joanaLinks} devices={SAMPLE_DEVICES} canDownload saving={false} onSave={nop} onAnswer={nop} onEnd={nop} onMoney={nop} onSignOutEverywhere={nop} onDownload={nop} onErase={nop} />,
  );
const moneyBoard = () =>
  frame(
    "creator",
    "Aylin Demir",
    "account",
    <Money billing={null} onBilling={() => undefined} onOpenInvoice={() => undefined} zone={school.zone} currency={school.currency} school={school.name} keepYears={school.keepYears} name="Aylin Demir" tab="purchases" purchases={aylinBought} withdrawals={[]} member={aylinMember} invoices={[]} canWithdraw sending={false} onTab={nop} onCancel={nop} onUndo={nop} onChange={nop} onCard={nop} onWithdraw={nop} />,
  );
// Slice 8: Carla follows Leo and Clara; Rita's and Joana's invitations.
const carla = sampleSource({ as: "carla.santos@example.com" });
const carlaWards = await carla.wards();
const [leoWard, claraWard] = await Promise.all(carlaWards.map((w) => carla.ward(w.id)));
const leoSummary = await carla.wardWeek(carlaWards[0]!.id, new Date(carla.now()).toISOString());
const visitor = sampleSource();
const [ritaInvite, joanaInvite, endedInvite] = await Promise.all([visitor.invitation("link-3"), visitor.invitation("link-4"), visitor.invitation("link-5")]);
const guard = (id: string, body: ReactNode) =>
  frame(
    "guardian",
    "Carla Santos",
    "students",
    <>
      <WardBand wards={carlaWards} selected={id} onSelect={nop} />
      {body}
    </>,
  );
const studentTab = (tab: StudentTab) => guard(carlaWards[0]!.id, <Student school={school} ward={leoWard!} tab={tab} canNote onTab={nop} onAbsence={nop} />);
const inviteFrame = (node: ReactNode) => frame("visitor", null, null, node);
const shelf = await sampleSource().legal();
const ptShelf = { ...shelf, texts: { privacy: { body: SampleText.PRIVACY_PT.map(([h, p]) => `## ${h}\n\n${p}`).join("\n\n"), language: "pt-PT" } } };
const legalBoard = (kind: LegalKind) => frame("visitor", null, null, <LegalPage kind={kind} shelf={kind === "privacy" && q.get("pt") !== null ? ptShelf : shelf} onWithdraw={nop} onCancel={nop} />);
const privacyCard = (label: string, node: ReactNode) => (
  <figure className="col" style={{ gap: 8, margin: 0 }}>
    <figcaption className="tiny">{label}</figcaption>
    <div className="card pad col" style={{ gap: 10 }}>
      {node}
    </div>
  </figure>
);
const privacyField = (id: string, label: string, value: string, line: ReactNode) => (
  <div className="fld">
    <label className="lbl" htmlFor={id}>
      {label}
    </label>
    <input id={id} className="in" type="email" defaultValue={value} aria-describedby={`${id}-h`} />
    <span className="tiny" id={`${id}-h`}>
      {line}
    </span>
  </div>
);
const quizState = (name: string, node: ReactNode) => (
  <figure key={name} className="col" style={{ gap: 8, margin: 0 }}>
    <figcaption className="tiny">{name}</figcaption>
    {node}
  </figure>
);

const frame = (shape: MenuShape, who: string | null, active: string | null, body: ReactNode, menuOpen = false, withAnn = false) => (
  <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} data-signed-in={who !== null}>
    <Shell school={withAnn ? { ...school, announcement: "Term 2 enrolment is open until Mon 21 Dec." } : school} shape={shape} active={active} who={who} email={who === null ? null : "aylin.demir@example.com"} isOffered={(v) => offered(v, "sample")} go={nop} onSignIn={nop} onSignOutEverywhere={nop} allItems menuOpen={menuOpen}>
      {body}
    </Shell>
  </div>
);

const shellNote = (shape: string) => (
  <>
    <p className="sub">The {shape}'s menu. Account is the avatar, top right, on every shape.</p>
    <div style={{ height: 360 }} />
  </>
);

const signIn = (step: Step) =>
  frame(
    "visitor",
    null,
    null,
    <SignIn port={sampleSource()} school={school} link={null} onLinkTaken={nop} onSignedIn={nop} onBack={nop} start={{ step, email: "aylin.demir@example.com", code: "482 917" }} />,
  );

const states = (
  <div className="col" style={{ gap: 28 }}>
    <Locked title="Unit 5 · Meetings" when="Thu 15 Oct, 19:00" />
    <div className="row">
      <b className="grow">A complaint e-mail</b>
      <WaitingGrade />
    </div>
    <CantReach school={school.name} kept onRetry={nop} />
    <NothingYet title={t("state.nothingCourses")} text={t("state.nothingCoursesSub")} />
    <NotFound onCourses={nop} />
  </div>
);

const BOARDS: Record<string, () => ReactNode> = {
  // Slice 9: P8 C the legal pages, B the band, D the privacy lines; P1 F Help.
  "c-terms": () => legalBoard("terms"),
  "c-privacy": () => legalBoard("privacy"),
  "c-withdrawal": () => legalBoard("withdrawal"),
  "c-accessibility": () => legalBoard("accessibility"),
  "c-notice": () => legalBoard("notice"),
  // Leaving with no sign-in: the two forms and a receipt.
  withdraw: () => frame("visitor", null, null, <Withdraw port={visitor} school={school} me={null} onCancel={nop} />),
  "withdraw-sent": () => frame("visitor", null, null, <Withdraw port={visitor} school={school} me={null} sent={{ name: "Nora Kay", contract: "Business English Emails", email: "nora.kay@example.com", number: "WD-1001", receivedAt: nowIso }} />),
  cancel: () => frame("visitor", null, null, <Cancel port={visitor} school={school} me={null} example="All courses, monthly" />),
  "c-ar": () => frame("visitor", null, null, <LegalPage kind="privacy" shelf={ptShelf} />),
  "c-acc-empty": () => frame("visitor", null, null, <LegalEmpty kind="accessibility" studio="#" />),
  "b-privacy-only": () => <LegalLinks.Provider value={{ kinds: ["privacy"], open: nop }}>{frame("visitor", null, "courses", <div style={{ height: 120 }} />)}</LegalLinks.Provider>,
  d: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 24 }}>
        {privacyCard("Sign-up (S6): e-mail", <>{privacyField("d-1", t("signin.email"), "aylin.demir@example.com", <PrivacyLine>{t("legal.signUpLine")}</PrivacyLine>)}<button type="button" className="btn btn-p wide">{t("signin.send")}</button></>)}
        {privacyCard("Buy (S5): before paying", <><button type="button" className="btn btn-p wide">{t("enrol.pay")}</button><PrivacyLine>{t("legal.buyLine", { school: school.name })}</PrivacyLine></>)}
        {privacyCard("Guardian (P2 A): prove your e-mail", privacyField("d-3", t("g.yourEmail"), "rita.costa@example.com", <PrivacyLine>{t("legal.proveLine", { name: "Maya" })}</PrivacyLine>))}
        {privacyCard("Absence note (P2 E): no health details", <div className="fld"><label className="lbl" htmlFor="d-4">{t("g.noteOptional")}</label><textarea id="d-4" className="in" rows={4} aria-describedby="d-4-h" /><span className="tiny" id="d-4-h"><PrivacyLine>{t("legal.absenceLine", { name: "Leo" })}</PrivacyLine></span></div>)}
        <figure className="col" style={{ gap: 8, margin: 0 }}>
          <figcaption className="tiny">Referral (S23): the visitor's consent line</figcaption>
          <ReferralConsent school={school.name} name="Ella" onAllow={nop} onRefuse={nop} />
        </figure>
      </div>
    </div>
  ),
  help: () => frame("academy", "Aylin Demir", null, <Help open={1} />),
  "shell-visitor": () => frame("visitor", null, "courses", shellNote("visitor")),
  "shell-creator": () => frame("creator", "Aylin Demir", "learn", shellNote("creator")),
  "shell-academy": () => frame("academy", "Aylin Demir", "today", shellNote("academy")),
  "shell-school": () => frame("school", "Leo Santos", "today", shellNote("school")),
  "shell-guardian": () => frame("guardian", "Carla Santos", "students", shellNote("guardian")),
  "shell-menu": () => frame("academy", "Aylin Demir", "today", <div style={{ height: 420 }} />, true),
  // T17: P8 A, the school's announcement under the header (the slots a look fills).
  "p8-a": () => frame("academy", "Aylin Demir", "today", shellNote("academy"), false, true),
  "s6-email": () => signIn("email"),
  "s6-make": () => signIn("make"),
  "s6-code": () => signIn("code"),
  "s6-age": () => signIn("age"),
  "s6-refused": () => signIn("refused"),
  "f-states": () => frame("academy", "Aylin Demir", null, states),
  s1: () => frame("visitor", null, "courses", <Courses cat={cat} school={school} held={new Set()} query="" onQuery={nop} onOpen={nop} />),
  "s1-panel": () => frame("visitor", null, "courses", <Courses cat={cat} school={school} held={new Set()} query="" onQuery={nop} onOpen={nop} panelOpen />),
  "s1-aylin": () =>
    frame("creator", "Aylin Demir", "courses", <Courses cat={cat} school={school} held={new Set(holdings.map((h) => h.courseId))} query="" onQuery={nop} onOpen={nop} onSaved={nop} savedCount={saved.length} />),
  s2: () => frame("visitor", null, "courses", course(emails, emailsOutline, false, 2)),
  s2b: () => frame("creator", "Aylin Demir", "courses", course(meetings, meetingsOutline, true, 0)),
  "s2-held": () =>
    frame(
      "creator",
      "Aylin Demir",
      "courses",
      <CoursePage cat={cat} school={school} course={emails} signedIn holding={holdings.find((h) => h.courseId === emails.id)} saved outline={emailsOutline} onSave={nop} onCompare={nop} />,
    ),
  "s2-connected": () => frame("visitor", null, "courses", <CoursePage cat={cat} school={school} course={emails} signedIn={false} holding={undefined} saved={false} outline={{ status: "waiting", waits: ["LA24"] }} onSave={nop} onCompare={nop} />),
  s2c: () => frame("visitor", null, "courses", <CoursePage cat={cat} school={school} course={cafe} signedIn={false} holding={undefined} saved={false} outline={{ status: "ready", value: [] }} onSave={nop} onCompare={nop} onStart={nop} />),
  s3: () => frame("visitor", null, "programmes", <Programmes cat={cat} school={school} today={today} signedIn={false} applications={[]} onApply={nop} onOpenCourse={nop} />),
  "s3-aylin": () => frame("creator", "Aylin Demir", null, <Programmes cat={cat} school={school} today={today} signedIn applications={applications} onApply={nop} onOpenCourse={nop} />),
  s17: () => frame("creator", "Aylin Demir", "learn", <Saved cat={cat} saved={saved} today={today} onOpen={nop} onRemove={nop} onCourses={nop} />),
  "s17-empty": () => frame("creator", "Aylin Demir", "learn", <Saved cat={cat} saved={[]} today={today} onOpen={nop} onRemove={nop} onCourses={nop} />),
  s18: () => frame("visitor", null, "courses", <Compare cat={cat} school={school} course={emails} onBack={nop} />),
  s4: () => frame("visitor", null, "plans", <Plans cat={cat} school={school} memberships={[]} online sending={null} onJoin={nop} picked={cat.plans.find((p) => p.covers === "credits")?.id ?? null} />),
  "s4-aylin": () => frame("creator", "Aylin Demir", null, <Plans cat={cat} school={school} memberships={memberships} online sending={null} onJoin={nop} />),
  "s4-closed": () => frame("visitor", null, "plans", <Plans cat={cat} school={school} memberships={[]} online={false} sending={null} onJoin={nop} />),
  s7: () => frame("creator", "Aylin Demir", "learn", learning()),
  s7b: () =>
    frame(
      "academy",
      "Aylin Demir",
      "today",
      <AcademyToday school={school} agenda={aylinWeek} now={nowIso} week={{ week: tw.week, of: tw.of }} lock={firstLock(evOutline, nowIso)} onLive={nop} onDue={nop} />,
    ),
  s7c: () => frame("school", "Leo Santos", "today", <SchoolToday school={school} name="Leo" agenda={leoWeek} now={nowIso} term={{ name: tw.term.name, week: tw.week }} onWork={nop} />),
  "s7-connected": () => frame("academy", "Aylin Demir", "today", learning(t("nav.today"))),
  s15: () => frame("academy", "Aylin Demir", "schedule", schedule("week")),
  "s15-list": () => frame("academy", "Aylin Demir", "schedule", schedule("list")),
  s15f: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="dlg" style={{ width: 440, padding: 22 }}>
        <Feed link="https://tessera.example/feed/u/9f2c…e41" sending={false} onCopy={nop} onReset={nop} />
      </div>
    </div>
  ),
  "s16-before": () => liveBoard("before"),
  "s16-during": () => liveBoard("during"),
  "s16-after": () => liveBoard("after"),
  s8: () => lessonBoard(polite.id),
  "s8-overview": () => lessonBoard(polite.id, "overview"),
  "s8s-locked": () => lessonBoard(lessonOf("Lesson 12")),
  "s8s-prereq": () => lessonBoard(lessonOf("Complaints")),
  "s8s-cantplay": () => lessonBoard(polite.id, "notes", true),
  s9: () =>
    frame(
      "academy",
      "Aylin Demir",
      "class",
      <Discussion school={school} courses={[{ id: evId, title: "B1 Evenings — Term 1" }]} courseId={evId} tab="lesson" filter="all" posts={evQuestions} lessons={[]} sending={null} onCourse={nop} onTab={nop} onFilter={nop} onAsk={nop} onReply={nop} onReport={nop} onRooms={nop} />,
    ),
  "s9-hidden": () =>
    frame(
      "academy",
      "Omar Benali",
      "class",
      <Discussion school={school} courses={[{ id: evId, title: "B1 Evenings — Term 1" }]} courseId={evId} tab="class" filter="mine" posts={omarHidden} lessons={[]} sending={null} onCourse={nop} onTab={nop} onFilter={nop} onAsk={nop} onReply={nop} onReport={nop} />,
    ),
  s9s: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="dlg" style={{ width: 440, padding: 22 }}>
        <ReportSheet sending={false} onSend={nop} onCancel={nop} />
      </div>
    </div>
  ),
  s10: () => frame("academy", "Aylin Demir", "class", <Rooms school={school} rooms={aylinRooms} sending={null} onPost={nop} onReport={nop} onQuestions={nop} />),
  s19: () =>
    frame(
      "school",
      "Leo Santos",
      "messages",
      <Messages school={school} conversations={leoMessages} selected={leoMessages.find((c) => c.with === "Marta Ferreira")?.id ?? null} now={nowIso} guardian={leoGuardian?.name ?? null} sending={null} writing={false} onSelect={nop} onWrite={nop} onSend={nop} onStart={nop} />,
    ),
  "s19-write": () =>
    frame("school", "Leo Santos", "messages", <Messages school={school} conversations={leoMessages} selected={null} now={nowIso} guardian={leoGuardian?.name ?? null} sending={null} writing onSelect={nop} onWrite={nop} onSend={nop} onStart={nop} />),
  s11: () => frame("academy", "Aylin Demir", "learn", <Assignment school={school} work={complaint} now={nowIso} sending={null} filesOn onAskMore={nop} onSave={nop} onHandIn={nop} />),
  "s11s-extension": () => frame("academy", "Joana Pires", "learn", <Assignment school={school} work={joanaComplaint} now={nowIso} sending={null} filesOn onAskMore={nop} onSave={nop} onHandIn={nop} />),
  "s11s-graded": () => frame("academy", "Aylin Demir", "learn", <Assignment school={school} work={graded} now="2026-10-20T09:00:00.000Z" sending={null} filesOn onSave={nop} onHandIn={nop} />),
  s12: () => frame("academy", "Aylin Demir", "learn", <PeerReview school={school} peer={aylinPeer} sending={false} onSend={nop} onDone={nop} />),
  // T18: the paragraph's files, named by number (files stripped of names).
  "s12-files": () => frame("academy", "Aylin Demir", "learn", <PeerReview school={school} peer={{ ...aylinPeer, items: aylinPeer.items.map((i, k) => (k === 1 ? { ...i, files: ["File 1.docx"] } : i)) }} sending={false} onSend={nop} onDone={nop} />),
  s13: () => frame("academy", "Aylin Demir", "learn", unit4Take === null ? <p>refused</p> : <QuizTake school={school} quiz={unit4} start={unit4Take} first={2} saving={false} onAnswer={nop} onHandIn={nop} />),
  s13s: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="enrol-states">
        {quizState("Rules", <QuizRules school={school} quiz={unit4} now={nowIso} refused={null} starting={false} onStart={nop} onSignIn={nop} />)}
        {quizState("Extra time", <QuizRules school={school} quiz={vocab3} now={nowIso} refused={null} starting={false} onStart={nop} onSignIn={nop} />)}
        {quizState("Result", <QuizResult school={school} quiz={unit4} attempt={unit4.taken[0]!} />)}
        {quizState("Not open", <QuizRules school={school} quiz={unit4} now={nowIso} refused={{ reason: "not_open", opensAt: "2026-10-19T08:00:00.000Z" }} starting={false} onStart={nop} onSignIn={nop} />)}
        {quizState("Session ends", <QuizRules school={school} quiz={unit4} now={nowIso} refused={{ reason: "session_ends" }} starting={false} onStart={nop} onSignIn={nop} />)}
        {quizState("Late", <QuizResult school={school} quiz={unit4} attempt={lateAttempt} />)}
      </div>
    </div>
  ),
  work: () => frame("school", "Leo Santos", "work", <WorkListRoute port={leo} school={school} />),
  s14: () => gradesBoard(),
  g1: () => guard(carlaWards[0]!.id, <Students onOpenInvoice={() => undefined} school={school} ward={leoWard!} canNote sending={false} onApprove={nop} onAbsence={nop} onStudent={nop} onWeek={nop} />),
  g1b: () => guard(carlaWards[1]!.id, <Students onOpenInvoice={() => undefined} school={school} ward={claraWard!} canNote sending={false} onApprove={nop} onAbsence={nop} onStudent={nop} onWeek={nop} />),
  g2: () => studentTab("grades"),
  "g2s-timetable": () => studentTab("timetable"),
  "g2s-attendance": () => studentTab("attendance"),
  "g2s-messages": () => studentTab("messages"),
  e: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="enrol-states">
        {quizState("Form: the day, a reason, no health details", sheet(<AbsenceNote name="Leo Santos" days={["2026-10-14"]} zone={school.zone} sending={false} sent={null} onSend={nop} />))}
        {quizState("Sent", sheet(<AbsenceNote name="Leo Santos" days={[]} zone={school.zone} sending={false} sent={{ sentAt: "2026-10-11T17:40:00Z", to: "Marta Ferreira" }} onSend={nop} />))}
        {quizState("Seen: the teacher's acknowledgement", sheet(<SeenNote by={leoWard!.absenceNotes[0]?.seenBy ?? "Marta Ferreira"} />))}
      </div>
    </div>
  ),
  f: () => guard(carlaWards[0]!.id, <Week school={school} week={leoSummary} />),
  a: () => inviteFrame(<Invite invite={ritaInvite} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />),
  "a-code": () => inviteFrame(<Invite invite={ritaInvite} zone={school.zone} step={{ kind: "code", email: "rita.costa@example.com", triesLeft: null }} sending={false} onEmail={nop} onCode={nop} />),
  "a-office": () => inviteFrame(<Invite invite={{ ...ritaInvite!, proved: { on: "2026-10-09T17:30:00Z", waitingFor: "office" } }} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />),
  "a-student": () => inviteFrame(<Invite invite={{ ...joanaInvite!, proved: { on: "2026-10-10T17:30:00Z", waitingFor: "student" } }} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />),
  "a-ended": () => inviteFrame(<Invite invite={endedInvite} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />),
  // T17: the invitation opened from its e-mail on a live install, before the address is proved (names no student).
  "a-anon": () => inviteFrame(<Invite invite={{ student: "", school: school.name, ended: false, proved: null }} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />),
  "a-none": () => inviteFrame(<Invite invite={null} zone={school.zone} step={{ kind: "email" }} sending={false} onEmail={nop} onCode={nop} />),
  s20: () => accountBoard(),
  s20s: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="enrol-states">
        {quizState("Leo: a minor's guardian link", sheet(<Account zone={school.zone} me={leoMe} applications={[]} links={leoLinks} devices={null} canDownload={false} saving={false} onSave={nop} onAnswer={nop} onEnd={nop} onMoney={nop} onSignOutEverywhere={nop} onDownload={nop} onErase={nop} />, 1180))}
        {quizState("End: an adult ends a link at once", sheet(<EndLink link={{ ...joanaLinks[0]!, state: "active" }} sending={false} onKeep={nop} onEnd={nop} />))}
      </div>
    </div>
  ),
  s20m: () => moneyBoard(),
  "s20m-invoices": () =>
    frame(
      "creator",
      "Rita Costa",
      "account",
    <Money
      billing={{ business: true, company: "Costa Lda", street: "Rua Um 1", postcode: "1000-001", city: "Lisboa", country: "PT", taxId: "PT000000000", reference: "" }}
      onBilling={() => undefined}
      onOpenInvoice={() => undefined}
      zone={school.zone}
      currency={school.currency}
      school={school.name}
      keepYears={school.keepYears}
      name="Rita Costa"
      tab="invoices"
      purchases={[]}
      withdrawals={[]}
      member={null}
      invoices={[
        { id: "1", no: "INV-0007", what: "Teen B1 · Term 1 fee", amount: 360, state: "due", due: "2026-10-20", paid: null, pauses: true },
        { id: "2", no: "INV-0003", what: "Workbook", amount: 24, state: "paid", due: "2026-10-01", paid: null, credits: [{ no: "CN-0001", amount: 4, date: "2026-10-02", why: null }] },
      ]}
      canWithdraw
      sending={false}
      onTab={nop}
      onCancel={nop}
      onUndo={nop}
      onChange={nop}
      onCard={nop}
      onWithdraw={nop}
    />,
    ),
  "s20s-money": () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="enrol-states">
        {quizState("Cancel 1", sheet(<CancelSheet zone={school.zone} member={aylinMember} sending={false} onKeep={nop} onCancel={nop} />))}
        {quizState("Cancel 2", sheet(<Money billing={null} onBilling={() => undefined} onOpenInvoice={() => undefined} zone={school.zone} currency={school.currency} school={school.name} keepYears={school.keepYears} name="Aylin Demir" tab="membership" purchases={[]} withdrawals={[]} member={{ ...aylinMember, membership: { ...aylinMember.membership, ending: true, endsAt: aylinMember.membership.paidThrough, renewsAt: null, can: { cancel: false, undo: true, change: false, manage: true } } }} invoices={[]} canWithdraw sending={false} onTab={nop} onCancel={nop} onUndo={nop} onChange={nop} onCard={nop} onWithdraw={nop} />, 520))}
        {quizState("Withdraw 1", sheet(<WithdrawSteps zone={school.zone} currency={school.currency} name="Hugo Martins" open={hugoBought.filter((p) => p.withdrawUntil !== null)} sending={false} done={null} onSend={nop} onClose={nop} />))}
        {quizState("Withdraw from a membership", sheet(<WithdrawMembershipSheet membership={{ id: "m1", planName: pick3.name, until: "2026-10-15T08:00:00Z", back: "days" }} sending={false} onKeep={nop} onWithdraw={nop} />))}
        {quizState("Grace: received and refunded", sheet(<WithdrawalNote zone={school.zone} currency={school.currency} w={graceW!} />))}
        {quizState("Bruno: a live course, the sessions held are paid", sheet(<WithdrawalNote zone={school.zone} currency={school.currency} w={brunoW!} />))}
      </div>
    </div>
  ),
  s21: () => frame("creator", "Nuno Alves", "account", <Team zone={school.zone} team={nunoTeam} sending={false} onInvite={nop} onRemove={nop} />),
  s23: () => frame("creator", "Ella Fischer", "account", <Referrals zone={school.zone} currency={school.currency} name="Ella Fischer" view={{ ...ellaRefs, link: "https://tessera.example/r/AF-00000001" }} canTax onCopy={nop} onTax={nop} />),
  s14r: () => frame("school", "Leo Santos", "grades", <ReportCard school={school} card={leoCards[0]!} student="Leo Santos" onPrint={nop} onBack={nop} />),
  s22: () => frame("visitor", null, null, <Check school={school} code={aylinCerts[0]!.code!} state={{ kind: "found", check: aylinCheck }} onScan={nop} onCode={nop} onCheck={nop} />),
  s22s: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="enrol-states">
        {quizState("Minor", <CheckResult school={school} check={leoCheck} />)}
        {quizState("Revoked", <CheckResult school={school} check={{ ...aylinCheck, revokedAt: "2026-10-02T09:00:00.000Z" }} />)}
        {quizState("Unknown", <Check school={school} code="CRT-0000000099" state={{ kind: "unknown" }} onCode={nop} onCheck={nop} />)}
        {quizState("Connected build (no name yet)", <CheckResult school={school} check={{ ...aylinCheck, name: null }} />)}
      </div>
    </div>
  ),
  s5: () => frame("creator", "Hugo Martins", "courses", enrol(emails, { kind: "offer", offerId: offerOf(emails) })),
  s5s: () => (
    <div className="lp" data-skin={skin} data-theme={theme} dir={dir} lang={lang.split("-")[0]} style={{ padding: 24 }}>
      <div className="enrol-states">
        {ENROL_STATES.map(([name, node]) => (
          <figure key={name} className="col" style={{ gap: 8, margin: 0 }}>
            <figcaption className="tiny">{name}</figcaption>
            {node}
          </figure>
        ))}
      </div>
    </div>
  ),
};

const index = (
  <ul style={{ font: "14px system-ui", padding: 24, lineHeight: 2 }}>
    {Object.keys(BOARDS).map((b) => (
      <li key={b}>
        <a href={`?b=${b}`}>{b}</a> · <a href={`?b=${b}&theme=dark`}>dark</a> · <a href={`?b=${b}&dir=rtl`}>rtl</a>
      </li>
    ))}
  </ul>
);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider locale={lang} dir={dir}>{BOARDS[board]?.() ?? index}</I18nProvider>
  </StrictMode>,
);
