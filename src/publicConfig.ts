/**
 * The customer side's config: the baked base URL and key win; a hosted
 * customer build asks Adminium for `surface-config.json` at its own mount; with
 * neither, null and the not-connected card. The reading is the public client's
 * (`@adminiumjs/public-client/config`); telling a closed surface from a missing
 * key is here.
 */
import { resolveCustomerConfig, type CustomerConfig } from "@adminiumjs/public-client/config";

import { HOSTED, SURFACE_SIDE } from "./surface.ts";

export type SurfaceConfig = CustomerConfig;

let closed = false;
/** Whether the last read was Adminium's answer for a closed surface (`503 SURFACE_CLOSED`). */
export const surfaceClosed = (): boolean => closed;

export async function resolveSurfaceConfig(): Promise<SurfaceConfig | null> {
  const config = await resolveCustomerConfig({
    baked: { baseUrl: import.meta.env.VITE_ADMINIUM_API_BASE_URL, publishableKey: import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY },
    hosted: HOSTED && SURFACE_SIDE === "customer",
    base: import.meta.env.BASE_URL,
    pathname: location.pathname,
  });
  closed = config === "closed";
  return config === "closed" ? null : config;
}
