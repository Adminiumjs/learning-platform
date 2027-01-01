/**
 * Slice 8's views: G1 My students (`students`), G2 the student (`student/<id>`,
 * its tab kept in the app's state), F the weekly summary (`week/<id>`), E the
 * absence note (a sheet over G1 or G2's Attendance), and P2 A the invitation
 * (`invite/<token>`, for anyone with the e-mail's link). Served by the guardian doors (LA10).
 */
import { useState, type ReactNode } from "react";

import { CantReach, Loading, NothingYet } from "../components/States.tsx";
import { NotInTestMode, type GuardianInvite, type LearnerPort, type School } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { openPaper } from "../lib/paper.ts";
import { AbsenceNote, Invite, Student, Students, WardBand, Week, type InviteStep, type StudentTab } from "../screens/guardian/Guardian.tsx";
import { app, go, useApp } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";
import { partOffered } from "./screens.ts";

const failed = () => app.set({ toast: "talk.notSent" });

function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="dlg-back" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="dlg pad" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        {children}
      </div>
    </div>
  );
}

export function GuardianRoute({ port, school, view, rest }: { port: LearnerPort; school: School; view: "students" | "student" | "week"; rest: string | null }) {
  const { t, locale } = useI18n();
  const picked = useApp((s) => s.ward);
  const tab = useApp((s) => s.wardTab);
  const wards = useAsync(() => port.wards(), [port]);
  const list = wards.status === "ready" ? wards.value : null;
  const id = rest ?? picked ?? list?.[0]?.id ?? null;
  const [tick, setTick] = useState(0);
  const ward = useAsync(async () => (id === null ? null : view === "week" ? null : port.ward(id)), [port, id, view, tick]);
  const week = useAsync(async () => (id === null || view !== "week" ? null : port.wardWeek(id, new Date(port.now()).toISOString())), [port, id, view]);
  const [sending, setSending] = useState(false);
  const [absence, setAbsence] = useState<{ sentAt: string; to: string | null } | null | "closed">("closed");
  if (wards.status === "error") return <CantReach school={school.name} onRetry={wards.reload} />;
  if (list === null) return <Loading />;
  if (list.length === 0 || id === null) return <NothingYet icon="users" title={t("nav.students")} text={t("g.nothingWaiting")} />;
  const select = (next: string) => {
    app.set({ ward: next });
    go(view, view === "students" ? null : next);
  };
  const band = <WardBand wards={list} selected={id} onSelect={select} />;
  const canNote = partOffered("student", "absence", port.source);
  if (view === "week") {
    const w = week.status === "ready" ? week.value : null;
    return (
      <>
        {band}
        {week.status === "error" ? <CantReach school={school.name} onRetry={week.reload} /> : w === null ? <Loading /> : <Week school={school} week={w} />}
      </>
    );
  }
  if (ward.status === "error") return <CantReach school={school.name} onRetry={ward.reload} />;
  const v = ward.status === "ready" ? ward.value : null;
  if (v === null)
    return (
      <>
        {band}
        <Loading />
      </>
    );
  return (
    <>
      {band}
      {view === "students" ? (
        <Students
          school={school}
          ward={v}
          canNote={canNote}
          sending={sending}
          onApprove={(approvalId, yes) => {
            setSending(true);
            port
              .answerApproval(approvalId, yes, locale)
              .then((url) => {
                if (url !== null) {
                  location.assign(url);
                  return;
                }
                setTick((n) => n + 1);
                app.set({ toast: yes ? "g.approved" : t("g.declined", { name: v.student.name.split(" ")[0] ?? "" }) });
              }, (e: unknown) => (e instanceof NotInTestMode ? app.set({ toast: "g.testMode" }) : failed()))
              .finally(() => setSending(false));
          }}
          onAbsence={() => setAbsence(null)}
          onStudent={() => go("student", id)}
          onWeek={() => go("week", id)}
          onOpenInvoice={(i) => void openPaper(() => port.invoicePaper(i, locale), t("common.loading")).catch(() => app.set({ toast: "money.notOpened" }))}
        />
      ) : (
        <Student school={school} ward={v} tab={tab} canNote={canNote} onTab={(next: StudentTab) => app.set({ wardTab: next })} onAbsence={() => setAbsence(null)} />
      )}
      {absence !== "closed" ? (
        <Sheet onClose={() => setAbsence("closed")}>
          <AbsenceNote
            name={v.student.name}
            days={v.classDays}
            zone={school.zone}
            sending={sending}
            sent={absence}
            onSend={(on, reason, note) => {
              setSending(true);
              port
                .sendAbsence(id, on, reason, note)
                .then((sent) => {
                  setAbsence(sent);
                  setTick((n) => n + 1);
                  app.set({ toast: "g.noteSent" });
                }, failed)
                .finally(() => setSending(false));
            }}
          />
        </Sheet>
      ) : null}
    </>
  );
}

export function InviteRoute({ port, school, token }: { port: LearnerPort; school: School; token: string | null }) {
  const [tick, setTick] = useState(0);
  const read = useAsync(async (): Promise<GuardianInvite | null> => (token === null ? null : port.invitation(token)), [port, token, tick]);
  const [step, setStep] = useState<InviteStep>({ kind: "email" });
  const [sending, setSending] = useState(false);
  if (read.status === "error") return <CantReach school={school.name} onRetry={read.reload} />;
  if (read.status === "loading") return <Loading />;
  const invite = read.status === "ready" ? read.value : null;
  return (
    <Invite
      invite={invite}
      zone={school.zone}
      step={step}
      sending={sending}
      onEmail={(email) => {
        if (token === null) return;
        setSending(true);
        port
          .proveInviteEmail(token, email)
          .then(() => setStep({ kind: "code", email, triesLeft: null }), failed)
          .finally(() => setSending(false));
      }}
      onCode={(code) => {
        if (token === null || step.kind !== "code") return;
        setSending(true);
        port
          .checkInviteCode(token, code)
          .then((r) => {
            if ("ok" in r) setStep({ ...step, triesLeft: r.ok ? null : r.triesLeft });
            else setTick((n) => n + 1);
          }, failed)
          .finally(() => setSending(false));
      }}
    />
  );
}
