"use client";
import { useEffect, useRef, useState } from "react";
import { useStore } from "jotai";
import { readOperationResponse, type DesktopConnection } from "./desktop";
import {
  beginOperationAtom,
  finishOperationAtom,
  ingestEventAtom,
} from "./events/store";

type DesktopPhase = "idle" | "preparing" | "ready" | "stopping" | "error";

export function useDesktop(sessionId: string) {
  const store = useStore();
  const [connection, setConnection] = useState<DesktopConnection | null>(null);
  const [phase, setPhase] = useState<DesktopPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const current = useRef<DesktopConnection | null>(null);
  const pending = useRef<Promise<DesktopConnection> | null>(null);
  const controller = useRef<AbortController | null>(null);
  const pendingOperation = useRef<string | null>(null);

  const prepare = (
    intent: "desktop" | "task" = "desktop",
    runId: string | null = null,
  ) => {
    if (current.current) return Promise.resolve(current.current);
    if (pending.current) return pending.current;
    const context = store.set(beginOperationAtom, { sessionId, runId });
    pendingOperation.current = context.operationId;
    setPhase("preparing");
    setError(null);
    const abort = new AbortController();
    controller.current = abort;
    const request = (async () => {
      try {
        const response = await fetch("/api/desktop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent, context }),
          signal: abort.signal,
        });
        const result = await readOperationResponse(response, (update) =>
          store.set(ingestEventAtom, update),
        );
        abort.signal.throwIfAborted();
        if (result.kind !== "desktop")
          throw new Error("The desktop response did not include a connection.");
        current.current = result.data;
        setConnection(result.data);
        setPhase("ready");
        return result.data;
      } catch (reason) {
        if (controller.current === abort && !abort.signal.aborted) {
          setPhase("error");
          setError(
            reason instanceof Error
              ? reason.message
              : "The desktop could not start. Please retry.",
          );
        }
        throw reason;
      } finally {
        store.set(finishOperationAtom, {
          operationId: context.operationId,
          outcome: abort.signal.aborted ? "cancelled" : "completed",
        });
        if (controller.current === abort) {
          pending.current = null;
          controller.current = null;
          pendingOperation.current = null;
        }
      }
    })();
    pending.current = request;
    return request;
  };

  const end = async () => {
    controller.current?.abort();
    if (pendingOperation.current)
      store.set(finishOperationAtom, {
        operationId: pendingOperation.current,
        outcome: "cancelled",
      });
    controller.current = null;
    pending.current = null;
    pendingOperation.current = null;
    const desktop = current.current;
    current.current = null;
    setConnection(null);
    if (!desktop) {
      setPhase("idle");
      return;
    }
    const context = store.set(beginOperationAtom, { sessionId, runId: null });
    setPhase("stopping");
    setError(null);
    try {
      const response = await fetch("/api/kill-desktop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: desktop.token, context }),
      });
      const result = await readOperationResponse(response, (update) =>
        store.set(ingestEventAtom, update),
      );
      if (result.kind !== "ended")
        throw new Error("Desktop cleanup could not be confirmed.");
      setPhase("idle");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Desktop cleanup could not be confirmed.",
      );
      setPhase("error");
    } finally {
      store.set(finishOperationAtom, {
        operationId: context.operationId,
        outcome: "completed",
      });
    }
  };

  useEffect(() => {
    const cleanup = () => {
      const desktop = current.current;
      if (desktop)
        navigator.sendBeacon(
          "/api/kill-desktop",
          new Blob(
            [
              JSON.stringify({
                token: desktop.token,
                context: store.set(beginOperationAtom, {
                  sessionId,
                  runId: null,
                }),
              }),
            ],
            { type: "application/json" },
          ),
        );
    };
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      controller.current?.abort();
    };
  }, [sessionId, store]);

  return { connection, phase, error, prepare, end };
}
