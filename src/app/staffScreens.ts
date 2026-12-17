/**
 * The staff screens built so far, by view: each slice of T16 (and T15) adds its own. A menu item with no screen here
 * is left out of the menu (`staff/nav.ts` `menuFor`); its address lands on the person's first screen.
 */
import type { ComponentType } from "react";

import type { StaffPort } from "../staff/port.ts";
import type { StaffView } from "../surface-nav.ts";

export interface ScreenProps {
  port: StaffPort;
}

export const STAFF_SCREENS_BUILT: Partial<Record<StaffView, ComponentType<ScreenProps>>> = {};
