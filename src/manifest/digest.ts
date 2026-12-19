/**
 * T7, the office's morning summary (LA51, Adminium 0.4.0-rc.20): a rule by the clock, every day at 07:00 on the school's
 * clock, with a digest step to the office's role. Each section is every row its reader's roles reach (`reach:
 * "readable"`), so the office counts the whole school, and a person who holds the role with fewer rows counts theirs.
 * The mail is one template (`learning-platform-office-day`), its counts `{{count.<key>}}` and one list a section.
 */
import { l, LOCALES, type Tag } from "./labels.ts";

export const DIGEST_TEMPLATE = "learning-platform-office-day";

type Doc = Record<string, unknown>;
const is = (field: string, right: unknown) => ({ left: { field }, op: "is", right });
const empty = (field: string) => ({ left: { field }, op: "is_empty" });
const within = (op: "within_next" | "within_last", field: string, days: number) => ({ left: { field }, op, right: { amount: days, unit: "days" } });

/** The sections, and what each lists a row as. */
const SECTIONS: { key: string; section: Doc; row: Doc }[] = [
  { key: "enrolments", section: { table: "enrolments", within: { column: "created_at", lastDays: 1 }, orderBy: { column: "created_at", dir: "desc" }, limit: 20 }, row: { title: "{{row.way}}", meta: "{{row.starts_at}}" } },
  { key: "applications", section: { table: "applications", where: [is("state", "sent")], orderBy: { column: "created_at" }, limit: 20 }, row: { title: "{{row.created_at}}" } },
  { key: "absences", section: { table: "absence_notes", where: [empty("seen_at")], orderBy: { column: "from_on" }, limit: 20 }, row: { title: "{{row.from_on}} – {{row.to_on}}", meta: "{{row.reason}}" } },
  { key: "work-due", section: { table: "assignments", where: [within("within_next", "due_at", 2)], orderBy: { column: "due_at" }, limit: 20 }, row: { title: "{{row.title}}", meta: "{{row.due_at}}" } },
  { key: "approvals", section: { table: "approvals", where: [is("state", "waiting")], orderBy: { column: "created_at" }, limit: 20 }, row: { title: "{{row.created_at}}" } },
  { key: "bounced", section: { table: "people", where: [within("within_last", "bounced_at", 1)], limit: 20 }, row: { title: "{{row.name}}", meta: "{{row.email}}" } },
];

type Words = { subject: string; preview: string; heading: string; none: string } & Record<(typeof SECTIONS)[number]["key"], string>;

/** Each line says what a section counts; `{N}` is its count. */
const WORDS: Record<Tag, Words> = {
  "en-US": { subject: "The office’s morning", preview: "What came in, and what waits.", heading: "Your morning", none: "None.", enrolments: "New enrolments since yesterday: {N}", applications: "Applications to decide: {N}", absences: "Absence notes not yet seen: {N}", "work-due": "Work due in the next two days: {N}", approvals: "Purchases waiting for a guardian: {N}", bounced: "Mail that bounced yesterday: {N}" },
  "de-DE": { subject: "Der Morgen im Sekretariat", preview: "Was eingegangen ist und was wartet.", heading: "Ihr Morgen", none: "Keine.", enrolments: "Neue Einschreibungen seit gestern: {N}", applications: "Zu entscheidende Bewerbungen: {N}", absences: "Noch nicht gesehene Entschuldigungen: {N}", "work-due": "In den nächsten zwei Tagen fällige Aufgaben: {N}", approvals: "Käufe, die auf Erziehungsberechtigte warten: {N}", bounced: "Gestern unzustellbare E-Mails: {N}" },
  "fr-FR": { subject: "La matinée du secrétariat", preview: "Ce qui est arrivé, et ce qui attend.", heading: "Votre matinée", none: "Aucun.", enrolments: "Nouvelles inscriptions depuis hier : {N}", applications: "Candidatures à décider : {N}", absences: "Justificatifs d’absence non encore vus : {N}", "work-due": "Travaux à rendre dans les deux jours : {N}", approvals: "Achats en attente d’un responsable : {N}", bounced: "E-mails non distribués hier : {N}" },
  "da-DK": { subject: "Kontorets morgen", preview: "Hvad der er kommet ind, og hvad der venter.", heading: "Din morgen", none: "Ingen.", enrolments: "Nye tilmeldinger siden i går: {N}", applications: "Ansøgninger at afgøre: {N}", absences: "Fraværsbeskeder ikke set endnu: {N}", "work-due": "Opgaver med frist inden for to dage: {N}", approvals: "Køb der venter på en værge: {N}", bounced: "E-mails der kom retur i går: {N}" },
  "cs-CZ": { subject: "Ráno v kanceláři", preview: "Co přišlo a co čeká.", heading: "Vaše ráno", none: "Žádné.", enrolments: "Nové zápisy od včerejška: {N}", applications: "Přihlášky k rozhodnutí: {N}", absences: "Dosud neviděné omluvenky: {N}", "work-due": "Úkoly s termínem do dvou dnů: {N}", approvals: "Nákupy čekající na zákonného zástupce: {N}", bounced: "Včera nedoručené e-maily: {N}" },
  "ar-EG": { subject: "صباح المكتب", preview: "ما وصل، وما ينتظر.", heading: "صباحك", none: "لا شيء.", enrolments: "تسجيلات جديدة منذ أمس: {N}", applications: "طلبات تنتظر القرار: {N}", absences: "إشعارات غياب لم تُطّلع عليها بعد: {N}", "work-due": "أعمال مستحقة خلال يومين: {N}", approvals: "مشتريات تنتظر ولي الأمر: {N}", bounced: "رسائل ارتدّت أمس: {N}" },
  "zh-CN": { subject: "办公室的早晨", preview: "新进来的，以及等待处理的。", heading: "你的早晨", none: "无。", enrolments: "昨天以来的新报名：{N}", applications: "待决定的申请：{N}", absences: "尚未查看的请假条：{N}", "work-due": "两天内到期的作业：{N}", approvals: "等待监护人的购买：{N}", bounced: "昨天退回的邮件：{N}" },
  "zh-TW": { subject: "辦公室的早晨", preview: "新進來的，以及等待處理的。", heading: "你的早晨", none: "無。", enrolments: "昨天以來的新報名：{N}", applications: "待決定的申請：{N}", absences: "尚未查看的請假單：{N}", "work-due": "兩天內到期的作業：{N}", approvals: "等待監護人的購買：{N}", bounced: "昨天退回的郵件：{N}" },
};

/** The summary's template, in every language: each section's count, then its list. */
export function digestTemplate() {
  const content = (w: Words) => ({
    subject: w.subject,
    preheader: w.preview,
    blocks: [
      { block: "email.heading", id: "heading", data: { text: w.heading } },
      ...SECTIONS.flatMap(({ key, row }) => [
        { block: "email.text", id: `count-${key}`, data: { paras: [w[key].replace("{N}", `{{count.${key}}}`)] } },
        { block: "email.rows", id: `rows-${key}`, data: { section: key, row, empty: w.none } },
      ]),
    ],
  });
  return { key: DIGEST_TEMPLATE, name: "office_day", locales: Object.fromEntries(LOCALES.map((tag) => [tag, content(WORDS[tag])])) };
}

/** T7 (LA51): the office's morning, as a rule the owner can switch off. */
export const AUTOMATIONS = [
  {
    key: "office-day",
    name: l("The office’s morning summary"),
    enabled: true,
    trigger: { kind: "schedule", schedule: { kind: "daily", time: "07:00" } },
    graph: {
      version: 1,
      nodes: [
        { id: "t", kind: "trigger", title: "Each morning" },
        { id: "sum", kind: "action", title: "The office’s counts", action: { kind: "digest", templateKey: DIGEST_TEMPLATE, to: { roles: ["office"] }, sections: SECTIONS.map(({ key, section }) => ({ key, reach: "readable", ...section })), sendEmpty: true } },
      ],
    },
  },
];
