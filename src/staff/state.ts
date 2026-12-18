/**
 * The staff side's state: the port, the screen on show, the school's name, whether Adminium frames the page, the
 * theme, the toast and the phone's menu. One store; screens read it with `useStaff`.
 */
import { createStore, useStore } from "../state/store.ts";
import type { StaffView } from "../surface-nav.ts";
import type { StaffPort } from "./port.ts";

export interface StaffToast {
  text: string;
  /** Takes the change back (CD205); the toast then stays 8 seconds. */
  undo?: () => void;
}

export interface StaffState {
  port: StaffPort | null;
  view: StaffView;
  /** The screen's parameter (a course's id on `outline`, a session's on `liveclass`), or null. */
  rest: string | null;
  school: string;
  /** Adminium frames the page: its sidebar holds the menu, so the aside is not drawn. */
  embedded: boolean;
  theme: "light" | "dark";
  toast: StaffToast | null;
  menuOpen: boolean;
}

export const staff = createStore<StaffState>({ port: null, view: "today", rest: null, school: "", embedded: false, theme: "light", toast: null, menuOpen: false });

export const useStaff = <T,>(pick: (s: StaffState) => T): T => useStore(staff, pick);

export const goStaff = (view: StaffView, rest: string | null = null): void => {
  staff.set({ view, rest, menuOpen: false });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};

export const say = (text: string, undo?: () => void): void => staff.set({ toast: undo === undefined ? { text } : { text, undo } });
