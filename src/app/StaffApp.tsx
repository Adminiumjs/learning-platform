/**
 * The staff side: the frame (menus by job, the person), the screen on show, the toast. Each screen draws its own
 * header with `Page` (`staff/Frame.tsx`). A view with no screen yet, or one this person's menu doesn't hold, opens
 * their first screen instead.
 */
import { Suspense, useEffect } from "react";

import { useI18n } from "../i18n/index.tsx";
import { Frame, Page } from "../staff/Frame.tsx";
import { menuFor, PARAM_PARENT } from "../staff/nav.ts";
import { Loading, Note, ScreenFailed, Toast } from "../staff/parts.tsx";
import { goStaff, staff, useStaff } from "../staff/state.ts";
import type { StaffView } from "../surface-nav.ts";
import { Catch } from "./Catch.tsx";
import { STAFF_SCREENS_BUILT } from "./staffScreens.ts";

const clearToast = () => staff.set({ toast: null });
const isBuilt = (key: string) => STAFF_SCREENS_BUILT[key as StaffView] !== undefined;

export function StaffApp({ built = isBuilt }: { built?: (key: string) => boolean }) {
  const { t } = useI18n();
  const { port, view, school, embedded, theme, toast } = useStaff((s) => s);
  const me = port?.me() ?? null;
  const menu = me?.role ? menuFor(me.role, built).flatMap((g) => g.items.map((i) => i.key as StaffView)) : [];
  // The owner also opens set-up, reached from School settings.
  const open = me?.role === "owner" ? [...menu, "setup" as StaffView] : menu;
  const landing = menu[0] ?? null;
  const parent = PARAM_PARENT[view];
  const allowed = (open.includes(view) || (parent !== undefined && open.includes(parent))) && built(view);
  useEffect(() => {
    if (!allowed && landing !== null && landing !== view) goStaff(landing);
  }, [allowed, landing, view]);
  if (port === null || me === null) return null;
  const Screen = allowed ? STAFF_SCREENS_BUILT[view] : undefined;
  // E7, the live panel, is a narrow window of its own beside the call: drawn without the frame (T15a).
  if (view === "liveclass" && Screen !== undefined)
    return (
      <Catch instead={<ScreenFailed />}>
        <Suspense fallback={<Loading />}>
          <Screen port={port} />
        </Suspense>
      </Catch>
    );
  return (
    <Frame school={school} me={me} view={view} go={goStaff} built={built} embedded={embedded} theme={theme}>
      {Screen !== undefined ? (
        <Catch key={view} instead={<ScreenFailed />}>
          <Suspense fallback={<Loading />}>
            <Screen port={port} />
          </Suspense>
        </Catch>
      ) : (
        <Page title={t("staff.nothingHere")}>
          <Note tone={me.role === null ? "t-warn" : "t-info"} icon={me.role === null ? "circle-alert" : "info"}>
            {me.role === null ? t("staff.noRole") : t("staff.nothingHereSub")}
          </Note>
        </Page>
      )}
      {toast !== null ? <Toast text={toast.text} {...(toast.undo !== undefined ? { undo: toast.undo } : {})} onDone={clearToast} /> : null}
    </Frame>
  );
}
