import { atom, type createStore } from "jotai";
import { readOperationResponse, type DesktopConnection } from "@/lib/desktop";
import {
  beginOperationAtom,
  finishOperationAtom,
  ingestEventAtom,
} from "@/lib/events/store";

type Store = ReturnType<typeof createStore>;
export type DesktopState = {
  connection: DesktopConnection | null;
  phase:
    "idle" | "ended" | "preparing" | "ready" | "stopping" | "expired" | "error";
  error: string | null;
};

export class SessionDesktop {
  readonly revision = atom(0);
  readonly state = atom<DesktopState>({
    connection: null,
    phase: "idle",
    error: null,
  });
  private current: DesktopConnection | null = null;
  private pending: Promise<DesktopConnection> | null = null;
  private controller: AbortController | null = null;
  private operationId: string | null = null;
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  private cleanup: Promise<boolean> | null = null;
  private ended = false;

  constructor(
    private store: Store,
    readonly sessionId: string,
    private onExpired: () => void,
    private reportCleanup: (message: string) => void,
  ) {}

  prepare = (
    intent: "desktop" | "task" = "desktop",
    runId: string | null = null,
    reconnect = false,
  ): Promise<DesktopConnection> => {
    if (this.ended)
      return Promise.reject(new Error("This session was deleted."));
    if (this.cleanup)
      return Promise.reject(
        new Error("Wait for desktop cleanup before starting again."),
      );
    if (this.current && this.current.expiresAt <= Date.now()) this.expire();
    if (this.cleanupRequired)
      return Promise.reject(
        new Error(
          "End the previous desktop again or wait for its lease to expire before starting a task.",
        ),
      );
    if (this.pending) return this.pending;
    const previous = this.current;
    if (previous && this.store.get(this.state).phase === "ready" && !reconnect)
      return Promise.resolve(previous);
    const context = this.store.set(beginOperationAtom, {
      sessionId: this.sessionId,
      runId,
    });
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(90_000)]);
    this.controller = abort;
    this.operationId = context.operationId;
    this.store.set(this.state, {
      connection: previous,
      phase: "preparing",
      error: null,
    });
    const request = (async () => {
      try {
        const response = await fetch("/api/desktop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent, context, token: previous?.token }),
          signal,
        });
        const result = await readOperationResponse(response, (update) =>
          this.store.set(ingestEventAtom, update),
        );
        if (result.kind !== "desktop")
          throw new Error("The desktop response did not include a connection.");
        if (signal.aborted || this.ended) {
          // A cancelled creation can still return its capability. Release that resource without attaching it.
          void this.release(result.data);
          signal.throwIfAborted();
          throw new Error("This session was deleted.");
        }
        this.current = result.data;
        this.store.set(this.revision, this.store.get(this.revision) + 1);
        this.store.set(this.state, {
          connection: result.data,
          phase: "ready",
          error: null,
        });
        clearTimeout(this.expiryTimer);
        this.expiryTimer = setTimeout(
          () => this.expire(),
          Math.max(0, result.data.expiresAt - Date.now()),
        );
        return result.data;
      } catch (reason) {
        const failure =
          signal.aborted && !abort.signal.aborted
            ? new Error(
                "Desktop preparation timed out. Remote cleanup may still be in progress; please retry. Any abandoned desktop is limited by its lease.",
              )
            : reason;
        if (this.controller === abort && !abort.signal.aborted)
          this.store.set(this.state, {
            connection: previous,
            phase: "error",
            error:
              failure instanceof Error
                ? failure.message
                : "The desktop could not be prepared. Please retry.",
          });
        throw failure;
      } finally {
        this.store.set(finishOperationAtom, {
          operationId: context.operationId,
          outcome: abort.signal.aborted
            ? "cancelled"
            : signal.aborted
              ? "failed"
              : "completed",
        });
        if (this.controller === abort) {
          this.pending = null;
          this.controller = null;
          this.operationId = null;
        }
      }
    })();
    this.pending = request;
    return request;
  };

  private expire() {
    clearTimeout(this.expiryTimer);
    this.current = null;
    this.store.set(this.state, {
      connection: null,
      phase: "expired",
      error:
        "The desktop lease expired. Your next task starts a fresh desktop; previous browser state is unavailable.",
    });
    this.onExpired();
  }

  private async release(connection: DesktopConnection) {
    const context = this.store.set(beginOperationAtom, {
      sessionId: this.sessionId,
      runId: null,
    });
    try {
      const response = await fetch("/api/kill-desktop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: connection.token, context }),
        signal: AbortSignal.timeout(15_000),
      });
      const result = await readOperationResponse(response, (update) =>
        this.store.set(ingestEventAtom, update),
      );
      if (result.kind !== "ended" || !result.data.stopped)
        throw new Error("Desktop cleanup could not be confirmed.");
      return true;
    } catch {
      this.reportCleanup(
        "Desktop cleanup could not be confirmed. Remote actions may finish before its finite lease expires. Retry ending the desktop if this session is still available.",
      );
      return false;
    } finally {
      this.store.set(finishOperationAtom, {
        operationId: context.operationId,
        outcome: "completed",
      });
    }
  }

  end = (): Promise<boolean> => {
    if (this.cleanup) return this.cleanup;
    this.controller?.abort();
    if (this.operationId)
      this.store.set(finishOperationAtom, {
        operationId: this.operationId,
        outcome: "cancelled",
      });
    this.controller = null;
    this.pending = null;
    this.operationId = null;
    clearTimeout(this.expiryTimer);
    const connection = this.current;
    this.store.set(this.state, {
      connection: null,
      phase: connection ? "stopping" : "idle",
      error: null,
    });
    if (!connection) return Promise.resolve(true);
    this.cleanup = this.release(connection)
      .then((stopped) => {
        if (stopped) this.current = null;
        this.store.set(this.state, {
          connection: null,
          phase: stopped ? "ended" : "error",
          error: stopped
            ? null
            : "Desktop cleanup is unconfirmed. End it again before starting a new task, or wait for its lease to expire.",
        });
        if (!stopped)
          this.expiryTimer = setTimeout(
            () => this.expire(),
            Math.max(0, connection.expiresAt - Date.now()),
          );
        return stopped;
      })
      .finally(() => {
        this.cleanup = null;
      });
    return this.cleanup;
  };

  get cleanupRequired() {
    return (
      this.current !== null && this.store.get(this.state).connection === null
    );
  }
  markDeleted() {
    this.ended = true;
  }
  pageExit() {
    this.controller?.abort();
    this.controller = null;
    this.pending = null;
    if (this.operationId)
      this.store.set(finishOperationAtom, {
        operationId: this.operationId,
        outcome: "cancelled",
      });
    this.operationId = null;
    this.store.set(this.state, {
      connection: null,
      phase: this.current ? "error" : "idle",
      error: this.current
        ? "The page closed its desktop connection. End this desktop before starting again, or wait for its lease to expire."
        : null,
    });
    if (this.current)
      navigator.sendBeacon(
        "/api/kill-desktop",
        new Blob(
          [
            JSON.stringify({
              token: this.current.token,
              context: this.store.set(beginOperationAtom, {
                sessionId: this.sessionId,
                runId: null,
              }),
            }),
          ],
          { type: "application/json" },
        ),
      );
  }
}
