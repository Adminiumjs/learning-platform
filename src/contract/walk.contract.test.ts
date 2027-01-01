/**
 * THE LIVE WALK (plan 92's last gate): every screen of the plan read on a live install, not the sample.
 *
 * Tessera installed with the Forms, Earnings and Invoices add-ons, on every engine. Each staff screen's own loader runs as
 * every role whose menu has the screen (`staff/nav.ts`); each customer and guardian screen's reads run as a person the
 * screen is for, signed in by the link Adminium e-mails them. A screen passes when its reads come back from the server:
 * a read that throws `WaitingDoor` is a seam that waits and says why; any other failure fails the walk. The doors the
 * registry still marks waiting (`manifest/doors.ts`) are listed beside them.
 *
 * `WALK_OUT=<file>` writes what each screen read on each engine (how many rows, or the seam it waits on). Ports from
 * `WALK_PORT_BASE` (5271).
 */
import { writeFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DOORS, STAFF_DOORS } from "../manifest/doors.ts";
import { WaitingDoor, WithdrawRefused } from "../data/port.ts";
import { loadAdmissions } from "../screens/staff/Admissions.tsx";
import { loadAffiliates } from "../screens/staff/Affiliates.tsx";
import { loadAttendance } from "../screens/staff/Attendance.tsx";
import { loadCertificates } from "../screens/staff/Certificates.tsx";
import { loadAll, loadClasses } from "../screens/staff/Classes.tsx";
import { loadCourseSource } from "../screens/staff/CourseIO.tsx";
import { loadCourses } from "../screens/staff/Courses.tsx";
import { loadDiscussion } from "../screens/staff/Discussion.tsx";
import { loadBook } from "../screens/staff/Gradebook.tsx";
import { loadGrading } from "../screens/staff/Grading.tsx";
import { loadInstructors } from "../screens/staff/Instructors.tsx";
import { loadLesson } from "../screens/staff/LessonEditor.tsx";
import { loadLive } from "../screens/staff/LiveClass.tsx";
import { loadMemberships } from "../screens/staff/Memberships.tsx";
import { loadTalk } from "../screens/staff/Messages.tsx";
import { loadNotices } from "../screens/staff/Notices.tsx";
import { loadOutline } from "../screens/staff/Outline.tsx";
import { loadPeer } from "../screens/staff/Peer.tsx";
import { loadPeople } from "../screens/staff/People.tsx";
import { loadProgrammes } from "../screens/staff/Programmes.tsx";
import { loadQuiz } from "../screens/staff/QuizSettings.tsx";
import { loadRecordings } from "../screens/staff/Recordings.tsx";
import { loadCards } from "../screens/staff/ReportCards.tsx";
import { loadTimetable } from "../screens/staff/Timetable.tsx";
import { loadToday } from "../screens/staff/Today.tsx";
import { loadEarnings } from "../staff/earnings.ts";
import { loadFees, outstanding } from "../staff/fees.ts";
import { menuFor, type StaffRole } from "../staff/nav.ts";
import type { StaffPort } from "../staff/port.ts";
import {
  EARNINGS_ADD_ON,
  FORMS_ADD_ON,
  INVOICES_ADD_ON,
  earningsMissing,
  formsMissing,
  invoicesMissing,
  packAddOn,
} from "../testing/addOns.ts";
import {
  ENGINES,
  missing,
  serverVersion,
} from "../testing/contract-harness.ts";
import {
  openSchool,
  reachable,
  signIn,
  type Learner,
  type School,
} from "../testing/learners.ts";
import { installTessera, type Tessera } from "../testing/staffInstall.ts";

const why =
  missing() ?? formsMissing() ?? earningsMissing() ?? invoicesMissing();
if (
  why !== null &&
  process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1" &&
  missing() !== null
)
  throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["WALK_PORT_BASE"] ?? 5271);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

type Seen = {
  screen: string;
  who: string;
  outcome: "live" | "waits" | "failed";
  rows?: number;
  answer?: string;
  waits?: readonly string[];
  error?: string;
};

/** How many rows a loader's answer holds: every array in it, one level down. */
function rowsIn(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (value === null || typeof value !== "object")
    return value === null || value === undefined ? 0 : 1;
  return Object.values(value as Record<string, unknown>).reduce<number>(
    (n, v) =>
      n +
      (Array.isArray(v)
        ? v.length
        : v !== null && typeof v === "object"
          ? 1
          : 0),
    0,
  );
}

const walked: Record<string, Seen[]> = {};

describe.skipIf(why !== null)(
  `the live walk on a built Adminium${why === null ? ` (${serverVersion()})` : ` — skipped: ${why}`}`,
  () => {
    afterAll(() => {
      const out = process.env["WALK_OUT"];
      if (out === undefined) return;
      const waiting = [
        ...DOORS.flatMap((d) =>
          "waits" in d
            ? [{ screen: d.group, name: d.name, waits: d.waits }]
            : [],
        ),
        ...STAFF_DOORS.flatMap((d) =>
          "waits" in d
            ? [{ screen: d.screen, name: d.name, waits: d.waits }]
            : [],
        ),
      ];
      writeFileSync(
        out,
        `${JSON.stringify({ version: serverVersion(), walked, waiting }, null, 2)}\n`,
      );
    });
    ENGINES.forEach(([engine, available]) =>
      describe.skipIf(!available)(`on ${engine}`, () => {
        let at: Tessera;
        let school: School;
        const seen: Seen[] = [];
        const people: Record<string, Learner> = {};
        const as = async (name: string): Promise<Learner> =>
          (people[name] ??= await signIn(
            at,
            school,
            await reachable(at, name),
          ));
        const read = async (
          screen: string,
          who: string,
          run: () => Promise<unknown>,
        ) => {
          try {
            const value = await run();
            const rows = rowsIn(value);
            seen.push({
              screen,
              who,
              outcome: "live",
              rows,
              ...(rows === 0
                ? { answer: JSON.stringify(value ?? null).slice(0, 200) }
                : {}),
            });
          } catch (e) {
            if (e instanceof WaitingDoor)
              seen.push({ screen, who, outcome: "waits", waits: e.waits });
            else
              seen.push({
                screen,
                who,
                outcome: "failed",
                error: e instanceof Error ? e.message.slice(0, 300) : String(e),
              });
          }
        };

        beforeAll(async () => {
          at = await installTessera(
            engine,
            PORT_BASE,
            `lp_walk_${engine}${SUFFIX}`,
            {
              addOns: [
                packAddOn(FORMS_ADD_ON),
                packAddOn(EARNINGS_ADD_ON),
                packAddOn(INVOICES_ADD_ON),
              ],
            },
          );
          school = await openSchool(at);
          walked[engine] = seen;
        }, 900_000);
        afterAll(async () => {
          await at?.server.stop();
        });

        it("every staff screen, as every role whose menu has it", async () => {
          const owner = await at.port("owner");
          const [terms, classes] = await Promise.all(
            ["terms", "classes"].map((t) => owner.rows(t)),
          );
          const term = terms[0];
          const rowsOr = (p: StaffPort, table: string) =>
            p.me().can(table, "read") ? p.rows(table) : Promise.resolve([]);
          // E2–E5, E7 open one course, lesson, quiz and session the person reaches, as the screens do from their lists.
          const courseScreens = async (p: StaffPort) => {
            const [courses, lessons, assignments, sessions] = await Promise.all(
              ["courses", "lessons", "assignments", "sessions"].map((t) =>
                rowsOr(p, t),
              ),
            );
            const course =
              courses.find((c) =>
                lessons.some((l) => str(l["course_id"]) === str(c["id"])),
              ) ?? courses[0];
            const lesson = lessons.find(
              (l) =>
                course !== undefined &&
                str(l["course_id"]) === str(course["id"]),
            );
            const quiz = assignments.find((a) => a["kind"] === "quiz");
            const session =
              sessions.find((s) => s["state"] === "planned") ?? sessions[0];
            return [
              await loadCourses(p),
              course === undefined ? null : await loadOutline(p, course["id"]),
              lesson === undefined ? null : await loadLesson(p, lesson["id"]),
              course === undefined
                ? null
                : await loadCourseSource(p, course["id"]),
              quiz === undefined ? null : await loadQuiz(p, quiz["id"]),
              session === undefined || !p.me().can("sessions", "read")
                ? null
                : await loadLive(p, session["id"]),
              p.me().can("recordings", "read") ? await loadRecordings(p) : null,
            ];
          };
          const loaders: Record<string, (port: StaffPort) => Promise<unknown>> =
            {
              today: loadToday,
              classes: async (p) => [
                await loadClasses(p),
                await loadAll(p),
                await loadPeople(p),
              ],
              grading: async (p) => [
                await loadGrading(p),
                p.me().can("peer_assignments", "read")
                  ? await loadPeer(p)
                  : null,
              ],
              discussion: loadDiscussion,
              attendance: loadAttendance,
              gradebook: loadBook,
              inbox: loadTalk,
              courses: courseScreens,
              certificates: loadCertificates,
              programmes: loadProgrammes,
              timetable: loadTimetable,
              admissions: loadAdmissions,
              instructors: loadInstructors,
              reportcards: loadCards,
              fees: async (p) => [await loadFees(p), await loadAffiliates(p)],
              earnings: loadEarnings,
              memberships: loadMemberships,
              notices: loadNotices,
              reports: async (p) => {
                const fees = await loadFees(p);
                return [
                  await p.rows("terms"),
                  await p.rows("classes"),
                  fees === null
                    ? null
                    : outstanding(
                        fees.invoices,
                        term === undefined ? null : str(term["id"]),
                      ),
                  classes.length,
                ];
              },
              settings: async (p) => p.rows("settings"),
            };
          // The instructor signs in as Kofi Mensah, whom the sample's rows for Earnings link to his payee.
          const kofi = (await owner.rows("staff")).find((r) => r["name"] === "Kofi Mensah");
          if (kofi !== undefined) await owner.update("staff", kofi["id"], { user_id: (await at.port("instructor")).me().id });
          const roles: StaffRole[] = [
            "owner",
            "head",
            "teacher",
            "assistant",
            "instructor",
            "office",
            "finance",
          ];
          for (const role of roles) {
            const port = await at.port(role);
            for (const item of menuFor(role).flatMap((g) => g.items)) {
              const load = loaders[item.key];
              if (load === undefined)
                seen.push({
                  screen: item.key,
                  who: role,
                  outcome: "failed",
                  error: "the walk has no loader for this screen",
                });
              else await read(item.key, role, () => load(port));
            }
          }
          expect(seen.filter((s) => s.outcome === "failed")).toEqual([]);
        }, 600_000);

        it("every customer and guardian screen, as a person it is for", async () => {
          const before = seen.length;
          const { createPublicClient } =
            await import("@adminiumjs/public-client");
          const { publicSource } = await import("../data/publicSource.ts");
          const { ELLA_CODE } = await import("../data/sample.ts");
          const visitor = publicSource(
            createPublicClient({
              baseUrl: at.server.base,
              publishableKey: school.key,
              fetch: school.fetch,
            })!,
          );
          const owner = await at.port("owner");
          const [courses, certificates] = await Promise.all([
            owner.rows("courses"),
            owner.rows("certificates"),
          ]);
          const open =
            courses.find((c) => c["state"] === "published") ?? courses[0]!;
          await read("S1 Courses", "visitor", () => visitor.catalogue());
          await read("S2 Course page", "visitor", async () => [
            await visitor.outline(str(open["id"])),
            await visitor.places(str(open["id"])),
          ]);
          await read(
            "S3 Programmes, S18 Compare (the catalogue)",
            "visitor",
            () => visitor.catalogue(),
          );
          const issued = certificates.find(
            (c) => str(c["code"]) !== "" && c["revoked_at"] == null,
          );
          await read("S22 Certificate check", "visitor", async () =>
            issued === undefined
              ? "no certificate issued"
              : visitor.checkCertificate(str(issued["code"])),
          );
          await read("Shared: legal pages", "visitor", () => visitor.legal());
          await read("S23 Referral consent", "visitor", () =>
            visitor.referrer(ELLA_CODE),
          );

          const aylin = (await as("Aylin Demir")).port;
          const held = (await aylin.holdings()).filter(
            (h) => h.state !== "ended",
          );
          const heldCourse = held[0]?.courseId ?? str(open["id"]);
          const outline = await aylin.outline(heldCourse).catch(() => []);
          const firstLesson = outline.flatMap((m) => m.lessons)[0];
          const work = await aylin.workList().catch(() => []);
          const agenda = await aylin
            .agenda("2000-01-01", "2100-01-01")
            .catch(
              () =>
                ({ items: [] }) as unknown as Awaited<
                  ReturnType<typeof aylin.agenda>
                >,
            );
          const liveItem = agenda.items.find((i) => i.kind === "session");
          await read("S4 Membership plans", "Aylin", () => aylin.memberships());
          await read("S7 Today / My learning", "Aylin", async () => [
            await aylin.holdings(),
            agenda,
            await aylin.certificates(),
          ]);
          await read("S8 Lesson", "Aylin", async () =>
            firstLesson === undefined
              ? null
              : [
                  await aylin.lesson(firstLesson.id),
                  await aylin.notes(firstLesson.id),
                ],
          );
          await read("S9 Discussion", "Aylin", async () => [
            await aylin.posts(heldCourse, "lesson"),
            await aylin.posts(heldCourse, "class"),
          ]);
          await read("S10 Study rooms", "Aylin", () => aylin.rooms());
          await read("S11 Assignment", "Aylin", async () => [
            work,
            ...(await Promise.all(
              work
                .filter((w) => w.kind === "work")
                .slice(0, 1)
                .map((w) => aylin.work(w.id)),
            )),
          ]);
          await read("S12 Peer review", "Aylin", async () =>
            Promise.all(
              work
                .filter((w) => w.kind === "peer")
                .slice(0, 1)
                .map((w) => aylin.peerReview(w.id)),
            ),
          );
          // A quiz opens from its course (the work list holds work and peer feedback): the sample's, on a course Aylin holds.
          const quizzes = (await owner.rows("assignments")).filter(
            (a) =>
              a["kind"] === "quiz" &&
              held.some((h) => h.courseId === str(a["course_id"])),
          );
          await read("S13 Quiz or exam", "Aylin", async () =>
            Promise.all(
              quizzes.slice(0, 1).map((q) => aylin.quiz(str(q["id"]))),
            ),
          );
          await read("S14 Grades", "Aylin", async () => [
            await aylin.grades(),
            await aylin.reportCards(),
            await aylin.certificates(),
          ]);
          await read("S15 Schedule", "Aylin", async () => [
            agenda,
            await aylin.calendarFeed(),
          ]);
          await read("S16 Live class", "Aylin", async () =>
            liveItem === undefined ? null : aylin.liveSession(liveItem.id),
          );
          await read("S17 Saved", "Aylin", () => aylin.saved());
          await read("S19 Messages", "Aylin", () => aylin.conversations());
          await read("S20 Account", "Aylin", async () => [
            await aylin.me(),
            await aylin.guardianLinks(),
            await aylin.devices(),
            await aylin.applications(),
            await aylin.accountRoles(),
          ]);
          await read("S20m Account · money", "Aylin", async () => [
            await aylin.purchases(),
            await aylin.withdrawals(),
            await aylin.invoices(),
            await aylin.memberships(),
          ]);
          // S20s Withdraw (confirm), the last door that waited (LA26): Aylin's purchases are the sample's, paid this
          // autumn, so Adminium's door answers that the days have passed. Served, and nothing written.
          await read("S20s Withdraw (confirm)", "Aylin", async () => {
            const paid = (await aylin.purchases()).find((p) => p.partsPaid > 0 || p.lastPaid !== null) ?? (await aylin.purchases())[0];
            if (paid === undefined) return [];
            return aylin.withdraw(paid.id).then(
              () => ({ refused: null }),
              (e: unknown) => {
                if (e instanceof WithdrawRefused) return { refused: e.reason };
                throw e;
              },
            );
          });
          await read("S5 Enrol (the ways in, read)", "Aylin", async () => [
            await aylin.catalogue(),
            await aylin.places(heldCourse),
          ]);

          const leo = (await as("Leo Santos")).port;
          await read("S7 Today (a minor)", "Leo", async () => [
            await leo.holdings(),
            await leo.agenda("2000-01-01", "2100-01-01"),
          ]);
          await read("S20 Account (who follows me)", "Leo", () =>
            leo.guardianLinks(),
          );

          const carla = (await as("Carla Santos")).port;
          const wards = await carla.wards();
          await read("G1 My students", "Carla", async () => [
            wards,
            ...(await Promise.all(wards.map((w) => carla.ward(w.id)))),
          ]);
          await read("G2 Student (week)", "Carla", async () =>
            Promise.all(
              wards.map((w) =>
                carla.wardWeek(w.id, new Date().toISOString().slice(0, 10)),
              ),
            ),
          );
          await read("S20m Account · money (a guardian)", "Carla", () =>
            carla.invoices(),
          );

          const ella = (await as("Ella Fischer")).port;
          await read("S23 Affiliate", "Ella", () => ella.referrals());
          // S21: the company's buyer (the sample's Harbourline seats).
          const nuno = (await as("Nuno Alves")).port;
          await read("S21 Team", "Nuno", () => nuno.team());
          expect(
            seen.slice(before).filter((s) => s.outcome === "failed"),
          ).toEqual([]);
          // No screen waits, and no door either (Adminium 0.4.4 served the last, LA26).
          expect(seen.filter((s) => s.outcome === "waits")).toEqual([]);
          expect([...DOORS, ...STAFF_DOORS].filter((d) => "waits" in d).map((d) => d.name)).toEqual([]);
        }, 600_000);
      }),
    );
  },
);
