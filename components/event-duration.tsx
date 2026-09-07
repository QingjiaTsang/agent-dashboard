"use client";
import { useEffect, useState } from "react";
import type { AgentEvent } from "@/lib/events/schema";
import { eventDuration } from "./event-debug";

export function EventDuration({ event }: { event: AgentEvent }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (event.status !== "pending" || event.startedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [event.id, event.status, event.startedAt]);
  return (
    <span>
      {event.status === "pending"
        ? event.startedAt === null
          ? "Waiting to execute"
          : `~${Math.max(0, Math.floor((now - event.startedAt) / 1000))} s elapsed (estimated)`
        : eventDuration(event)}
    </span>
  );
}
