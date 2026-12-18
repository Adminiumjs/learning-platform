/**
 * The context picker (CD198) on T15b's screens that span courses (E8, E9, E16): "All my courses", or one of them.
 */
import { useI18n } from "../../i18n/index.tsx";
import { Picker } from "../../staff/Frame.tsx";
import type { Row } from "../../staff/port.ts";
import { same, str } from "./teach.ts";

export const ALL = "all";

/** Does a row's course pass the picked one? */
export const inCourse = (picked: string, courseId: unknown) => picked === ALL || same(courseId, picked);

export function CoursePick({ courses, value, onPick }: { courses: readonly Row[]; value: string; onPick: (key: string) => void }) {
  const { t } = useI18n();
  return <Picker label={t("e8.course")} value={value} onPick={onPick} options={[{ key: ALL, label: t("e8.allCourses") }, ...courses.map((c) => ({ key: str(c["id"]), label: str(c["title"]) }))]} />;
}
