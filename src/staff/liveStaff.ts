/**
 * The staff port on a live install: Adminium's same-origin session transport (`@adminiumjs/app-kit/staff`), as the
 * signed-in person, under their grants. Reads page through the data API, writes go to it as `{ values }`, O8's
 * figures are widget queries (`reports/o8.ts`), and a part switches with the parts route (O11).
 *
 * Doors that wait on an unbuilt change have no figures here: `extra` is null and the screen says so (DT16-4).
 */
import { createSessionTransport, type SessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import type { TableAction } from "../manifest/doors.ts";
import { foldAnswers, reportQueries, type ReportScope } from "../reports/o8.ts";
import { APP_KEY } from "../surface-nav.ts";
import { normalise } from "./columns.ts";
import { roleOf } from "./nav.ts";
import type { ModuleId, Row, StaffMe, StaffPort } from "./port.ts";

const PAGE = 500;

export function liveStaff(config: StaffConfig, refreshToken: () => Promise<string | null>): StaffPort {
  const transport: SessionTransport = createSessionTransport({
    tableOfRef: config.tables,
    connectionId: config.connectionId ?? undefined,
    installId: config.installId,
    staff: { csrfToken: config.csrfToken, timezone: config.timezone, timezoneSource: config.timezoneSource, serverTimezone: config.serverTimezone, currency: config.currency },
    refreshToken,
  });
  const tables = config.access?.tables ?? {};
  const can = (table: string, action: TableAction) => tables[table]?.includes(action) ?? false;
  const held = config.access?.roles ?? [];
  const role = roleOf(
    held.map((r) => r.slug),
    APP_KEY,
    can("settings", "update"),
  );
  const me: StaffMe = {
    name: config.user?.name ?? config.user?.email ?? "",
    email: config.user?.email ?? "",
    role,
    // The role as this install names it; the owner holds none, and the frame says "Owner".
    roleName: held.find((r) => r.slug === `${APP_KEY}-${role ?? ""}`)?.name ?? "",
    can,
  };
  const zone = config.timezone ?? "UTC";
  const modules: Record<ModuleId, boolean> = { creator: true, academy: false, school: false, ...(config.modules ?? {}) } as Record<ModuleId, boolean>;
  const dataPath = async (ref: string, id?: unknown) => {
    const name = config.tables[ref];
    if (name === undefined) throw new Error(`no table for ${ref}`);
    const conn = await transport.connection();
    return `/api/v1/data/${encodeURIComponent(conn)}/${encodeURIComponent(name)}${id === undefined ? "" : `/${encodeURIComponent(String(id))}`}`;
  };
  const today = () => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
    return `${p["year"]}-${p["month"]}-${p["day"]}`;
  };
  return {
    source: "live",
    me: () => me,
    zone: () => zone,
    currency: () => config.currency ?? "EUR",
    today,
    modules: () => ({ ...modules }),
    rows: async (ref) => {
      const out: Row[] = [];
      for (let offset = 0; ; offset += PAGE) {
        const { data } = await transport.port.list<Row>(ref, { limit: PAGE, offset, order: "id.asc" });
        out.push(...data.map((r) => normalise(ref, r)));
        if (data.length < PAGE) return out;
      }
    },
    create: async (ref, values) => normalise(ref, (await transport.mutate<{ data?: Row }>(await dataPath(ref), "POST", { values })).data ?? {}),
    update: async (ref, id, patch) => normalise(ref, (await transport.mutate<{ data?: Row }>(await dataPath(ref, id), "PATCH", { values: patch })).data ?? {}),
    reports: async (scope) => {
      const connectionId = await transport.connection();
      const full: ReportScope = { ...scope, connectionId, table: (ref) => config.tables[ref] ?? ref };
      const queries = reportQueries(full);
      const reply = await transport.mutate<{ results: Record<string, { result?: unknown }> }>("/api/v1/widget-data/batch", "POST", {
        requests: Object.entries(queries).map(([instanceId, descriptor]) => ({ instanceId, descriptor })),
      });
      const answers = Object.fromEntries(Object.entries(reply.results).map(([k, a]) => [k, a.result]));
      const courses = (await transport.port.list<Row>("courses", { limit: PAGE, offset: 0, where: { column: "kind", op: "eq", value: "recorded" } })).data;
      return foldAnswers(full, answers, new Set(courses.map((c) => Number(c["id"]))));
    },
    setPart: async (part, on) => {
      await transport.mutate(`/api/v1/apps/${APP_KEY}/parts/${encodeURIComponent(part)}`, "PUT", { on });
      modules[part] = on;
    },
    extra: null,
  };
}
