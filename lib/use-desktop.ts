"use client";
import { useEffect, useRef, useState } from "react";
import {
  desktopConnectionSchema,
  responseError,
  type DesktopConnection,
} from "./desktop";

type DesktopPhase = "idle" | "preparing" | "ready" | "stopping" | "error";

export function useDesktop() {
  const [connection, setConnection] = useState<DesktopConnection | null>(null);
  const [phase, setPhase] = useState<DesktopPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const current = useRef<DesktopConnection | null>(null);
  const pending = useRef<Promise<DesktopConnection> | null>(null);
  const controller = useRef<AbortController | null>(null);

  const prepare = (intent: "desktop" | "task" = "desktop") => {
    if (current.current) return Promise.resolve(current.current);
    if (pending.current) return pending.current;
    setPhase("preparing");
    setError(null);
    const abort = new AbortController();
    controller.current = abort;
    const request = (async () => {
      try {
        const response = await fetch("/api/desktop", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ intent }),
          signal: abort.signal,
        });
        if (!response.ok)
          throw await responseError(
            response,
            "The desktop could not start. Please retry.",
          );
        const desktop = desktopConnectionSchema.parse(await response.json());
        abort.signal.throwIfAborted();
        current.current = desktop;
        setConnection(desktop);
        setPhase("ready");
        return desktop;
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
        if (controller.current === abort) {
          pending.current = null;
          controller.current = null;
        }
      }
    })();
    pending.current = request;
    return request;
  };

  const end = async () => {
    controller.current?.abort();
    controller.current = null;
    pending.current = null;
    const desktop = current.current;
    current.current = null;
    setConnection(null);
    if (!desktop) {
      setPhase("idle");
      return;
    }
    setPhase("stopping");
    setError(null);
    try {
      const response = await fetch("/api/kill-desktop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: desktop.token }),
      });
      if (!response.ok)
        throw await responseError(
          response,
          "Desktop cleanup could not be confirmed.",
        );
      setPhase("idle");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Desktop cleanup could not be confirmed.",
      );
      setPhase("error");
    }
  };

  useEffect(() => {
    const cleanup = () => {
      const desktop = current.current;
      if (desktop)
        navigator.sendBeacon(
          "/api/kill-desktop",
          new Blob([JSON.stringify({ token: desktop.token })], {
            type: "application/json",
          }),
        );
    };
    window.addEventListener("pagehide", cleanup);
    return () => {
      window.removeEventListener("pagehide", cleanup);
      controller.current?.abort();
    };
  }, []);

  return { connection, phase, error, prepare, end };
}
