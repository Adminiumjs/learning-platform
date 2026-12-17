/**
 * The school's own pages: the shell, the screen on show, the toast. Each slice
 * of T14 adds its screens to `SCREENS`.
 */
import { useEffect, useState } from "react";

import { Shell } from "../components/Shell.tsx";
import { CantReach, Loading, NotFound } from "../components/States.tsx";
import { Icon } from "../components/ui.tsx";
import { shapeFor } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/messages.ts";
import Compare from "../screens/customer/catalogue/Compare.tsx";
import CoursePage from "../screens/customer/catalogue/CoursePage.tsx";
import Courses from "../screens/customer/catalogue/Courses.tsx";
import Programmes from "../screens/customer/catalogue/Programmes.tsx";
import Saved from "../screens/customer/catalogue/Saved.tsx";
import SignIn from "../screens/customer/SignIn.tsx";
import { app, go, refresh, refreshMine, setSaved, signOut, useApp } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import type { CustomerView } from "../surface-nav.ts";
import { offered, partOffered } from "./screens.ts";

/** The menu item each view lights up. */
const ACTIVE: Record<CustomerView, string | null> = { home: "courses", signin: null, course: "courses", compare: "courses", programmes: "programmes", saved: "learn" };

/** Today, as the school's pages count days (`YYYY-MM-DD`). */
const todayIso = (): string => new Date().toISOString().slice(0, 10);

export function CustomerApp() {
  const { t, locale, dir } = useI18n();
  const { port, view, rest, query, catalogue, mine, theme, school, me, modules, link, offline, toast } = useApp((s) => s);
  const [sending, setSending] = useState<string | null>(null);
  const outline = useAsync(async () => (port === null || view !== "course" || rest === null ? [] : port.outline(rest)), [port, view, rest]);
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
              void refresh().then(() => go("home"));
            }}
            onBack={() => go("home")}
          />
        );
    }
    if (catalogue === null) return <Loading />;
    const held = new Set((mine?.holdings ?? []).filter((h) => h.state !== "ended").map((h) => h.courseId));
    const open = (id: string) => go("course", id);
    const course = rest === null ? undefined : catalogue.courses.find((c) => c.id === rest);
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
            onSave={(on) => void setSaved(course.id, on)}
            onCompare={() => go("compare", course.id)}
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
            today={todayIso()}
            signedIn={me !== null}
            applications={mine?.applications ?? []}
            sending={sending}
            onOpenCourse={open}
            onApply={(programmeId, termId) => {
              if (me === null) {
                go("signin");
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
      case "saved":
        if (me === null) return <NotFound onCourses={() => go("home")} />;
        return <Saved cat={catalogue} saved={mine?.saved ?? []} today={todayIso()} onOpen={open} onRemove={(id) => void setSaved(id, false)} onCourses={() => go("home")} />;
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
