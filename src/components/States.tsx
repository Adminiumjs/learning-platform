/**
 * The honest states, designed once (comps P1 F), for every screen to use:
 * locked with when it opens, waiting for a grade, can't reach the school,
 * nothing yet with a next step, not found. The board's "Access ended" and
 * "Paused" are membership and fee states: slices 3 and 7 draw them with their
 * data; "Help" is a shared page (slice 9).
 */
import type { ReactNode } from "react";

import { useI18n } from "../i18n/index.tsx";
import type { IconName } from "./icons.ts";
import { Btn, Chip, Icon, Mono, Note } from "./ui.tsx";

export function Locked({ title, when }: { title: string; when: string }) {
  const { t } = useI18n();
  const [before, after] = t("state.opens", { when: "\u0000" }).split("\u0000");
  return (
    <div className="lock">
      <Icon name="lock" size={18} />
      <span>
        <b>{title}</b>
        <br />
        {before}
        <Mono>{when}</Mono>
        {after}
      </span>
    </div>
  );
}

export function WaitingGrade() {
  const { t } = useI18n();
  return (
    <Chip tone="t-info" icon="hourglass">
      {t("state.waitingGrade")}
    </Chip>
  );
}

export function CantReach({ school, kept = false, onRetry }: { school: string; kept?: boolean; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ alignItems: "flex-start" }}>
      <Note tone="t-warn" icon="wifi-off">
        {t("state.offline", { school })}
        {kept ? ` ${t("state.offlineKept")}` : null}
      </Note>
      <Btn small icon="refresh-cw" onClick={onRetry}>
        {t("common.tryAgain")}
      </Btn>
    </div>
  );
}

export function NothingYet({ icon = "book-marked", title, text, action }: { icon?: IconName; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="col" style={{ alignItems: "center", textAlign: "center", padding: "20px 0" }}>
      <Icon name={icon} size={34} style={{ color: "var(--accent)" }} />
      <b>{title}</b>
      <p className="tiny">{text}</p>
      {action}
    </div>
  );
}

export function NotFound({ onCourses }: { onCourses: () => void }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ alignItems: "flex-start" }}>
      <h1 style={{ fontSize: 18, fontWeight: 800 }}>{t("state.notFoundTitle")}</h1>
      <p className="sub">{t("state.notFoundSub")}</p>
      <Btn small onClick={onCourses}>
        {t("nav.courses")}
      </Btn>
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="row" aria-busy="true" style={{ justifyContent: "center", padding: 40, color: "var(--fg-muted)" }}>
      <Icon name="loader-circle" size={22} className="spin" />
      <span>{t("common.loading")}</span>
    </div>
  );
}
