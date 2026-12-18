/**
 * Which product this bundle IS, decided at build time in one place (the Clinic Desk pattern).
 *
 * Every value folds to a literal at build time, so a branch guarded by one is
 * removed from the bundle, not merely skipped: the customer side, served to
 * anyone, never carries a staff screen, and no hosted build carries the sample
 * school. Never wrap these in `Boolean(...)`: Rollup does not fold a call;
 * `!!(a && b)` folds.
 *
 *   sample           no side, no API vars   the Tessera sample, read-only
 *                                           (T17 makes it the demo world).
 *   connected        no side, API vars set  standalone SPA on the public API.
 *   hosted-staff     side=staff             served by Adminium at
 *                                           /apps/learning-platform/staff/.
 *   hosted-customer  side=customer          served by Adminium at
 *                                           /apps/learning-platform/customer/.
 */
const SIDE_RAW = import.meta.env.VITE_ADMINIUM_SURFACE_SIDE;

export type SurfaceSide = "staff" | "customer";

export const SURFACE_SIDE: SurfaceSide | null = SIDE_RAW === "staff" ? "staff" : SIDE_RAW === "customer" ? "customer" : null;

/** Served by Adminium itself, at the same origin as the dashboard. */
export const HOSTED = SURFACE_SIDE !== null;

/** A standalone build pointed at a public API with a publishable key. */
export const CONNECTED = !!(import.meta.env.VITE_ADMINIUM_API_BASE_URL && import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY);

/** The sample school ships in exactly one build: the one with no side and no API. */
export const SAMPLE = !HOSTED && !CONNECTED;

/**
 * The demo build (T17): the sample, built under the website's demo path for its card. A comparison of two literals,
 * so Rollup folds it and no other build carries the demo's world or bridge.
 */
export const DEMO = SAMPLE && import.meta.env.BASE_URL === "/demo/learning-platform/app/";
