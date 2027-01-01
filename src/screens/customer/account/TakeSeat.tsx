/**
 * An invitation to a company's seat (`seat/<invitation>-<its code>`, the link in its e-mail). Somebody signed out signs in
 * or makes their account here, whether the school lets strangers make one or not; the seat is then theirs at a press.
 * Adminium gives it only to the address it was sent to, whoever holds the link.
 */
import { useState } from "react";

import { Btn, Note } from "../../../components/ui.tsx";
import type { AgeAnswer, LearnerPort, Me, School } from "../../../data/port.ts";
import { useI18n } from "../../../i18n/index.tsx";
import SignIn from "../SignIn.tsx";

/** The invitation and its code, out of the address; an invitation from before it had a code is opened by signing in. */
export function parseSeat(rest: string | null): { id: string; code: string | null } | null {
  const found = /^(\d{1,18})(?:-([A-Za-z0-9]{8,32}))?-?$/.exec(rest ?? "");
  return found === null ? null : { id: found[1]!, code: found[2] ?? null };
}

export interface TakeSeatProps {
  port: LearnerPort;
  school: School;
  seat: { id: string; code: string | null };
  me: Me | null;
  onSignedIn: () => void;
  onMailed: (email: string, age: AgeAnswer | null) => void;
  onOpened: () => void;
  onTaken: () => void;
  onSignOut: () => void;
  onBack: () => void;
  /** A test's: the invitation was not for them. */
  start?: "notYours";
}

export default function TakeSeat({ port, school, seat, me, onSignedIn, onMailed, onOpened, onTaken, onSignOut, onBack, start }: TakeSeatProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"notYours" | "failed" | null>(start ?? null);
  if (me === null)
    return (
      <SignIn
        key="seat"
        port={port}
        school={school}
        link={null}
        {...(seat.code === null ? {} : { seat: seat.code, start: { step: "make" as const } })}
        onLinkTaken={() => undefined}
        onOpened={onOpened}
        onMailed={onMailed}
        onSignedIn={onSignedIn}
        onBack={onBack}
      />
    );
  const take = () => {
    setBusy(true);
    setProblem(null);
    port
      .takeSeat(seat.id)
      .then(
        (taken) => (taken ? onTaken() : setProblem("notYours")),
        () => setProblem("failed"),
      )
      .finally(() => setBusy(false));
  };
  return (
    <div className="narrow col" style={{ gap: 14 }}>
      <h1 className="h1">{t("seat.title")}</h1>
      <p className="sub">{t("seat.intro", { school: school.name })}</p>
      {me.email !== null ? (
        <p className="tiny">
          {t("seat.as")} <bdi dir="ltr">{me.email}</bdi>
        </p>
      ) : null}
      {problem !== null ? (
        <Note tone="t-danger" icon="circle-alert" alert>
          {t(problem === "notYours" ? "seat.notYours" : "signin.other")}
        </Note>
      ) : null}
      <Btn kind="primary" disabled={busy} onClick={take}>
        {t("seat.take")}
      </Btn>
      {problem === "notYours" ? <Btn onClick={onSignOut}>{t("seat.otherAddress")}</Btn> : null}
    </div>
  );
}
