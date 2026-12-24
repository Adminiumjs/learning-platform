/**
 * Withdrawing from a purchase or a membership with no sign-in (§ 356a BGB): a name, the contract in one's own words, and
 * where the receipt goes. Nothing is looked up, so the page says the same to everybody, a customer or not; the office
 * finds the contract and gives back what is owed. Somebody signed in finds their name and address typed already.
 */
import { checkWithdrawal } from "@adminiumjs/legal-kit";
import { useRef, useState, type FormEvent } from "react";

import { Btn, Mono } from "../../../components/ui.tsx";
import { TooMany, type LearnerPort, type Me, type NoticeReceipt, type School } from "../../../data/port.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { MessageKey } from "../../../i18n/messages.ts";
import { PrivacyLine } from "../shared/Legal.tsx";
import { maskEmail } from "../signInFlow.ts";
import { NotSent, Receipt, says, TextField, useFirstWrong } from "./parts.tsx";

type WrongFields = Partial<Record<"name" | "contract" | "email", MessageKey>>;

/** What is wrong with each field, by the legal kit's own check (the one Adminium makes again). */
export function wrongWithdrawal(v: { name: string; contract: string; email: string }): WrongFields {
  const found = checkWithdrawal({ name: v.name, order_ref: v.contract, scope: "all", email: v.email });
  return {
    ...(found.name === undefined ? {} : { name: says(found.name, "leave.errName") }),
    ...(found.order_ref === undefined ? {} : { contract: says(found.order_ref, "leave.errContract") }),
    ...(found.email === undefined ? {} : { email: "signin.errEmail" as const }),
  };
}

export function Withdraw({ port, school, me, sent: already = null, onCancel }: { port: LearnerPort; school: School; me: Me | null; sent?: NoticeReceipt | null; onCancel?: () => void }) {
  const { t, locale } = useI18n();
  const [name, setName] = useState(me?.name ?? "");
  const [contract, setContract] = useState("");
  const [email, setEmail] = useState(me?.email ?? "");
  const [wrong, setWrong] = useState<WrongFields>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"away" | "often" | null>(null);
  const [sent, setSent] = useState<NoticeReceipt | null>(already);
  // The same press sent twice is one withdrawal; anything changed is a new one.
  const [key, setKey] = useState(() => globalThis.crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  useFirstWrong(form, wrong);
  if (sent !== null)
    return (
      <Receipt
        title={t("back.received")}
        at={sent.receivedAt}
        zone={school.zone}
        rows={[...(sent.number === null ? [] : [[t("back.number"), <Mono key="n">{sent.number}</Mono>] as [string, React.ReactNode]]), [t("leave.name"), sent.name], [t("back.contract"), sent.contract]]}
      >
        <p>{t("back.next", { school: school.name })}</p>
        <p className="tiny">{t("back.copy", { email: maskEmail(sent.email) })}</p>
      </Receipt>
    );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = wrongWithdrawal({ name, contract, email });
    setWrong(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setFailed(null);
    try {
      setSent(await port.withdrawNotice({ name: name.trim(), contract: contract.trim(), email: email.trim() }, locale, key));
    } catch (error) {
      setFailed(error instanceof TooMany ? "often" : "away");
    } finally {
      setBusy(false);
    }
  };
  const change = (set: (v: string) => void) => (e: { target: { value: string } }) => {
    set(e.target.value);
    setKey(globalThis.crypto.randomUUID());
  };
  const err = (field: keyof WrongFields) => (wrong[field] === undefined ? undefined : t(wrong[field]));
  return (
    <form ref={form} className="narrow leave" aria-label={t("leave.withdraw")} noValidate onSubmit={(e) => void submit(e)}>
      <h1 className="h1">{t("leave.withdraw")}</h1>
      <p className="sub">{t("back.law")}</p>
      <TextField id="wd-name" label={t("leave.name")} autoComplete="name" dir="auto" maxLength={80} error={err("name")} value={name} onChange={change(setName)} />
      <TextField id="wd-contract" label={t("back.which")} hint={t("back.whichHint")} dir="auto" maxLength={40} error={err("contract")} value={contract} onChange={change(setContract)} />
      <TextField id="wd-email" label={t("back.email")} type="email" autoComplete="email" dir="ltr" maxLength={254} error={err("email")} value={email} onChange={change(setEmail)} />
      {failed !== null ? <NotSent why={failed} school={school} /> : null}
      <Btn kind="primary" type="submit" className="wide" disabled={busy} aria-busy={busy}>
        {t("back.do")}
      </Btn>
      <PrivacyLine>{t("leave.privacy", { school: school.name })}</PrivacyLine>
      {onCancel !== undefined ? (
        <p className="tiny">
          {t("back.orCancel")}{" "}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              onCancel();
            }}
          >
            {t("leave.cancel")}
          </a>
        </p>
      ) : null}
    </form>
  );
}
