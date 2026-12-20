/**
 * S10 Study rooms (P1 S10): a class space the teacher reads, with no private
 * threads (D17); the room's own meeting, its posts, Report on each, and
 * Post to the room.
 *
 * Rooms are rows of a class the learner sits in, read through it (LA1).
 */
import { useState } from "react";

import { Avatar, Btn, Chip, Field, Icon, IconBtn, Mono, Note } from "../../../components/ui.tsx";
import type { Room, School } from "../../../data/port.ts";
import { dateOf, timeOf, zonedDay } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";

export interface RoomsProps {
  school: School;
  rooms: Room[];
  sending: string | null;
  onPost: (roomId: string, body: string) => void;
  onReport: (roomId: string, postId: string) => void;
  onQuestions?: () => void;
}

/** "12 Oct 09:12": the year is left out, as in a chat. */
const shortStamp = (locale: string, at: string, zone: string) => `${dateOf(locale, zonedDay(at, zone)).replace(/ \d{4}$/, "")} ${timeOf(locale, at, zone)}`;

export default function Rooms({ school, rooms, sending, onPost, onReport, onQuestions }: RoomsProps) {
  const { t, locale } = useI18n();
  const [text, setText] = useState<Record<string, string>>({});
  return (
    <div className="col page" style={{ gap: 16 }}>
      <div className="pageh">
        <h1 className="h1 grow">{t("rooms.title")}</h1>
        {onQuestions !== undefined ? (
          <Btn icon="message-circle" onClick={onQuestions}>
            {t("talk.title")}
          </Btn>
        ) : null}
      </div>
      <Note tone="t-info" icon="eye">
        <b>{t("rooms.teachersRead")}</b> {t("rooms.noPrivate")}
      </Note>
      {rooms.length === 0 ? <p className="tiny">{t("rooms.none")}</p> : null}
      {rooms.map((r) => (
        <section key={r.id} className="card pad col" style={{ gap: 12 }} aria-labelledby={`room-${r.id}`}>
          <div className="row">
            <h2 className="h2 grow" id={`room-${r.id}`}>
              {r.name}
            </h2>
            <Chip icon="users">{r.members === 1 ? t("rooms.member1") : t("rooms.members", { n: r.members })}</Chip>
          </div>
          {r.meetingLink !== null ? (
            <div className="row wrap">
              <a className="btn btn-p" href={r.meetingLink} target="_blank" rel="noopener noreferrer">
                <Icon name="video" size={16} />
                <span>{t("rooms.join")}</span>
              </a>
              <span className="tiny">
                <Mono>{r.meetingLink.replace(/^https?:\/\//, "")}</Mono>
              </span>
            </div>
          ) : null}
          {r.posts.length === 0 ? (
            <p className="tiny">{t("rooms.noPosts")}</p>
          ) : (
            <ul className="col" style={{ gap: 10 }}>
              {r.posts.map((p) => (
                <li key={p.id} className="row room-post">
                  <Avatar name={p.by} size={30} />
                  <div className="grow">
                    <b>{p.by}</b>{" "}
                    <span className="tiny">
                      <Mono>{shortStamp(locale, p.at, school.zone)}</Mono>
                    </span>
                    <p dir="auto">{p.body}</p>
                  </div>
                  {p.mine ? null : <IconBtn icon="flag" kind="quiet" label={t("rooms.reportPost", { name: p.by })} onClick={() => onReport(r.id, p.id)} />}
                </li>
              ))}
            </ul>
          )}
          <form
            className="col"
            style={{ gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              const body = (text[r.id] ?? "").trim();
              if (body === "") return;
              onPost(r.id, body);
              setText({ ...text, [r.id]: "" });
            }}
          >
            <Field id={`room-post-${r.id}`} label={t("rooms.post")}>
              <textarea id={`room-post-${r.id}`} className="in" placeholder={t("rooms.placeholder")} value={text[r.id] ?? ""} onChange={(e) => setText({ ...text, [r.id]: e.target.value })} />
            </Field>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <Btn kind="primary" type="submit" icon="send" disabled={sending === `room-${r.id}` || (text[r.id] ?? "").trim() === ""}>
                {t("rooms.send")}
              </Btn>
            </div>
          </form>
        </section>
      ))}
    </div>
  );
}
