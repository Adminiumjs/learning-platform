/**
 * The school's own pages: the shell, the screen on show, the toast. Each slice
 * of T14 adds its screens to `SCREENS`.
 */
import { useEffect } from "react";

import { Shell } from "../components/Shell.tsx";
import { CantReach, Loading, NothingYet } from "../components/States.tsx";
import { Icon } from "../components/ui.tsx";
import { shapeFor } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/messages.ts";
import SignIn from "../screens/customer/SignIn.tsx";
import { app, go, refresh, signOut, useApp } from "../state/app.ts";
import type { CustomerView } from "../surface-nav.ts";
import { offered } from "./screens.ts";

/** The menu item each view lights up. */
const ACTIVE: Record<CustomerView, string | null> = { home: "courses", signin: null };

export function CustomerApp() {
  const { t, locale, dir } = useI18n();
  const { port, view, theme, school, me, modules, link, offline, toast } = useApp((s) => s);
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
      case "home":
        return <NothingYet title={t("state.nothingCourses")} text={t("state.nothingCoursesSub")} />;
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
          go={go}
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
