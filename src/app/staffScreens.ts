/**
 * The staff screens built so far, by view: each slice of T16 (and T15) adds its own. A menu item with no screen here
 * is left out of the menu (`staff/nav.ts` `menuFor`); its address lands on the person's first screen.
 */
import { lazy, type ComponentType } from "react";

import type { StaffPort } from "../staff/port.ts";
import type { StaffView } from "../surface-nav.ts";

export interface ScreenProps {
  port: StaffPort;
}

/** Each screen is its own chunk: a person loads only the screens they open. */
export const STAFF_SCREENS_BUILT: Partial<Record<StaffView, ComponentType<ScreenProps>>> = {
  setup: lazy(() => import("../screens/staff/SetUp.tsx")),
  settings: lazy(() => import("../screens/staff/Settings.tsx")),
  reports: lazy(() => import("../screens/staff/Reports.tsx")),
  admissions: lazy(() => import("../screens/staff/Admissions.tsx")),
  instructors: lazy(() => import("../screens/staff/Instructors.tsx")),
  memberships: lazy(() => import("../screens/staff/Memberships.tsx")),
  programmes: lazy(() => import("../screens/staff/Programmes.tsx")),
  timetable: lazy(() => import("../screens/staff/Timetable.tsx")),
  reportcards: lazy(() => import("../screens/staff/ReportCards.tsx")),
  earnings: lazy(() => import("../screens/staff/Earnings.tsx")),
  fees: lazy(() => import("../screens/staff/Fees.tsx")),
  // O12: the withdrawals sent by the form that needs no sign-in.
  notices: lazy(() => import("../screens/staff/Notices.tsx")),
  // T18: the extras' screens.
  gradebook: lazy(() => import("../screens/staff/Gradebook.tsx")),
  certificates: lazy(() => import("../screens/staff/Certificates.tsx")),
  // T15a: the teachers' content screens.
  today: lazy(() => import("../screens/staff/Today.tsx")),
  courses: lazy(() => import("../screens/staff/Courses.tsx")),
  outline: lazy(() => import("../screens/staff/Outline.tsx")),
  lessonedit: lazy(() => import("../screens/staff/LessonEditor.tsx")),
  quizedit: lazy(() => import("../screens/staff/QuizSettings.tsx")),
  liveclass: lazy(() => import("../screens/staff/LiveClass.tsx")),
  // T15b: classes and people (E6 with E11 and E12 inside).
  classes: lazy(() => import("../screens/staff/Classes.tsx")),
  attendance: lazy(() => import("../screens/staff/Attendance.tsx")),
  grading: lazy(() => import("../screens/staff/Grading.tsx")),
  discussion: lazy(() => import("../screens/staff/Discussion.tsx")),
  inbox: lazy(() => import("../screens/staff/Messages.tsx")),
};
