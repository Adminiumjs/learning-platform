/**
 * One read for a screen: loading, ready, a refusal it can't get past (can't
 * reach the school), or a door that waits on an engine change (`WaitingDoor`:
 * the part is not drawn on that build).
 */
import { useEffect, useState } from "react";

import { WaitingDoor } from "../data/port.ts";

export type Async<T> =
  | { status: "loading" }
  | { status: "ready"; value: T }
  | { status: "waiting"; waits: readonly string[] }
  | { status: "error"; error: unknown };

export function useAsync<T>(read: () => Promise<T>, deps: readonly unknown[]): Async<T> & { reload: () => void } {
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => (s.status === "ready" ? s : { status: "loading" }));
    read().then(
      (value) => live && setState({ status: "ready", value }),
      (error: unknown) => live && setState(error instanceof WaitingDoor ? { status: "waiting", waits: error.waits } : { status: "error", error }),
    );
    return () => {
      live = false;
    };
    // The caller names what the read depends on.
  }, [...deps, n]);
  return { ...state, reload: () => setN((x) => x + 1) };
}
