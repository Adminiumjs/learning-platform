/**
 * Cancelling a membership with no sign-in (§ 312k BGB): what the law asks for and nothing else, the type (and the reason
 * of an extraordinary one), the name, the address for the confirmation, which membership, the wished end, and one button.
 * No offer, no question why. Adminium answers the same to every address, cancels the one membership it matches, tells
 * whoever looks after the payments about any other, and sends the confirmation by e-mail at once.
 */
import { checkCancellation } from "@adminiumjs/legal-kit";
import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { Btn, Mono, Radio } from "../../../components/ui.tsx";
import { TooMany, type CancelReceipt, type LearnerPort, type Me, type School } from "../../../data/port.ts";
import { dateOf } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";
import { PrivacyLine } from "../shared/Legal.tsx";
import { NotSent, Receipt, says, TextField, useFirstWrong, Wrong } from "./parts.tsx";

type WrongFields = Partial<Record<"name" | "email" | "reason" | "endsOn", MessageKey>>;
interface Typed {
  kind: "ordinary" | "extraordinary";
  reason: string;
  name: string;
  email: string;
  onDay: boolean;
  day: string;
}

export function wrongCancellation(v: Typed): WrongFields {
  const found = checkCancellation({ kind: v.kind, name: v.name, email: v.email, reason: v.kind === "extraordinary" ? v.reason : null, endsOn: v.onDay ? v.day : null });
  return {
    ...(found.reason === undefined ? {} : { reason: says(found.reason, "leave.errReason") }),
    ...(found.name === undefined ? {} : { name: says(found.name, "leave.errName") }),
    ...(found.email === undefined ? {} : { email: "signin.errEmail" as const }),
    ...(v.onDay && (v.day === "" || found.endsOn !== undefined) ? { endsOn: "leave.errDay" as const } : {}),
  };
}

export function Cancel({ port, school, me, held = "", example = null, sent: already = null }: { port: LearnerPort; school: School; me: Me | null; /** The one membership of somebody signed in: typed for them. */ held?: string; example?: string | null; sent?: CancelReceipt | null }) {
  const { t, locale } = useI18n();
  const [kind, setKind] = useState<Typed["kind"]>("ordinary");
  const [reason, setReason] = useState("");
  const [name, setName] = useState(me?.name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  // Theirs is read after the page is drawn: it stands there until they type something else.
  const [typed, setTyped] = useState<string | null>(null);
  const contract = typed ?? held;
  const [onDay, setOnDay] = useState(false);
  const [day, setDay] = useState("");
  const [wrong, setWrong] = useState<WrongFields>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"away" | "often" | null>(null);
  const [sent, setSent] = useState<CancelReceipt | null>(already);
  const form = useRef<HTMLFormElement>(null);
  useFirstWrong(form, wrong);
  if (sent !== null) {
    const rows: [string, ReactNode][] = [
      [t("leave.kind"), t(sent.kind === "ordinary" ? "leave.ordinary" : "leave.extraordinary")],
      ...(sent.reason === null ? [] : [[t("leave.reason"), sent.reason] as [string, ReactNode]]),
      [t("leave.name"), sent.name],
      ...(sent.contract === "" ? [] : [[t("leave.contract"), sent.contract] as [string, ReactNode]]),
      [t("leave.end"), sent.endsOn === null ? t("leave.earliest") : <Mono key="d">{dateOf(locale, sent.endsOn)}</Mono>],
    ];
    return (
      <Receipt title={t("leave.after")} at={sent.receivedAt} zone={school.zone} rows={rows}>
        <p>{t("leave.sent", { email: sent.sentTo })}</p>
        {sent.kind === "extraordinary" ? <p className="tiny">{t("leave.weDecide")}</p> : null}
      </Receipt>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = wrongCancellation({ kind, reason, name, email, onDay, day });
    setWrong(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFailed(null);
    try {
      setSent(await port.cancelByForm({ kind, reason: kind === "extraordinary" ? reason.replace(/\s+/g, " ").trim() : null, name: name.trim(), email: email.trim(), contract: contract.trim(), endsOn: onDay ? day : null }, locale));
    } catch (error) {
      setFailed(error instanceof TooMany ? "often" : "away");
    } finally {
      setBusy(false);
    }
  };
  const err = (field: keyof WrongFields) => (wrong[field] === undefined ? undefined : t(wrong[field]));
  return (
    <form ref={form} className="narrow leave" aria-label={t("leave.cancel")} noValidate onSubmit={(e) => void submit(e)}>
      <h1 className="h1">{t("leave.cancel")}</h1>
      <fieldset className="leave-set">
        <legend className="lbl">{t("leave.kind")}</legend>
        <Radio name="cn-kind" checked={kind === "ordinary"} onChange={() => setKind("ordinary")} label={t("leave.ordinary")} />
        <Radio name="cn-kind" checked={kind === "extraordinary"} onChange={() => setKind("extraordinary")} label={t("leave.extraordinary")} />
        {kind === "extraordinary" ? (
          <div className="fld leave-in">
            <label className="lbl" htmlFor="cn-reason">
              {t("leave.reason")}
            </label>
            <textarea id="cn-reason" className="in" rows={3} dir="auto" maxLength={500} aria-invalid={wrong.reason !== undefined} aria-describedby={wrong.reason === undefined ? undefined : "cn-reason-e"} value={reason} onChange={(e) => setReason(e.target.value)} />
            {wrong.reason !== undefined ? <Wrong id="cn-reason-e">{t(wrong.reason)}</Wrong> : null}
          </div>
        ) : null}
      </fieldset>
      <TextField id="cn-name" label={t("leave.name")} autoComplete="name" dir="auto" maxLength={120} error={err("name")} value={name} onChange={(e) => setName(e.target.value)} />
      <TextField id="cn-email" label={t("leave.email")} type="email" autoComplete="email" dir="ltr" maxLength={254} error={err("email")} value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextField id="cn-contract" label={t("leave.contract")} hint={example === null ? undefined : t("leave.contractHint", { name: example })} dir="auto" maxLength={120} value={contract} onChange={(e) => setTyped(e.target.value)} />
      <fieldset className="leave-set">
        <legend className="lbl">{t("leave.end")}</legend>
        <Radio name="cn-end" checked={!onDay} onChange={() => setOnDay(false)} label={t("leave.earliest")} />
        <Radio name="cn-end" checked={onDay} onChange={() => setOnDay(true)} label={t("leave.onDay")} />
        {onDay ? (
          <div className="leave-in">
            <TextField id="cn-day" label={t("leave.day")} type="date" error={err("endsOn")} value={day} onChange={(e) => setDay(e.target.value)} />
          </div>
        ) : null}
      </fieldset>
      {failed !== null ? <NotSent why={failed} school={school} /> : null}
      <Btn kind="primary" type="submit" className="wide" disabled={busy} aria-busy={busy}>
        {t("leave.do")}
      </Btn>
      <PrivacyLine>{t("leave.privacy", { school: school.name })}</PrivacyLine>
    </form>
  );
}
