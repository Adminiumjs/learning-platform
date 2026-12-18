/**
 * What the website's demo card offers for the Learning Platform (P7 A–A6): four moves, the shape switch and Reset.
 * `vite.config.ts` writes `demo.json` from it in the demo build (the kit's emitter; a label missing in any of the
 * eight languages stops the build); `bridge.ts` answers to its ids.
 *
 *   Move the clock a week     the clock step `week`: Unit 5 opens, Today counts week 6 of 14;
 *   Hand in the Unit 4 quiz   the quiz screen's shortcut `hand-in`: scored 14 of 18 by the server's rule;
 *   Open tonight's live class the screen `live`, at 19:05 that evening;
 *   See it as Leo's guardian  the persona `guardian`: Carla's My students;
 *   the kind of school        the mode `shape`: Creator, Academy, School (each its learner and menus).
 *
 * DEMO ONLY: no surface bundle imports it.
 */
export const DEMO_DIR = "learning-platform";

export const DEMO_CARD = {
  appKey: "learning-platform",
  dir: DEMO_DIR,
  frames: ["desktop", "phone"] as ("desktop" | "phone")[],
  note: { labelKey: "demo.note" },
  screens: [
    { id: "today", view: "day", icon: "house", side: "customer" as const, persona: "learner", labelKey: "demo.screen.today" },
    { id: "live", view: "live", icon: "video", side: "customer" as const, persona: "learner", labelKey: "demo.screen.live" },
    {
      id: "quiz",
      view: "quiz",
      icon: "timer",
      side: "customer" as const,
      persona: "learner",
      labelKey: "demo.screen.quiz",
      shortcuts: [{ id: "hand-in", icon: "send", labelKey: "demo.shortcut.handIn" }],
    },
    { id: "students", view: "students", icon: "users-round", side: "customer" as const, persona: "guardian", labelKey: "demo.screen.students" },
  ],
  personas: [
    { id: "learner", icon: "graduation-cap", labelKey: "demo.persona.learner", who: { labelKey: "demo.persona.learner.who" } },
    { id: "guardian", icon: "users-round", labelKey: "demo.persona.guardian", who: { labelKey: "demo.persona.guardian.who" } },
  ],
  modes: [
    {
      id: "shape",
      options: [
        { id: "creator", labelKey: "demo.shape.creator" },
        { id: "academy", labelKey: "demo.shape.academy" },
        { id: "school", labelKey: "demo.shape.school" },
      ],
    },
  ],
  clock: { advance: [{ id: "week", icon: "clock", labelKey: "demo.clock.week" }], reset: { labelKey: "demo.clock.reset" } },
};

export const SCREEN_IDS = DEMO_CARD.screens.map((s) => s.id);
