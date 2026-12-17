import { describe, expect, it } from "vitest";

import { loads, planReviews, reassignMissed, strippedName, taskState, topUp, windowState, type PeerTask, type PeerWork } from "./peer.ts";

const work = (n: number): PeerWork[] => Array.from({ length: n }, (_, i) => ({ id: `s${String(i + 1)}`, personId: `p${String(i + 1)}` }));
const authorOf = (w: PeerWork[], sid: string) => w.find((x) => x.id === sid)!.personId;

describe("who reviews whom", () => {
  it("never oneself, never twice, each piece `count` times, each reviewer `count` pieces", () => {
    const w = work(7);
    const pairs = planReviews(w, 2);
    expect(pairs).toHaveLength(14);
    for (const p of pairs) expect(authorOf(w, p.submissionId)).not.toBe(p.reviewerId);
    expect(new Set(pairs.map((p) => `${p.submissionId}/${p.reviewerId}`)).size).toBe(14);
    for (const x of w) expect(pairs.filter((p) => p.submissionId === x.id)).toHaveLength(2);
    expect([...loads(pairs).values()]).toEqual(Array(7).fill(2));
  });
  it("a class too small: at most n − 1 each; one alone reviews nobody", () => {
    expect(planReviews(work(2), 3)).toEqual([{ submissionId: "s2", reviewerId: "p1" }, { submissionId: "s1", reviewerId: "p2" }]);
    expect(planReviews(work(1), 2)).toEqual([]);
  });
  it("the same plan whatever the order the rows come in", () => {
    const w = work(5);
    expect(planReviews([...w].reverse(), 2)).toEqual(planReviews(w, 2));
  });
  it("late work joins: the least loaded review it, and nothing already planned moves", () => {
    const w = work(5);
    const first = planReviews(w.slice(0, 4), 2);
    const added = topUp(w, first, 2);
    expect(added.filter((p) => p.submissionId === "s5")).toHaveLength(2);
    for (const p of added) expect(authorOf(w, p.submissionId)).not.toBe(p.reviewerId);
    // p5 (the late author) has none yet, so is among the first chosen for the other pieces only when needed.
    expect(added.every((p) => p.submissionId === "s5")).toBe(true);
    expect(added.map((p) => p.reviewerId)).not.toContain("p5");
    expect(topUp(w, [...first, ...added], 2)).toEqual([]);
  });
});

describe("the window and reassignment", () => {
  it("open until its end, then closed; a review not sent by then is missed", () => {
    expect(windowState(null, "2026-10-13T09:20:00Z")).toBe("not_set");
    expect(windowState("2026-10-14T22:59:00Z", "2026-10-13T09:20:00Z")).toBe("open");
    expect(windowState("2026-10-14T22:59:00Z", "2026-10-15T00:00:00Z")).toBe("closed");
    expect(taskState({ sent: false }, "open")).toBe("waiting");
    expect(taskState({ sent: false }, "closed")).toBe("missed");
    expect(taskState({ sent: true }, "closed")).toBe("sent");
  });
  it("missed reviews go to those who sent all theirs, never the author or one already on it, least loaded first", () => {
    const w = work(4);
    const tasks: PeerTask[] = planReviews(w, 1).map((p, i) => ({ ...p, id: `t${String(i + 1)}`, sent: p.reviewerId !== "p2" }));
    // p1 reviews s2, p2 reviews s3 (missed), p3 reviews s4, p4 reviews s1.
    const moves = reassignMissed(tasks, w);
    expect([...moves.entries()]).toEqual([["t2", "p1"]]);
    // Nobody free: it stays.
    expect(reassignMissed(tasks.map((t) => ({ ...t, sent: false })), w).size).toBe(0);
  });
});

describe("files without names", () => {
  it("File n with its extension, nothing of the name", () => {
    expect(strippedName("Aylin_Demir_paragraph FINAL.DOCX", 0)).toBe("File 1.docx");
    expect(strippedName("notes", 1)).toBe("File 2");
    expect(strippedName(".hidden", 2)).toBe("File 3");
    expect(strippedName("x.<script>", 3)).toBe("File 4");
  });
});
