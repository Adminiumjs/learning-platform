/**
 * The school's own pages: the shell, the screen on show, the toast. Each slice
 * of T14 adds its screens to `SCREENS`.
 */
import { useEffect, useState } from "react";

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
import Enrol from "../screens/customer/enrol/Enrol.tsx";
import Plans from "../screens/customer/enrol/Plans.tsx";
import { enrolRest, parseEnrol, type EnrolWay } from "../screens/customer/enrol/route.ts";
import type { EnrolDone, EnrolRequest } from "../data/port.ts";
import { app, go, refresh, refreshMine, setSaved, signInThen, signOut, useApp } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import type { CustomerView } from "../surface-nav.ts";
import { offered, partOffered } from "./screens.ts";

/** The menu item each view lights up. */
const ACTIVE: Record<CustomerView, string | null> = {
  home: "courses",
  signin: null,
  course: "courses",
  compare: "courses",
  programmes: "programmes",
  saved: "learn",
  membership: "plans",
  enrol: "courses",
};


export function CustomerApp() {
  const { t, locale, dir } = useI18n();
  const { port, view, rest, after, query, catalogue, mine, theme, school, me, modules, link, offline, toast } = useApp((s) => s);
  const [sending, setSending] = useState<string | null>(null);
  const [pickedPlan, setPickedPlan] = useState<string | null>(null);
  const [done, setDone] = useState<{ rest: string; done: EnrolDone } | null>(null);
  const [placesTick, setPlacesTick] = useState(0);
  const outline = useAsync(async () => (port === null || view !== "course" || rest === null ? [] : port.outline(rest)), [port, view, rest]);
  const enrolling = view === "enrol" ? parseEnrol(rest) : null;
  const courseId = view === "course" ? rest : (enrolling?.courseId ?? null);
  const places = useAsync(async () => (port === null || courseId === null ? null : port.places(courseId)), [port, courseId, me, placesTick]);
  const online = useAsync(async () => (port === null || view !== "membership" ? null : port.joinOnline()), [port, view]);
  const guardian = useAsync(async () => (port === null || view !== "enrol" || me?.minor !== true ? null : port.guardian()), [port, view, me]);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => app.set({ toast: null }), 4000);
    return () => clearTimeout(id);
  }, [toast]);
  if (port === null) return null;
  const isOffered = (v: CustomerView) => offered(v, port.source);
  const shape = me === null ? "visitor" : shapeFor(modules, me);
  const body = (() => {
    if (school === null) return offline ? null : <Loading />;
    if (offline) return <CantReach school={school.name} onRetry={() => void refresh()} />;
    switch (view) {
      case "signin":
        return (
          <SignIn
            port={port}
            school={school}
            link={link}
            onLinkTaken={() => app.set({ link: null })}
            onSignedIn={() => {
              void refresh().then(() => {
                app.set({ after: null });
                go(after?.view ?? "home", after?.rest ?? null);
              });
            }}
            onBack={() => go("home")}
          />
        );
    }
    if (catalogue === null) return <Loading />;
    const held = new Set((mine?.holdings ?? []).filter((h) => h.state !== "ended").map((h) => h.courseId));
    const open = (id: string) => go("course", id);
    // Today, as the school's pages count days (`YYYY-MM-DD`), by the source's clock.
    const today = new Date(port.now()).toISOString().slice(0, 10);
    const course = courseId === null ? undefined : catalogue.courses.find((c) => c.id === courseId);
    const src = port.source;
    const can = { checkout: partOffered("enrol", "checkout", src), free: partOffered("enrol", "free", src), credit: partOffered("enrol", "credit", src), waiting: partOffered("enrol", "waiting", src) };
    const member = (mine?.memberships ?? []).find((x) => x.current);
    const value = <T,>(a: { status: string; value?: T }): T | null => (a.status === "ready" ? (a.value ?? null) : null);
    const toEnrol = (c: string, way: EnrolWay) => (me === null ? signInThen("enrol", enrolRest(c, way)) : go("enrol", enrolRest(c, way)));
    switch (view) {
      case "home":
        return (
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
            sending={sending}
            picked={pickedPlan}
            onJoin={(planId) => {
              if (me === null) {
                signInThen("membership");
                return;
              }
              setSending(planId);
              port
                .joinPlan(planId, locale)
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
              <p className="sub">{t("enrol.signIn")}</p>
              <Btn kind="primary" onClick={() => signInThen("enrol", rest)}>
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
      case "saved":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <Saved cat={catalogue} saved={mine?.saved ?? []} today={today} onOpen={open} onRemove={(id) => void setSaved(id, false)} onCourses={() => go("home")} />;
    }
  })();
  return (
    <div className="lp" data-side="customer" data-theme={theme} data-signed-in={me !== null} dir={dir} lang={locale}>
      {school === null ? (
        <main id="main" className="shell-main">
          {offline ? <CantReach school="" onRetry={() => void refresh()} /> : body}
        </main>
      ) : (
        <Shell
          school={school}
          shape={shape}
          active={ACTIVE[view]}
          who={me === null ? null : (me.name ?? me.email ?? "")}
          email={me?.email ?? null}
          isOffered={isOffered}
          go={(v) => go(v)}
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
          <span>{t(toast as MessageKey)}</span>
        </div>
      ) : null}
    </div>
  );
}
