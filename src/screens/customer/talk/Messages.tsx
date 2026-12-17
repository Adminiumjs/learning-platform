/**
 * S19 Messages (P1 S19): the learner's conversations with the school, never
 * with another student (D17); a minor's guardian gets a copy of what staff
 * write, and the thread says so. On a phone the list and the thread take
 * turns.
 *
 * Served today: the learner's own `conversations` and their messages.
 */
import { useState } from "react";

import { Avatar, Btn, Field, Mono, Note } from "../../../components/ui.tsx";
import type { Conversation, School } from "../../../data/port.ts";
import { dayOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export interface MessagesProps {
  school: School;
  conversations: Conversation[];
  /** The thread on show; null shows the list (a phone) or the first thread. */
  selected: string | null;
  now: string;
  /** The guardian a copy goes to, when the learner is a minor and the source can name them. */
  guardian: string | null;
  sending: string | null;
  /** The new-message form is open. */
  writing: boolean;
  onSelect: (id: string | null) => void;
  onWrite: (open: boolean) => void;
  onSend: (conversationId: string, body: string) => void;
  onStart: (subject: string, body: string) => void;
}

/** Who the school speaks as in a thread: the staff member, or "The office". */
const withOf = (c: Conversation, office: string) => c.with ?? office;

export default function Messages(p: MessagesProps) {
  const { t, locale } = useI18n();
  const [reply, setReply] = useState<Record<string, string>>({});
  const [subject, setSubject] = useState("");
  const [first, setFirst] = useState("");
  const today = zonedDay(p.now, p.school.zone);
  const when = (at: string) => (zonedDay(at, p.school.zone) === today ? timeOf(locale, at, p.school.zone) : dayOf(locale, zonedDay(at, p.school.zone)).split(" ")[0]!);
  const current = p.conversations.find((c) => c.id === p.selected) ?? null;
  const shownThread = current ?? p.conversations[0] ?? null;

  const list = (
    <ul className="col threads" aria-label={t("messages.threads")}>
      {p.conversations.map((c) => {
        const last = c.messages.at(-1);
        const unread = c.messages.some((m) => !m.mine && !m.read);
        const name = withOf(c, t("messages.office"));
        return (
          <li key={c.id}>
            <a
              href={`#m-${c.id}`}
              className="row card pad-s thread-link"
              aria-current={shownThread?.id === c.id ? "true" : undefined}
              data-picked={p.selected === c.id || (p.selected === null && shownThread?.id === c.id)}
              onClick={(e) => {
                e.preventDefault();
                p.onSelect(c.id);
              }}
            >
              <Avatar name={name} size={30} />
              <span className="grow thread-text">
                <b>{name}</b>
                {unread ? <span className="vh">{t("messages.unread")}</span> : null}
                <br />
                <span className="tiny">{last?.body ?? c.subject}</span>
              </span>
              {last !== undefined ? (
                <span className="tiny">
                  <Mono>{when(last.at)}</Mono>
                </span>
              ) : null}
            </a>
          </li>
        );
      })}
    </ul>
  );

  const thread = (c: Conversation) => {
    const name = withOf(c, t("messages.office"));
    const firstName = c.with === null ? name : (c.with.split(" ")[0] ?? c.with);
    const text = reply[c.id] ?? "";
    return (
      <section className="card pad col thread" style={{ gap: 12 }} aria-labelledby="thread-title">
        <div className="row">
          <Btn small kind="quiet" icon="arrow-left" className="phone-only" onClick={() => p.onSelect(null)}>
            {t("messages.back")}
          </Btn>
          <h2 className="h3 grow" id="thread-title">
            {name}
          </h2>
        </div>
        {c.with === null && c.subject !== "" ? <p className="tiny">{c.subject}</p> : null}
        {c.copiesGuardian ? (
          <Note tone="t-info" icon="users">
            {p.guardian !== null ? t("messages.copyNamed", { name: p.guardian }) : t("messages.copy")}
          </Note>
        ) : null}
        <ol className="col bubbles" aria-label={t("messages.thread")}>
          {c.messages.map((m) => (
            <li key={m.id} className="card pad-s bubble" data-mine={m.mine}>
              <span className="vh">{m.mine ? t("messages.you") : (m.by ?? name)}: </span>
              <p dir="auto">{m.body}</p>
              <span className="tiny">
                <Mono>{`${dayOf(locale, zonedDay(m.at, p.school.zone))}, ${timeOf(locale, m.at, p.school.zone)}`}</Mono>
              </span>
            </li>
          ))}
        </ol>
        {c.open ? (
          <form
            className="col"
            style={{ gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim() === "") return;
              p.onSend(c.id, text.trim());
              setReply({ ...reply, [c.id]: "" });
            }}
          >
            <Field id={`reply-${c.id}`} label={t("messages.replyTo", { name: firstName })}>
              <textarea id={`reply-${c.id}`} className="in" value={text} onChange={(e) => setReply({ ...reply, [c.id]: e.target.value })} />
            </Field>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Btn kind="primary" type="submit" icon="send" disabled={p.sending === `msg-${c.id}` || text.trim() === ""}>
                {t("messages.send")}
              </Btn>
            </div>
          </form>
        ) : (
          <p className="tiny">{t("messages.closed")}</p>
        )}
      </section>
    );
  };

  const write = (
    <form
      className="card pad col"
      style={{ gap: 10 }}
      aria-labelledby="write-title"
      onSubmit={(e) => {
        e.preventDefault();
        if (subject.trim() === "" || first.trim() === "") return;
        p.onStart(subject.trim(), first.trim());
        setSubject("");
        setFirst("");
      }}
    >
      <h2 className="h3" id="write-title">
        {t("messages.new")}
      </h2>
      <Field id="msg-subject" label={t("messages.subject")}>
        <input id="msg-subject" className="in" maxLength={140} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <Field id="msg-body" label={t("messages.body")}>
        <textarea id="msg-body" className="in" value={first} onChange={(e) => setFirst(e.target.value)} />
      </Field>
      <div className="row" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" onClick={() => p.onWrite(false)}>
          {t("talk.cancel")}
        </Btn>
        <Btn kind="primary" type="submit" icon="send" disabled={p.sending === "start" || subject.trim() === "" || first.trim() === ""}>
          {t("messages.send")}
        </Btn>
      </div>
    </form>
  );

  return (
    <div className="col page" style={{ gap: 14 }}>
      <div className="pageh">
        <h1 className="h1 grow">{t("messages.title")}</h1>
        <Btn kind="primary" icon="plus" aria-expanded={p.writing} onClick={() => p.onWrite(true)}>
          {t("messages.write")}
        </Btn>
      </div>
      <p className="tiny">{t("messages.who", { school: p.school.name })}</p>
      {p.writing ? write : null}
      {p.conversations.length === 0 ? (
        p.writing ? null : <p className="tiny">{t("messages.none")}</p>
      ) : (
        <div className="msg-grid" data-open={p.selected !== null}>
          {list}
          {shownThread !== null ? thread(shownThread) : null}
        </div>
      )}
    </div>
  );
}
