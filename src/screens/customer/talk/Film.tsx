/**
 * S8's film, on a live install: Adminium's lesson player (`@adminiumjs/public-client/player`, Video.js 10), for a film
 * kept as a file and one on the school's video service alike. The player asks for the signed link, renews it before it
 * ends, and says in the page's language when a film is being prepared, can't be played, or the school's video hours
 * are used up.
 *
 * The place is the school's own (`progress`, D46), kept on any device: the player reads and keeps it through
 * `filmClient`, which stands between it and the port, and plays each captions row of the lesson as a track.
 */
import { useEffect, useRef, type RefObject } from "react";
import { mountPlayer, type MountedPlayer, type PlayerCaptions, type PlayerClient } from "@adminiumjs/public-client/player";

import type { LessonFilm } from "../../../data/port.ts";
import { useI18n } from "../../../i18n/index.tsx";

export interface FilmHandle {
  /** Go to a second of the film (a note's moment). */
  seek(seconds: number): void;
}

export interface FilmProps {
  film: LessonFilm;
  title: string;
  /** Where the learner stopped. */
  startAt: number;
  handle: RefObject<FilmHandle | null>;
  /** The second the film is at, as it plays. */
  onTime: (seconds: number) => void;
  /** A place to keep: every fifteen seconds, and on pause, end and leaving. */
  onKeep: (seconds: number) => void;
  /** The player itself could not be loaded. */
  onFailed: () => void;
}

const FILM = "file";
/** The player names a captions track by a column; here it is a media row of the lesson. */
const track = (mediaId: string) => `captions:${mediaId}`;

/** The player's client over the lesson's film: its links, its captions' links, and the school's own place. */
export function filmClient(film: LessonFilm, place: { read: () => number; keep: (seconds: number) => void }): PlayerClient {
  return {
    mediaLink: (_ref, _rowId, column) => film.link(column === FILM ? film.id : column.slice(track("").length)),
    mediaPositions: async (ref, ids) => ids.map((rowId) => ({ ref, rowId: String(rowId), column: FILM, seconds: place.read(), updatedAt: 0 })),
    saveMediaPositions: async (positions) => {
      for (const p of positions) place.keep(p.seconds);
    },
  };
}

/** The lesson's captions as the player's tracks, each named in the page's language; the page's own language is shown first. */
export function filmCaptions(film: LessonFilm, locale: string): PlayerCaptions[] {
  const names = new Intl.DisplayNames([locale], { type: "language" });
  const nameOf = (tag: string) => {
    try {
      return names.of(tag) ?? tag;
    } catch {
      // Not a language tag: said as it was typed.
      return tag;
    }
  };
  const base = (tag: string) => tag.toLowerCase().split("-")[0];
  const own = Math.max(0, film.captions.findIndex((c) => base(c.language) === base(locale)));
  return film.captions.map((c, i) => ({ column: track(c.id), label: nameOf(c.language), srclang: c.language, default: i === own }));
}

export default function Film({ film, title, startAt, handle, onTime, onKeep, onFailed }: FilmProps) {
  const { locale } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  // The player lives as long as the film does: what the page passes on each draw is read when it is needed.
  const now = useRef({ film, startAt, onTime, onKeep, onFailed });
  now.current = { film, startAt, onTime, onKeep, onFailed };
  useEffect(() => {
    const el = box.current;
    if (el === null) return;
    let gone = false;
    let mounted: MountedPlayer | null = null;
    const media = () => el.querySelector<HTMLVideoElement>("video, hls-video");
    // Media events don't bubble; a listener on the way down hears them.
    const onTimeUpdate = () => {
      const at = media()?.currentTime;
      if (at !== undefined && Number.isFinite(at)) now.current.onTime(Math.floor(at));
    };
    el.addEventListener("timeupdate", onTimeUpdate, true);
    handle.current = {
      seek: (seconds) => {
        const m = media();
        if (m !== null) m.currentTime = seconds;
      },
    };
    const links: LessonFilm = { id: film.id, captions: film.captions, link: (mediaId) => now.current.film.link(mediaId) };
    mountPlayer(el, {
      client: filmClient(links, { read: () => now.current.startAt, keep: (seconds) => now.current.onKeep(seconds) }),
      target: { ref: "lesson_media", rowId: film.id, column: FILM },
      captions: filmCaptions(film, locale),
      title,
      lang: locale,
    }).then(
      (player) => {
        if (gone) {
          void player.stop();
          return;
        }
        mounted = player;
        // Play was pressed to get here; a browser that still refuses shows the player's own button.
        if (player.core.state() === "ready") void Promise.resolve(media()?.play()).catch(() => undefined);
      },
      () => {
        if (!gone) now.current.onFailed();
      },
    );
    return () => {
      gone = true;
      el.removeEventListener("timeupdate", onTimeUpdate, true);
      handle.current = null;
      if (mounted !== null) void mounted.stop();
    };
  }, [film.id, locale]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className="player film" />;
}
