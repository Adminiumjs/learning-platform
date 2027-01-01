/**
 * The school's yes to a certificate, taken one step further. What makes the certificate hears a move into "due"
 * (`issues.ts`); somebody who had finished already is there, so the yes alone would move nothing (`certify`).
 */
import { l } from "./labels.ts";

export const CERTIFICATE_RULE = {
  key: "certificate-given",
  name: l("Make the certificate the school gives by hand"),
  enabled: true,
  trigger: { kind: "record", event: "updated", table: "enrolments", changedColumn: "certify_asked", when: [{ left: { field: "certify_asked" }, op: "is", right: "true" }] },
  graph: {
    version: 1,
    nodes: [
      { id: "t", kind: "trigger", title: "The school gives a certificate" },
      { id: "given", kind: "action", title: "Have it made", action: { kind: "record.update", values: { certify_given: "true" } } },
    ],
  },
};
