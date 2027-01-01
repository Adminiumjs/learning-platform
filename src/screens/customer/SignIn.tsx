/**
 * S6 Sign in (comps P1 S6): e-mail, then the code and link Adminium sends,
 * "Keep me signed in on this device" unticked, the age question, the refusal.
 * The link in the e-mail lands at `<surface>/c#<token>` and is opened here once.
 *
 * Departures (workplan/92-t14/0-base.md): DT14-1, the "New here?" line: where the
 * school lets anybody make an account it leads to the form (name, e-mail, language, age), else to the school; DT14-2, the age question comes after the
 * sign-in, for a person the school added without it, and its refusal signs
 * them out (S5 asks it before anything is kept, as the board's refusal says).
 * "Keep me signed in" is Adminium's (LA13): drawn on the sample, and offered on a
 * connected build until then.
 */
import { useEffect, useState, type FormEvent } from "react";

import { SignInError, type AgeAnswer, type LearnerPort, type School } from "../../data/port.ts";
import { takeWish, type Wish } from "../../data/wish.ts";
import { useI18n } from "../../i18n/index.tsx";
import { LANGUAGES, NATIVE } from "../../i18n/locale.ts";
import { Btn, Check, Field, Icon, Mono, Note, Radio } from "../../components/ui.tsx";
import { CODE_MINUTES, PROBLEM_WORD, afterSignIn, ageChoices, lacksForAccount, looksLikeCode, looksLikeEmail, maskEmail, type AgeChoice, type Step } from "./signInFlow.ts";
import { PrivacyLine } from "./shared/Legal.tsx";

export interface SignInProps {
  port: LearnerPort;
  school: School;
  /** A link token the page opened with, taken once. */
  link: string | null;
  onLinkTaken: () => void;
  /** Signed in (and past the age question): read who it is and go on, with what they were doing before they went to their e-mail. */
  onSignedIn: (wish: Wish | null) => void;
  onBack: () => void;
  /** A session was opened: from here on the page is not whoever's it was before. */
  onOpened?: () => void;
  /** A code and a link are on their way to this address: what they were doing is kept for the tab the link opens. */
  onMailed?: (email: string, age: AgeAnswer | null) => void;
  /** The code of an invitation to a company's seat: it makes an account whether the school's own door is open or not. */
  seat?: string;
  /** The gallery's boards: start at a step with these values. */
  start?: { step: Step; email?: string; code?: string };
}

export default function SignIn({ port, school, link, onLinkTaken, onSignedIn, onBack, onOpened, onMailed, seat, start }: SignInProps) {
  const { t, locale } = useI18n();
  const [step, setStep] = useState<Step>(start?.step ?? (link !== null ? "opening" : "email"));
  const [email, setEmail] = useState(start?.email ?? "");
  const [code, setCode] = useState(start?.code ?? "");
  const [keep, setKeep] = useState(false);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState<string>(locale);
  const [age, setAge] = useState<AgeChoice | null>(null);
  const [wish, setWish] = useState<Wish | null>(null);
  // Too young: refused before anything was sent, or after a sign-in, which is then ended.
  const [never, setNever] = useState(false);
  const [gone, setGone] = useState<"erased" | "told">("told");
  const canMake = seat !== undefined || school.signUp;
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // "Keep me signed in" (LA13): offered on every build; Adminium keeps the school's own limits.
  const keepOffered = true;

  const problem = (e: unknown) => {
    const p = e instanceof SignInError ? e.problem : "other";
    if (p === "elsewhere" && e instanceof SignInError && e.home !== null) {
      window.location.assign(e.home);
      return;
    }
    setErr(t(PROBLEM_WORD[p], { email: school.email ?? "", school: school.name }));
  };

  const signedIn = async () => {
    onOpened?.();
    const me = await port.me();
    const kept = takeWish(me?.email ?? null);
    if (afterSignIn(me) === "age") {
      // What they answered as they made the account, in this browser. Opened anywhere else, they are asked there.
      if (kept?.age == null) {
        setWish(kept);
        setAge(null);
        setStep("age");
        return;
      }
      await port.confirmAge(kept.age);
    }
    onSignedIn(kept);
  };

  useEffect(() => {
    if (link === null) return;
    onLinkTaken();
    port
      .openLink(link)
      .then(async (ok) => {
        if (ok) await signedIn();
        else {
          setStep("email");
          setErr(t("signin.expired"));
        }
      })
      .catch((e: unknown) => {
        setStep("email");
        problem(e);
      });
    // Once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      await port.requestLink(email, step === "make" ? language : locale);
      if (step !== "code") onMailed?.(email, step === "make" && age !== "no" ? age : null);
      setStep("code");
      setCode("");
    } catch (e) {
      problem(e);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (step === "email") {
      if (!looksLikeEmail(email)) {
        setErr(t("signin.errEmail"));
        return;
      }
      await send();
      return;
    }
    if (step === "make") {
      const lacks = lacksForAccount({ name, email, age });
      if (lacks !== null) {
        setErr(t(lacks));
        return;
      }
      if (age === "no") {
        // Nothing has been sent, and nothing typed stays on the page.
        setName("");
        setEmail("");
        setNever(true);
        setStep("refused");
        return;
      }
      setBusy(true);
      try {
        await port.makeAccount({ name, email, language, ...(seat === undefined ? {} : { seat }) });
      } catch (e1) {
        problem(e1);
        setBusy(false);
        return;
      }
      await send();
      return;
    }
    if (step === "code") {
      if (!looksLikeCode(code)) {
        setErr(t("signin.errCode"));
        return;
      }
      setBusy(true);
      try {
        // Answered before the code is checked: the server keeps this device signed in only if asked then.
        await port.keepSignedIn(keep && keepOffered);
        const result = await port.verifyCode(email, code);
        if (!result.ok) {
          setErr(result.triesLeft > 0 ? t("signin.wrong", { n: result.triesLeft }) : t("signin.locked"));
          return;
        }
        await signedIn();
      } catch (e2) {
        problem(e2);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === "age") {
      if (age === null) {
        setErr(t("signin.errAge"));
        return;
      }
      setBusy(true);
      try {
        if (age !== "no") {
          await port.confirmAge(age);
          onSignedIn(wish);
        } else {
          // Their own account goes with its name and address; one the school made stays, and the school is told.
          setGone(await port.tooYoung());
          setStep("refused");
        }
      } catch (e3) {
        problem(e3);
      } finally {
        setBusy(false);
      }
    }
  };

  const minAge = school.minimumAge;
  const errId = "si-err";
  const described = err === null ? { "aria-describedby": "si-e-h" } : { "aria-describedby": errId, "aria-invalid": true as const };

  if (step === "opening") {
    return (
      <div className="narrow" aria-busy="true" style={{ alignItems: "center", textAlign: "center" }}>
        <Icon name="loader-circle" size={24} className="spin" />
        <p className="sub">{t("signin.opening")}</p>
      </div>
    );
  }
  if (step === "refused") {
    return (
      <div className="narrow">
        <h1 className="h1">{t(never ? "signin.refusedNewTitle" : "signin.refusedTitle")}</h1>
        <p className="sub">{t(never ? "signin.refusedNew" : gone === "erased" ? "signin.refusedErased" : "signin.refusedTold", { school: school.name, age: minAge })}</p>
        {school.email !== null ? <p className="tiny">{t("signin.refusedAsk", { email: school.email })}</p> : null}
        <Btn onClick={onBack}>{t("signin.back")}</Btn>
      </div>
    );
  }
  const ages = (
    <fieldset className="col" style={{ border: "none", padding: 0, margin: 0 }} {...(err === null ? {} : { "aria-describedby": errId })}>
      <legend className="lbl" style={{ marginBottom: 8 }}>
        {t("signin.ageQuestion")}
      </legend>
      {ageChoices(school).map((one) => (
        <Radio
          key={one}
          name="age"
          checked={age === one}
          onChange={() => setAge(one)}
          label={one === "no" ? t("signin.ageUnder", { age: minAge }) : one === "minor" ? t("signin.ageMinor", { age: minAge, last: school.ageOfMajority - 1 }) : t("signin.ageAdult", { age: Math.max(minAge, school.ageOfMajority) })}
          {...(one === "minor" ? { sub: t("signin.ageMinorSub") } : {})}
        />
      ))}
    </fieldset>
  );
  const other = (to: "email" | "make") => {
    setStep(to);
    setErr(null);
  };
  return (
    <form className="narrow" noValidate onSubmit={(e) => void submit(e)}>
      {step === "email" ? (
        <>
          <h1 className="h1">{t("signin.title")}</h1>
          <p className="sub">{t("signin.intro")}</p>
          <Field id="si-e" label={t("signin.email")} hint={<PrivacyLine>{t("legal.signUpLine")}</PrivacyLine>}>
            <input id="si-e" type="email" className="in" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} {...described} />
          </Field>
        </>
      ) : step === "make" ? (
        <>
          <h1 className="h1">{t("signin.makeTitle")}</h1>
          <p className="sub">{t(seat === undefined ? "signin.makeIntro" : "signin.makeSeat", { school: school.name })}</p>
          <Field id="si-n" label={t("signin.name")}>
            <input id="si-n" className="in" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field id="si-e" label={t("signin.email")}>
            <input id="si-e" type="email" className="in" dir="ltr" autoComplete="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} {...(err === null ? {} : described)} />
          </Field>
          <Field id="si-l" label={t("signin.language")}>
            <select id="si-l" className="in" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l} lang={l}>
                  {NATIVE[l]}
                </option>
              ))}
            </select>
          </Field>
          {ages}
          <p className="tiny">
            <PrivacyLine>{t("legal.accountLine")}</PrivacyLine>
          </p>
        </>
      ) : step === "code" ? (
        <>
          <h1 className="h1">{t("signin.checkTitle")}</h1>
          <p className="sub">
            {withMinutes(t("signin.sent", { email: maskEmail(email), minutes: "\u0002" }), String(CODE_MINUTES))}
          </p>
          <Field id="si-c" label={t("signin.code")}>
            <input
              id="si-c"
              className="in code-in"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={7}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
              {...(err === null ? {} : described)}
            />
          </Field>
          {keepOffered ? <Check id="si-k" checked={keep} onChange={setKeep} label={t("signin.keep")} sub={t("signin.keepSub", { days: 30, idle: 7 })} /> : null}
        </>
      ) : (
        <>
          <h1 className="h1">{t("signin.ageTitle")}</h1>
          <p className="sub">{t("signin.ageSub", { school: school.name, age: minAge })}</p>
          {ages}
        </>
      )}
      {err !== null ? (
        <Note tone="t-danger" icon="circle-alert" alert id={errId}>
          {err}
        </Note>
      ) : null}
      <Btn kind="primary" type="submit" disabled={busy}>
        {step === "email" ? t("signin.send") : step === "make" ? t("signin.make") : step === "code" ? t("signin.submit") : t("signin.continue")}
      </Btn>
      {step === "email" && !canMake ? <p className="tiny">{t("signin.newHere")}</p> : null}
      {step === "email" && canMake ? (
        <div className="row wrap" style={{ gap: 4 }}>
          <span className="sub">{t("signin.noAccount")}</span>
          <Btn kind="quiet" small onClick={() => other("make")}>
            {t("signin.makeTitle")}
          </Btn>
        </div>
      ) : null}
      {step === "make" ? (
        <div className="row wrap" style={{ gap: 4 }}>
          <span className="sub">{t("signin.haveAccount")}</span>
          <Btn kind="quiet" small onClick={() => other("email")}>
            {t("signin.title")}
          </Btn>
        </div>
      ) : null}
      {step === "code" ? (
        <div className="row wrap" style={{ gap: 4 }}>
          <Btn kind="quiet" small disabled={busy} onClick={() => void send()}>
            {t("signin.resend")}
          </Btn>
          <Btn
            kind="quiet"
            small
            onClick={() => {
              setStep("email");
              setErr(null);
            }}
          >
            {t("signin.otherEmail")}
          </Btn>
        </div>
      ) : null}
    </form>
  );
}

/** The sentence with its count of minutes drawn mono, as the board has it. */
function withMinutes(sentence: string, minutes: string) {
  return sentence.split("\u0002").flatMap((part, i) => (i === 0 ? [part] : [<Mono key={i}>{minutes}</Mono>, part]));
}
