/**
 * Slice 5's views, each with its own reads: the school's Work list (`work`),
 * S11 Assignment (`assignment/<id>`), S12 Peer review (`peer/<assignment>`)
 * and S13 Quiz (`quiz/<assignment>`).
 */
import { useState } from "react";

import { CantReach, Loading, NotFound, NothingYet } from "../components/States.tsx";
import type { AttemptStart, WorkItem, LearnerPort, School } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { DueRows } from "../screens/customer/learn/Today.tsx";
import Assignment from "../screens/customer/work/Assignment.tsx";
import PeerReview from "../screens/customer/work/PeerReview.tsx";
import { QuizRules, QuizTake, type QuizRefusal } from "../screens/customer/work/Quiz.tsx";
import { app, go } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";

const ready = <T,>(a: { status: string; value?: T }): T | null => (a.status === "ready" ? (a.value ?? null) : null);

/** Where a piece of work opens: S11, S12 or S13. */
export function openWork(item: WorkItem): void {
  go(item.kind === "quiz" ? "quiz" : item.kind === "peer" ? "peer" : "assignment", item.id);
}

export function WorkListRoute({ port, school }: { port: LearnerPort; school: School }) {
  const { t } = useI18n();
  const list = useAsync(() => port.workList(), [port]);
  if (list.status === "error") return <CantReach school={school.name} onRetry={list.reload} />;
  const items = ready(list);
  if (items === null) return <Loading />;
  return (
    <div className="col" style={{ gap: 16 }}>
      <h1 className="h1">{t("nav.work")}</h1>
      {items.length === 0 ? (
        <NothingYet icon="notebook-pen" title={t("work.noneTitle")} text={t("work.none")} />
      ) : (
        <section className="card pad col" aria-label={t("nav.work")}>
          <DueRows school={school} items={items} onDue={openWork} />
        </section>
      )}
    </div>
  );
}

export function AssignmentRoute({ port, school, now, assignmentId, source }: { port: LearnerPort; school: School; now: string; assignmentId: string; source: "sample" | "public" }) {
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState<string | null>(null);
  const work = useAsync(() => port.work(assignmentId), [port, assignmentId, tick]);
  const w = ready(work);
  if (work.status === "error" || work.status === "waiting") return <NotFound onCourses={() => go("day")} />;
  if (w === null) return <Loading />;
  const write = (key: string, run: Promise<unknown>, toast: string) => {
    setSending(key);
    run
      .then(
        () => {
          setTick((n) => n + 1);
          app.set({ toast });
        },
        () => app.set({ toast: "work.notSent" }),
      )
      .finally(() => setSending(null));
  };
  return (
    <Assignment
      key={`${w.id}-${w.submission?.state ?? "none"}`}
      school={school}
      work={w}
      now={now}
      sending={sending}
      filesOn={source === "sample"}
      onAskMore={(until) => write("more", port.askExtension(assignmentId, until), "work.asked")}
      onSave={(body) => write("save", port.saveDraft(assignmentId, body), "work.saved")}
      onHandIn={(body, files) => write("hand", port.handIn(assignmentId, body, files), "work.sent")}
    />
  );
}

export function PeerRoute({ port, school, assignmentId }: { port: LearnerPort; school: School; assignmentId: string }) {
  const [tick, setTick] = useState(0);
  const [sending, setSending] = useState(false);
  const peer = useAsync(() => port.peerReview(assignmentId), [port, assignmentId, tick]);
  const p = ready(peer);
  if (peer.status === "error" || peer.status === "waiting") return <NotFound onCourses={() => go("day")} />;
  if (p === null) return <Loading />;
  return (
    <PeerReview
      key={p.items.filter((i) => i.sent).length}
      school={school}
      peer={p}
      sending={sending}
      onDone={() => go("day")}
      onSend={(id, answers, improve) => {
        setSending(true);
        port
          .sendFeedback(id, answers, improve)
          .then(
            () => {
              setTick((n) => n + 1);
              app.set({ toast: "peer.sent" });
            },
            () => app.set({ toast: "work.notSent" }),
          )
          .finally(() => setSending(false));
      }}
    />
  );
}

export function QuizRoute({ port, school, now, assignmentId, onSignIn }: { port: LearnerPort; school: School; now: string; assignmentId: string; onSignIn: () => void }) {
  const [tick, setTick] = useState(0);
  const [taking, setTaking] = useState<AttemptStart | null>(null);
  const [refused, setRefused] = useState<{
    reason: QuizRefusal;
    opensAt?: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const quiz = useAsync(() => port.quiz(assignmentId), [port, assignmentId, tick]);
  const q = ready(quiz);
  if (quiz.status === "error" || quiz.status === "waiting") return <NotFound onCourses={() => go("day")} />;
  if (q === null) return <Loading />;
  if (taking !== null)
    return (
      <QuizTake
        school={school}
        quiz={q}
        start={taking}
        saving={busy}
        onAnswer={(n, value) => void port.saveAnswer(taking.attempt.id, n, value).catch(() => app.set({ toast: "quiz.notSaved" }))}
        onHandIn={() => {
          setBusy(true);
          port
            .handInAttempt(taking.attempt.id)
            .then(
              () => {
                setTaking(null);
                setTick((n) => n + 1);
                app.set({ toast: "quiz.handedIn" });
              },
              () => app.set({ toast: "work.notSent" }),
            )
            .finally(() => setBusy(false));
        }}
      />
    );
  return (
    <QuizRules
      school={school}
      quiz={q}
      now={now}
      refused={refused}
      starting={busy}
      onSignIn={onSignIn}
      onStart={() => {
        setBusy(true);
        port
          .startAttempt(assignmentId)
          .then(
            (r) =>
              "refused" in r
                ? setRefused({
                    reason: r.refused,
                    ...(r.opensAt === undefined ? {} : { opensAt: r.opensAt }),
                  })
                : setTaking(r),
            () => app.set({ toast: "work.notSent" }),
          )
          .finally(() => setBusy(false));
      }}
    />
  );
}
