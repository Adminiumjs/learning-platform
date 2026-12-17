/**
 * Slice 6's views, each with its own reads: S14 Grades and certificates
 * (`grades`), S14r a report card's printed page (`report/<id>`) and S22 the
 * certificate check (`check`, and `check/<code>` from a certificate's QR).
 */
import { surfaceBase } from "@adminiumjs/app-kit/url";
import { useEffect, useRef, useState } from "react";

import { CantReach, Loading, NotFound } from "../components/States.tsx";
import type { LearnerPort, Me, MyCertificate, School } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import Check, { type CheckState } from "../screens/customer/results/Check.tsx";
import Grades, { initialsOf } from "../screens/customer/results/Grades.tsx";
import ReportCard from "../screens/customer/results/ReportCard.tsx";
import { app, go } from "../state/app.ts";
import { useAsync } from "../state/useAsync.ts";

const ready = <T,>(a: { status: string; value?: T }): T | null => (a.status === "ready" ? (a.value ?? null) : null);

/** The check page's address for a code: the one a certificate's QR and its "Copy check link" give. */
export function checkLink(code: string | null): string {
  const base = typeof location === "undefined" ? "/" : surfaceBase(location.pathname, import.meta.env.BASE_URL);
  const origin = typeof location === "undefined" ? "" : location.origin;
  return `${origin}${base.endsWith("/") ? base : `${base}/`}check${code === null ? "" : `/${encodeURIComponent(code)}`}`;
}

/** Print one part of the page (`data-printing`), then put it back. */
function usePrint(): [string | null, (key: string) => void] {
  const [printing, setPrinting] = useState<string | null>(null);
  useEffect(() => {
    if (printing === null) return;
    const done = () => setPrinting(null);
    window.addEventListener("afterprint", done, { once: true });
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [printing]);
  return [printing, setPrinting];
}

export function GradesRoute({ port, school, me }: { port: LearnerPort; school: School; me: Me }) {
  const grades = useAsync(() => port.grades(), [port]);
  const certificates = useAsync(() => port.certificates(), [port]);
  const cards = useAsync(() => port.reportCards(), [port]);
  const [printing, print] = usePrint();
  if (grades.status === "error") return <CantReach school={school.name} onRetry={grades.reload} />;
  const g = ready(grades);
  if (g === null) return <Loading />;
  const name = me.certificateName === "full" ? (me.name ?? "") : initialsOf(me.name ?? "");
  const linkedIn = (c: MyCertificate) => {
    const [year, month] = c.issuedOn.split("-");
    const q = new URLSearchParams({ startTask: "CERTIFICATION_NAME", name: c.title, organizationName: school.name, issueYear: year ?? "", issueMonth: String(Number(month ?? "1")), ...(c.code === null ? {} : { certUrl: checkLink(c.code), certId: c.code }) });
    window.open(`https://www.linkedin.com/profile/add?${q.toString()}`, "_blank", "noopener,noreferrer");
  };
  return (
    <Grades
      school={school}
      grades={g}
      certificates={ready(certificates) ?? []}
      reportCards={ready(cards) ?? []}
      name={name}
      checkAt={checkLink(null).replace(/^https?:\/\//, "")}
      printing={printing}
      onPrint={print}
      onLinkedIn={linkedIn}
      onCopy={(code) =>
        void navigator.clipboard?.writeText(checkLink(code)).then(
          () => app.set({ toast: "cert.copied" }),
          () => app.set({ toast: "cert.notCopied" }),
        )
      }
      onReport={(id) => go("report", id)}
    />
  );
}

export function ReportRoute({ port, school, me, reportId }: { port: LearnerPort; school: School; me: Me; reportId: string }) {
  const cards = useAsync(() => port.reportCards(), [port]);
  if (cards.status === "error") return <CantReach school={school.name} onRetry={cards.reload} />;
  const all = ready(cards);
  if (all === null) return <Loading />;
  const card = all.find((c) => c.id === reportId);
  if (card === undefined) return <NotFound onCourses={() => go("grades")} />;
  return <ReportCard school={school} card={card} student={me.name ?? ""} onPrint={() => window.print()} onBack={() => go("grades")} />;
}

type Detector = { detect: (image: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
const detector = (): Detector | null => {
  const D = (globalThis as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  return D === undefined ? null : new D({ formats: ["qr_code"] });
};
/** The code in what a QR holds: the check link's last part, or the code itself. */
export const codeOfQr = (raw: string): string => {
  const text = raw.trim();
  const m = /\/check\/([A-Za-z0-9_-]+)\/?$/.exec(text);
  return m !== null ? decodeURIComponent(m[1]!) : text;
};

export function CheckRoute({ port, school, code: start }: { port: LearnerPort; school: School; code: string | null }) {
  const { t } = useI18n();
  const [code, setCode] = useState(start ?? "");
  const [state, setState] = useState<CheckState>({ kind: "idle" });
  const picker = useRef<HTMLInputElement>(null);
  const check = (value: string) => {
    setState({ kind: "checking" });
    port.checkCertificate(value).then(
      (found) => setState(found === null ? { kind: "unknown" } : { kind: "found", check: found }),
      () => {
        setState({ kind: "idle" });
        app.set({ toast: "check.notReached" });
      },
    );
  };
  useEffect(() => {
    if (start !== null && start !== "") check(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);
  const canScan = typeof window !== "undefined" && detector() !== null;
  return (
    <>
      <Check school={school} code={code} state={state} onCode={setCode} onCheck={check} {...(canScan ? { onScan: () => picker.current?.click() } : {})} />
      {canScan ? (
        <input
          ref={picker}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          aria-label={t("check.scan")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file === undefined) return;
            void createImageBitmap(file)
              .then((image) => detector()!.detect(image))
              .then((found) => {
                const raw = found[0]?.rawValue;
                if (raw === undefined) return app.set({ toast: "check.noQr" });
                const value = codeOfQr(raw);
                setCode(value);
                check(value);
              })
              .catch(() => app.set({ toast: "check.noQr" }));
          }}
        />
      ) : null}
    </>
  );
}
