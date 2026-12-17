/**
 * The staff config this install's page is served (`surface-config.json`), read
 * with the kit, at this install's own mount. `null` is a complete answer: the
 * staff side then says it found no set-up. T16 builds the staff screens on it.
 */
import { loadStaffConfig as loadServed, type StaffConfig } from "@adminiumjs/app-kit/staff";

import { HOSTED, SURFACE_SIDE } from "./surface.ts";

export type { StaffAccess, StaffConfig } from "@adminiumjs/app-kit/staff";

export function loadStaffConfig(): Promise<StaffConfig | null> {
  return loadServed({ hosted: HOSTED && SURFACE_SIDE === "staff", base: import.meta.env.BASE_URL, pathname: location.pathname });
}
