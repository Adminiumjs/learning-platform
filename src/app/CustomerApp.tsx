/**
 * The school's own pages: the shell, the screen on show, the toast. Each slice
 * of T14 adds its screens to `SCREENS`.
 */
import { useEffect, useState, type CSSProperties } from "react";

import { Shell } from "../components/Shell.tsx";
import { CantReach, Loading, NotFound } from "../components/States.tsx";
import { Btn, Icon } from "../components/ui.tsx";
import { shapeFor } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/messages.ts";
import Compare from "../screens/customer/catalogue/Compare.tsx";
import CoursePage from "../screens/customer/catalogue/CoursePage.tsx";
import Courses from "../screens/customer/catalogue/Courses.tsx";
import Programmes from "../screens/customer/catalogue/Programmes.tsx";
import Saved from "../screens/customer/catalogue/Saved.tsx";
import SignIn from "../screens/customer/SignIn.tsx";
import TakeSeat, { parseSeat } from "../screens/customer/account/TakeSeat.tsx";
import { keepWish } from "../data/wish.ts";
import { afterSignIn } from "../screens/customer/signInFlow.ts";
import Enrol from "../screens/customer/enrol/Enrol.tsx";
import Plans from "../screens/customer/enrol/Plans.tsx";
import { enrolRest, parseEnrol, type EnrolWay } from "../screens/customer/enrol/route.ts";
import { firstLock, liveNow, nextLesson } from "../screens/customer/learn/agenda.ts";
import Live, { liveStep } from "../screens/customer/learn/Live.tsx";
import Schedule, { Feed } from "../screens/customer/learn/Schedule.tsx";
import { AcademyToday, MyLearning, SchoolToday } from "../screens/customer/learn/Today.tsx";
import { onSaleAt, termWeek } from "../data/catalogue.ts";
import { addDays, mondayOf, zonedDay } from "../i18n/format.ts";
import type { EnrolDone, EnrolRequest, OutlineModule } from "../data/port.ts";
import { app, forgetWho, go, refresh, refreshMine, setSaved, signInThen, signOut, stillThem, useApp } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import type { CustomerView } from "../surface-nav.ts";
import { offered, partOffered } from "./screens.ts";
import { ClassRoute, LessonRoute, MessagesRoute, RoomsRoute } from "./TalkRoutes.tsx";
import { CheckRoute, GradesRoute, ReportRoute } from "./ResultsRoutes.tsx";
import { GuardianRoute, InviteRoute } from "./GuardianRoutes.tsx";
import { AccountRoute, MoneyRoute, ReferralsRoute, TeamRoute, moneyTabOf } from "./AccountRoutes.tsx";
import { Help } from "../screens/customer/shared/Help.tsx";
import { Cancel } from "../screens/customer/leave/Cancel.tsx";
import { Withdraw } from "../screens/customer/leave/Withdraw.tsx";
import { LegalEmpty, LegalLinks, LegalPage, ReferralConsent } from "../screens/customer/shared/Legal.tsx";
import { LEGAL_KINDS, type LegalKind } from "../data/port.ts";
import { AssignmentRoute, openWork, PeerRoute, QuizRoute, WorkListRoute } from "./WorkRoutes.tsx";

/** The menu item each view lights up. */
const ACTIVE: Record<CustomerView, string | null> = {
  home: "courses",
  signin: null,
  seat: null,
  course: "courses",
  compare: "courses",
  programmes: "programmes",
  saved: "learn",
  membership: "plans",
  enrol: "courses",
  day: "today",
  learning: "learn",
  schedule: "schedule",
  live: null,
  lesson: "learn",
  class: "class",
  rooms: "class",
  messages: "messages",
  work: "work",
  assignment: "learn",
  peer: "learn",
  quiz: "learn",
  grades: "grades",
  report: "grades",
  check: null,
  account: "account",
  money: "account",
  team: "account",
  referrals: "account",
  students: "students",
  student: "students",
  week: "students",
  invite: null,
  legal: null,
  help: null,
  withdraw: null,
  cancel: null,
};

/** The pages of somebody's own, which nobody opens signed out. */
const OWN_PAGES: ReadonlySet<CustomerView> = new Set(["students", "student", "week", "day", "learning", "schedule", "class", "rooms", "messages", "account", "money", "team", "referrals", "grades", "report", "work", "assignment", "peer", "quiz", "saved", "live"]);

export function CustomerApp() {
  const { t, locale, dir } = useI18n();
  const { port, view, rest, after, query, catalogue: read, mine, theme, school, me: person, modules, link, offline, toast } = useApp((s) => s);
  // Somebody who came back signed in without having said their age (D15) is a visitor until they have: a device kept
  // signed in passes S6 by, and the question with it.
  // Somebody else's link, opened on that device, is opened first.
  const [byLink] = useState(link !== null);
  const asking = afterSignIn(person) === "age" && !(byLink && view === "signin");
  const me = asking ? null : person;
  const [sending, setSending] = useState<string | null>(null);
  const [pickedPlan, setPickedPlan] = useState<string | null>(null);
  const [done, setDone] = useState<{ rest: string; done: EnrolDone } | null>(null);
  const [placesTick, setPlacesTick] = useState(0);
  const outline = useAsync(async () => (port === null || view !== "course" || rest === null ? [] : port.outline(rest)), [port, view, rest]);
  const enrolling = view === "enrol" ? parseEnrol(rest) : null;
  const courseId = view === "course" ? rest : (enrolling?.courseId ?? null);
  const places = useAsync(async () => (port === null || courseId === null ? null : port.places(courseId)), [port, courseId, me, placesTick]);
  const online = useAsync(async () => (port === null || view !== "membership" ? null : port.joinOnline()), [port, view]);
  const pays = useAsync(async () => (port === null || (view !== "course" && view !== "enrol") ? null : port.paysOnline()), [port, view]);
  const guardian = useAsync(async () => (port === null || view !== "enrol" || me?.minor !== true ? null : port.guardian()), [port, view, me]);
  // Slice 3: the week (S7b, S7c, S15), the certificates and where each course picks up (S7), the live session (S16).
  const [feed, setFeed] = useState<{ link: string | null } | null>(null);
  const [joined, setJoined] = useState<ReadonlySet<string>>(new Set());
  const [wrongCode, setWrongCode] = useState(false);
  const [liveTick, setLiveTick] = useState(0);
  const nowIso = port === null ? "" : new Date(port.now()).toISOString();
  const zone = school?.zone ?? "UTC";
  const catalogue = read === null ? null : onSaleAt(read, nowIso, zone);
  const dayNow = port === null ? "" : zonedDay(nowIso, zone);
  const learnerShape = me === null ? "visitor" : shapeFor(modules, me);
  const weekOn = port !== null && partOffered("day", "week", port.source) && (learnerShape === "academy" || learnerShape === "school");
  const agenda = useAsync(
    async () => (port === null || me === null || !((view === "day" && weekOn) || view === "schedule") ? null : port.agenda(mondayOf(dayNow), addDays(mondayOf(dayNow), 6))),
    [port, view, me, weekOn, dayNow],
  );
  const certificates = useAsync(async () => (port === null || me === null || (view !== "day" && view !== "learning") ? [] : port.certificates()), [port, view, me]);
  const heldIds = (mine?.holdings ?? []).filter((h) => h.state !== "ended").map((h) => h.courseId).join(",");
  const outlines = useAsync(async () => {
    if (port === null || me === null || (view !== "day" && view !== "learning")) return {};
    const ids = heldIds === "" ? [] : heldIds.split(",");
    const read = await Promise.all(ids.map((id) => port.outline(id).then((o) => [id, o] as const, () => [id, null] as const)));
    return Object.fromEntries(read);
  }, [port, view, me, heldIds]);
  const live = useAsync(async () => (port === null || view !== "live" || rest === null ? null : port.liveSession(rest)), [port, view, rest, liveTick]);
  // Slice 9: the owner's legal texts (the band links only what is written), and a referral link's visitor (D).
  const legal = useAsync(async () => (port === null ? null : port.legal()), [port]);
  const refCode = view === "home" && me === null ? rest : null;
  const referrer = useAsync(async () => (port === null || refCode === null || !partOffered("home", "consent", port.source) ? null : port.referrer(refCode)), [port, refCode]);
  const [consent, setConsent] = useState<"allowed" | "refused" | null>(null);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => app.set({ toast: null }), 4000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    const looked = () => {
      if (document.visibilityState === "visible") void stillThem();
    };
    document.addEventListener("visibilitychange", looked);
    return () => document.removeEventListener("visibilitychange", looked);
  }, []);
  if (port === null) return null;
  // Team and Referrals are offered to a learner who bought seats or refers people.
  const isOffered = (v: CustomerView) => offered(v, port.source) && (v !== "team" || mine?.roles.team === true) && (v !== "referrals" || mine?.roles.affiliate === true);
  // The band links the pages written, and Accessibility only where its door is served (LA14).
  const legalKinds: readonly LegalKind[] =
    legal.status === "ready" && legal.value !== null ? LEGAL_KINDS.filter((k) => legal.value!.texts[k] !== undefined && (k !== "accessibility" || partOffered("legal", "accessibility", port.source))) : [];
  // A guardian (slice 8) has the guardian's menus and lands on G1.
  const shape = me === null ? "visitor" : me.guards ? "guardian" : shapeFor(modules, me);
  const body = (() => {
    if (school === null) return offline ? null : <Loading />;
    if (offline) return <CantReach school={school.name} onRetry={() => void refresh()} />;
    switch (view) {
      case "legal": {
        const kind = LEGAL_KINDS.find((k) => k === rest);
        const shelf = legal.status === "ready" ? legal.value : null;
        if (legal.status === "loading") return <Loading />;
        if (kind === undefined || shelf === null) return <NotFound onCourses={() => go("home")} />;
        // An empty page: nothing links to it; the owner's preview shows it empty (C-acc-empty). Only the sample knows it is
        // a preview: a connected build cannot tell the owner from a customer until LA31.
        if (shelf.texts[kind] === undefined) return port.source === "sample" ? <LegalEmpty kind={kind} studio={null} /> : <NotFound onCourses={() => go("home")} />;
        if (!legalKinds.includes(kind)) return <NotFound onCourses={() => go("home")} />;
        // Withdrawing and cancelling online, both with no sign-in; somebody signed in withdraws in their account (S20m).
        const inAccount = me !== null && partOffered("money", "withdraw", port.source);
        return <LegalPage kind={kind} shelf={shelf} onWithdraw={() => (inAccount ? go("money", "withdraw") : go("withdraw"))} onCancel={() => go("cancel")} />;
      }
      case "help":
        return <Help />;
      // Before the catalogue is read, and whoever is asking: nothing stands between the link and the form.
      case "withdraw":
        return <Withdraw key={person?.id ?? ""} port={port} school={school} me={person} onCancel={() => go("cancel")} />;
      case "cancel": {
        const plans = (catalogue?.plans ?? []).filter((p) => p.partsOf == null);
        const running = (mine?.memberships ?? []).filter((m) => !m.over);
        const held = running.length === 1 ? (catalogue?.plans.find((p) => p.id === running[0]!.planId)?.name ?? "") : "";
        return <Cancel key={person?.id ?? ""} port={port} school={school} me={person} held={held} example={plans[0]?.name ?? null} />;
      }
    }
    // Everything but the pages above, which are open to all, waits for the answer.
    if (asking)
      return (
        <SignIn
          key="age"
          port={port}
          school={school}
          link={null}
          start={{ step: "age" }}
          onLinkTaken={() => undefined}
          onSignedIn={() => {
            void refresh().then(() => {
              if (app.get().view === "signin") go("day");
            });
          }}
          onBack={() => {
            app.set({ me: null, mine: null });
            go("home");
          }}
        />
      );
    switch (view) {
      case "signin":
        return (
          <SignIn
            port={port}
            school={school}
            link={link}
            onLinkTaken={() => app.set({ link: null })}
            onOpened={forgetWho}
            {...(after?.make === true ? { start: { step: "make" as const } } : {})}
            onMailed={(email, age) => keepWish(email, { view: after?.view ?? null, rest: after?.rest ?? null, age })}
            onSignedIn={(wish) => {
              // Where they were going: this tab knows, or the one they left for their e-mail does.
              const to = after ?? (wish?.view == null ? null : { view: wish.view, rest: wish.rest });
              void refresh().then(() => {
                app.set({ after: null });
                go(to?.view ?? "day", to?.rest ?? null);
              });
            }}
            onBack={() => go("home")}
          />
        );
    }
    // A link from an e-mail, or a page opened again once the sign-in has run out: they sign in there, and it opens.
    const signInHere = <SignIn key="own" port={port} school={school} link={null} onLinkTaken={() => undefined} onOpened={forgetWho} onMailed={(email, age) => keepWish(email, { view, rest, age })} onSignedIn={() => void refresh()} onBack={() => go("home")} />;
    if (me === null && OWN_PAGES.has(view)) return signInHere;
    if (view === "seat") {
      const seat = parseSeat(rest);
      if (seat === null) return <NotFound onCourses={() => go("home")} />;
      return (
        <TakeSeat
          port={port}
          school={school}
          seat={seat}
          me={me}
          onOpened={forgetWho}
          onMailed={(email, age) => keepWish(email, { view, rest, age })}
          onSignedIn={() => void refresh()}
          onTaken={() => {
            app.set({ toast: "seat.taken" });
            void refresh().then(() => go("learning"));
          }}
          onSignOut={() => void signOut(false).then(() => go("seat", rest))}
          onBack={() => go("home")}
        />
      );
    }
    if (catalogue === null) return <Loading />;
    const held = new Set((mine?.holdings ?? []).filter((h) => h.state !== "ended").map((h) => h.courseId));
    const open = (id: string) => go("course", id);
    // Today, as the school's pages count days (`YYYY-MM-DD`), by the source's clock.
    const today = zonedDay(new Date(port.now()).toISOString(), school.zone);
    const course = courseId === null ? undefined : catalogue.courses.find((c) => c.id === courseId);
    const src = port.source;
    // Not answered: the page offers it, and Adminium decides when it is pressed.
    const takesPay = pays.status === "ready" ? pays.value : pays.status === "error" ? true : null;
    const can = { checkout: partOffered("enrol", "checkout", src) && takesPay === true, ask: takesPay === false, free: partOffered("enrol", "free", src), credit: partOffered("enrol", "credit", src), membership: partOffered("enrol", "membership", src), waiting: partOffered("enrol", "waiting", src) };
    const member = (mine?.memberships ?? []).find((x) => x.current);
    const value = <T,>(a: { status: string; value?: T }): T | null => (a.status === "ready" ? (a.value ?? null) : null);
    const toEnrol = (c: string, way: EnrolWay) => (me === null ? signInThen("enrol", enrolRest(c, way)) : go("enrol", enrolRest(c, way)));
    switch (view) {
      case "students":
      case "student":
      case "week":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <GuardianRoute port={port} school={school} view={view} rest={rest} />;
      case "invite":
        return <InviteRoute port={port} school={school} token={rest} />;
      case "home":
        if (me?.guards === true && isOffered("students")) return <GuardianRoute port={port} school={school} view="students" rest={null} />;
        return (
          <>
            {referrer.status === "ready" && referrer.value !== null && consent === null ? (
              <ReferralConsent
                school={school.name}
                name={referrer.value}
                onAllow={() => {
                  // D49: the click is kept on the server, then the cookie naming it is set; nothing before Allow.
                  setConsent("allowed");
                  if (refCode !== null) port.allowReferral(refCode).catch(() => app.set({ toast: "legal.consentFailed" }));
                }}
                onRefuse={() => setConsent("refused")}
              />
            ) : null}
          <Courses
            cat={catalogue}
            school={school}
            held={held}
            query={query}
            onQuery={(q) => app.set({ query: q })}
            onOpen={open}
            onSaved={me !== null ? () => go("saved") : undefined}
            savedCount={mine?.saved.length ?? 0}
          />
          </>
        );
      case "course":
        if (course === undefined) return <NotFound onCourses={() => go("home")} />;
        return (
          <CoursePage
            cat={catalogue}
            school={school}
            course={course}
            signedIn={me !== null}
            holding={(mine?.holdings ?? []).find((h) => h.courseId === course.id && h.state !== "ended")}
            saved={(mine?.saved ?? []).includes(course.id)}
            outline={partOffered("course", "outline", port.source) ? outline : { status: "waiting", waits: ["LA24"] }}
            now={new Date(port.now()).toISOString()}
            onSave={(on) => void setSaved(course.id, on)}
            onCompare={() => go("compare", course.id)}
            member={member}
            places={value(places)}
            can={can}
            onEnrol={(way) => toEnrol(course.id, way)}
            onStart={course.open && partOffered("course", "openStart", port.source) ? () => {
              const first = outline.status === "ready" ? outline.value.flatMap((m) => m.lessons)[0] : undefined;
              if (first !== undefined) go("lesson", first.id);
            } : undefined}
            onPlan={(planId) => {
              setPickedPlan(planId);
              go("membership");
            }}
          />
        );
      case "compare":
        if (course === undefined) return <NotFound onCourses={() => go("home")} />;
        return <Compare cat={catalogue} school={school} course={course} onBack={() => go("course", course.id)} />;
      case "programmes":
        return (
          <Programmes
            cat={catalogue}
            school={school}
            today={today}
            signedIn={me !== null}
            applications={mine?.applications ?? []}
            sending={sending}
            onOpenCourse={open}
            onApply={(programmeId, termId) => {
              if (me === null) {
                signInThen("programmes");
                return;
              }
              setSending(programmeId);
              port
                .apply(programmeId, termId)
                .then(() => refreshMine())
                .then(
                  () => app.set({ toast: "programme.sent" }),
                  () => app.set({ toast: "programme.notSent" }),
                )
                .finally(() => setSending(null));
            }}
          />
        );
      case "membership":
        return (
          <Plans
            cat={catalogue}
            school={school}
            memberships={mine?.memberships ?? []}
            online={value(online)}
            minor={me?.minor === true}
            sending={sending}
            picked={pickedPlan}
            onJoin={(planId, consent) => {
              if (me === null) {
                signInThen("membership");
                return;
              }
              setSending(planId);
              port
                .joinPlan(planId, locale, consent)
                .then(
                  (url) => {
                    if (url !== null) window.location.assign(url);
                    else if (src === "sample") app.set({ toast: "plans.sample" });
                    else void refreshMine();
                  },
                  () => app.set({ toast: "plans.notJoined" }),
                )
                .finally(() => setSending(null));
            }}
          />
        );
      case "enrol": {
        if (enrolling === null || course === undefined) return <NotFound onCourses={() => go("home")} />;
        const way = enrolling.way;
        const part = way.kind === "offer" ? (me?.minor === true ? "guardian" : "checkout") : way.kind === "wait" ? "waiting" : way.kind;
        if (!partOffered("enrol", part, src)) return <NotFound onCourses={() => go("home")} />;
        if (me === null)
          return (
            <div className="narrow col" style={{ gap: 14 }}>
              <h1 className="h1">{t("enrol.title")}</h1>
              <p className="sub">{t(school.signUp ? "enrol.signInOrMake" : "enrol.signIn")}</p>
              {school.signUp ? (
                <Btn kind="primary" onClick={() => signInThen("enrol", rest, true)}>
                  {t("signin.makeTitle")}
                </Btn>
              ) : null}
              <Btn {...(school.signUp ? {} : { kind: "primary" as const })} onClick={() => signInThen("enrol", rest)}>
                {t("shell.signIn")}
              </Btn>
            </div>
          );
        const send = (req: EnrolRequest) => {
          setSending("enrol");
          port
            .enrol(req)
            .then(
              (d) => {
                if (d.kind === "page") {
                  window.location.assign(d.url);
                  return;
                }
                setDone({ rest: rest ?? "", done: d });
                if (src === "sample" && d.kind === "paid") app.set({ toast: "enrol.sampleSent" });
                return refreshMine();
              },
              () => app.set({ toast: "enrol.notSent" }),
            )
            .finally(() => setSending(null));
        };
        return (
          <Enrol
            pays={takesPay}
            parts={partOffered("enrol", "parts", src)}
            cat={catalogue}
            school={school}
            course={course}
            way={way}
            me={me}
            member={member}
            places={value(places)}
            guardian={value(guardian)}
            done={done !== null && done.rest === rest ? done.done : null}
            sending={sending === "enrol"}
            onEnrol={send}
            onWait={(classId) => {
              setSending("enrol");
              port
                .joinWaitingList(course.id, classId)
                .then(
                  () => {
                    app.set({ toast: "enrol.listed" });
                    setPlacesTick((n) => n + 1);
                  },
                  () => app.set({ toast: "enrol.notSent" }),
                )
                .finally(() => setSending(null));
            }}
            onCourse={() => go("course", course.id)}
            onPlans={() => go("membership")}
          />
        );
      }
      case "day":
      case "learning": {
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        // A guardian holds no course (D45): their first page is G1.
        if (me.guards && isOffered("students")) return <GuardianRoute port={port} school={school} view="students" rest={null} />;
        const week = termWeek(catalogue, today);
        const a = value(agenda);
        if (view === "day" && weekOn && a === null) return agenda.status === "error" ? <CantReach school={school.name} onRetry={agenda.reload} /> : <Loading />;
        if (view === "day" && weekOn && a !== null) {
          if (shape === "school")
            return <SchoolToday school={school} name={(me.name ?? "").split(" ")[0] ?? ""} agenda={a} now={nowIso} term={week === null ? null : { name: week.term.name, week: week.week }} onWork={isOffered("assignment") ? openWork : undefined} />;
          const s = liveNow(a.items, nowIso);
          const o = s === null ? null : (value(outlines) as Record<string, OutlineModule[] | null> | null)?.[s.courseId];
          return <AcademyToday school={school} agenda={a} now={nowIso} week={week === null ? null : { week: week.week, of: week.of }} lock={o == null ? null : firstLock(o, nowIso)} onLive={(id) => go("live", id)} onDue={isOffered("assignment") ? openWork : undefined} />;
        }
        const outs = (value(outlines) ?? {}) as Record<string, OutlineModule[] | null>;
        const next = Object.fromEntries(
          (mine?.holdings ?? []).flatMap((h) => {
            const o = outs[h.courseId];
            return o === undefined || o === null ? [] : [[h.courseId, nextLesson(o, h.lessonsDone ?? 0, nowIso)]];
          }),
        );
        return (
          <MyLearning
            cat={catalogue}
            school={school}
            holdings={mine?.holdings ?? []}
            certificates={value(certificates) ?? []}
            member={member}
            next={next}
            title={view === "day" ? t("nav.today") : undefined}
            onResume={(id) => {
              const n = next[id];
              if (n?.open === true && isOffered("lesson")) go("lesson", n.id);
              else open(id);
            }}
            onUseCredit={() => go("home")}
            onCourses={() => go("home")}
          />
        );
      }
      case "schedule": {
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        const a = value(agenda);
        if (a === null) return agenda.status === "error" ? <CantReach school={school.name} onRetry={agenda.reload} /> : <Loading />;
        const week = termWeek(catalogue, today);
        const holidays = catalogue.breaks.filter((b) => b.kind === "holiday" && (week === null || b.termId === null || b.termId === week.term.id));
        const feedOn = partOffered("schedule", "feed", src);
        return (
          <>
            <Schedule
              school={school}
              title={shape === "school" ? t("nav.timetable") : t("nav.schedule")}
              agenda={a}
              monday={mondayOf(today)}
              today={today}
              week={week === null ? null : { week: week.week, of: week.of }}
              holidays={holidays}
              onFeed={
                feedOn
                  ? () => {
                      setFeed({ link: null });
                      port.calendarFeed().then(
                        (link) => setFeed({ link }),
                        () => {
                          setFeed(null);
                          app.set({ toast: "state.notSaved" });
                        },
                      );
                    }
                  : undefined
              }
            />
            {feed !== null ? (
              <div className="dlg-back" onClick={(e) => e.target === e.currentTarget && setFeed(null)}>
                <div className="dlg" role="dialog" aria-modal="true" aria-labelledby="feed-title">
                  <Feed
                    link={feed.link}
                    sending={sending === "feed"}
                    onClose={() => setFeed(null)}
                    onCopy={() => {
                      if (feed.link === null) return;
                      navigator.clipboard?.writeText(feed.link).then(
                        () => app.set({ toast: "feed.copied" }),
                        () => app.set({ toast: "feed.notCopied" }),
                      );
                    }}
                    onReset={() => {
                      setSending("feed");
                      port
                        .resetCalendarFeed()
                        .then(
                          (link) => {
                            setFeed({ link });
                            app.set({ toast: "feed.wasReset" });
                          },
                          () => app.set({ toast: "state.notSaved" }),
                        )
                        .finally(() => setSending(null));
                    }}
                  />
                </div>
              </div>
            ) : null}
          </>
        );
      }
      case "live": {
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        const l = value(live);
        if (live.status === "error") return <NotFound onCourses={() => go("day")} />;
        if (l === null) return <Loading />;
        return (
          <Live
            school={school}
            live={l}
            now={nowIso}
            step={liveStep(l, nowIso, joined.has(l.id))}
            sending={sending === "live"}
            wrongCode={wrongCode}
            onBack={() => go("day")}
            onQuiz={l.quiz?.assignmentId != null && isOffered("quiz") ? () => go("quiz", l.quiz!.assignmentId!) : undefined}
            onJoin={() => {
              if (l.meetingLink !== null) window.open(l.meetingLink, "_blank", "noopener,noreferrer");
              setJoined(new Set([...joined, l.id]));
            }}
            onCode={(code) => {
              setSending("live");
              port
                .sendSessionCode(l.id, code)
                .then(
                  (ok) => {
                    setWrongCode(!ok);
                    if (ok) setLiveTick((n) => n + 1);
                  },
                  () => app.set({ toast: "live.notSent" }),
                )
                .finally(() => setSending(null));
            }}
            onAsk={
              partOffered("live", "ask", src)
                ? (text) => {
                    port.askLive(l.id, text).then(
                      () => app.set({ toast: "live.asked" }),
                      () => app.set({ toast: "live.notAsked" }),
                    );
                  }
                : undefined
            }
          />
        );
      }
      case "lesson":
        if (rest === null) return <NotFound onCourses={() => go("home")} />;
        // A visitor reads an open course's lessons (S2c); the server answers only those. Any other one asks them to sign in,
        // whether it exists or not.
        if (me === null) return partOffered("course", "openStart", port.source) ? <LessonRoute port={port} school={school} lessonId={rest} visitor closed={signInHere} /> : signInHere;
        return <LessonRoute port={port} school={school} lessonId={rest} />;
      case "class":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <ClassRoute port={port} school={school} cat={catalogue} holdings={mine?.holdings ?? []} />;
      case "rooms":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <RoomsRoute port={port} school={school} />;
      case "messages":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <MessagesRoute port={port} school={school} me={me} />;
      case "account":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <AccountRoute port={port} school={school} me={me} onSignOutEverywhere={() => void signOut(true)} />;
      case "money":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <MoneyRoute port={port} school={school} me={me} tab={moneyTabOf(rest)} />;
      case "team":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <TeamRoute port={port} school={school} />;
      case "referrals":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <ReferralsRoute port={port} school={school} me={me} />;
      case "grades":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <GradesRoute port={port} school={school} me={me} />;
      case "report":
        if (me === null || rest === null) return <NotFound onCourses={() => go("home")} />;
        return <ReportRoute port={port} school={school} me={me} reportId={rest} />;
      case "check":
        return <CheckRoute key={rest ?? ""} port={port} school={school} code={rest} />;
      case "work":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <WorkListRoute port={port} school={school} />;
      case "assignment":
        if (me === null || rest === null) return <NotFound onCourses={() => go("home")} />;
        return <AssignmentRoute port={port} school={school} now={nowIso} assignmentId={rest} source={src} />;
      case "peer":
        if (me === null || rest === null) return <NotFound onCourses={() => go("home")} />;
        return <PeerRoute port={port} school={school} assignmentId={rest} />;
      case "quiz":
        if (me === null || rest === null) return <NotFound onCourses={() => go("home")} />;
        return <QuizRoute port={port} school={school} now={nowIso} assignmentId={rest} onSignIn={() => go("signin")} />;
      case "saved":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <Saved cat={catalogue} saved={mine?.saved ?? []} today={today} onOpen={open} onRemove={(id) => void setSaved(id, false)} onCourses={() => go("home")} />;
    }
  })();
  return (
    <LegalLinks.Provider value={{ kinds: legalKinds, open: (k) => go("legal", k) }}>
    <div
      className="lp"
      data-side="customer"
      data-theme={theme}
      data-skin={school !== null && school.look !== "classroom" ? school.look : undefined}
      // The owner's accent, held to AA (`lib/accent.ts`), in the light theme only: the dark keeps the look's.
      style={school?.accent != null && theme === "light" ? ({ "--accent": school.accent } as CSSProperties) : undefined}
      data-signed-in={me !== null}
      dir={dir}
      lang={locale}
    >
      {school !== null && view === "live" && me !== null ? (
        body
      ) : school === null ? (
        <main id="main" className="shell-main">
          {offline ? <CantReach school="" onRetry={() => void refresh()} /> : body}
        </main>
      ) : (
        <Shell
          school={school}
          shape={shape}
          active={view === "schedule" && shape === "school" ? "timetable" : shape === "guardian" && (view === "home" || view === "day" || view === "learning") ? "students" : shape === "guardian" && view === "student" && app.get().wardTab === "messages" ? "messages" : shape === "guardian" && view === "money" ? "invoices" : ACTIVE[view]}
          who={me === null ? null : (me.name ?? me.email ?? "")}
          email={me?.email ?? null}
          isOffered={isOffered}
          go={(v) => {
            // The guardian's Messages and Invoices open G2's Messages tab and S20m's Invoices.
            if (shape === "guardian" && v === "student") app.set({ wardTab: "messages" });
            if (shape === "guardian" && v === "money") return go("money", "invoices");
            go(v);
          }}
          query={query}
          onSearch={(q) => {
            app.set({ query: q });
            if (view !== "home") go("home");
          }}
          onSignIn={() => go("signin")}
          onSignOutEverywhere={() => void signOut(true)}
        >
          {body}
        </Shell>
      )}
      {toast !== null ? (
        <div role="status" className="toast">
          <Icon name="circle-check" size={16} />
          {/* A key, or words already filled in (a name in them). */}
          <span>{(t(toast as MessageKey) as string | undefined) ?? toast}</span>
        </div>
      ) : null}
    </div>
    </LegalLinks.Provider>
  );
}
