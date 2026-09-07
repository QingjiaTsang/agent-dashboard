import {
  agentEventSchema,
  type AgentEvent,
  type EventContext,
} from "@/lib/events/schema";
import type { OperationResult } from "@/lib/desktop";

export const context: EventContext = {
  sessionId: "session-1",
  runId: "run-1",
  operationId: "operation-1",
  sequence: 0,
};
export function eventFixture(
  scope = context,
  overrides: Partial<AgentEvent> = {},
): AgentEvent {
  return agentEventSchema.parse({
    ...scope,
    id: "event-1",
    sandboxId: "desktop-1",
    toolCallId: "call-1",
    parentEventId: null,
    source: "tool",
    type: "screenshot",
    payload: {},
    timestamp: 1000,
    sequence: [scope.sequence, 0],
    phase: "completed",
    status: "complete",
    startedAt: 1000,
    endedAt: 1008,
    duration: 8,
    error: null,
    ...overrides,
  });
}
export const operationResult = (result: OperationResult) =>
  new Response(JSON.stringify(result) + "\n", {
    headers: { "Content-Type": "application/x-ndjson" },
  });
