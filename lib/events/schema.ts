import { z } from "zod";

const id = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/);
const point = z.tuple([z.number(), z.number()]);
export const eventContextSchema = z.object({
  sessionId: id,
  runId: id.nullable(),
  operationId: id,
  sequence: z.number().int().nonnegative(),
});
export type EventContext = z.infer<typeof eventContextSchema>;
export const messageMetadataSchema = z.object({ sessionId: id, runId: id });

export const eventDetailsSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("screenshot"),
    payload: z.object({ imageId: id.optional() }),
  }),
  z.object({
    type: z.literal("click"),
    payload: z.object({ button: z.string(), coordinate: point.optional() }),
  }),
  z.object({
    type: z.literal("type"),
    payload: z.object({ text: z.string().optional() }),
  }),
  z.object({
    type: z.literal("key"),
    payload: z.object({
      key: z.string().optional(),
      duration: z.number().optional(),
    }),
  }),
  z.object({
    type: z.literal("scroll"),
    payload: z.object({
      direction: z.string().optional(),
      amount: z.number().optional(),
      coordinate: point.optional(),
    }),
  }),
  z.object({
    type: z.literal("bash"),
    payload: z.object({
      command: z.string(),
      stdout: z.string().optional(),
      stderr: z.string().optional(),
      exitCode: z.number().int().optional(),
    }),
  }),
  z.object({
    type: z.literal("wait"),
    payload: z.object({ seconds: z.number().optional() }),
  }),
  z.object({
    type: z.literal("pointer"),
    payload: z.object({
      action: z.enum(["move", "down", "up", "drag", "position"]),
      coordinate: point.optional(),
      start: point.optional(),
    }),
  }),
  z.object({
    type: z.literal("desktop"),
    payload: z.object({
      action: z.enum([
        "create",
        "connect",
        "check_running",
        "start_stream",
        "terminate",
      ]),
    }),
  }),
  z.object({
    type: z.literal("invalid_tool"),
    payload: z.object({ toolName: z.string(), input: z.string() }),
  }),
]);
export type EventDetails = z.infer<typeof eventDetailsSchema>;

const failure = z.object({
  code: z.enum([
    "operation_failed",
    "cancelled",
    "interrupted",
    "invalid_input",
  ]),
  message: z.string(),
});
const lifecycle = z.discriminatedUnion("phase", [
  z.object({
    phase: z.literal("initiated"),
    status: z.literal("pending"),
    startedAt: z.null(),
    endedAt: z.null(),
    duration: z.null(),
    error: z.null(),
  }),
  z.object({
    phase: z.literal("executing"),
    status: z.literal("pending"),
    startedAt: z.number(),
    endedAt: z.null(),
    duration: z.null(),
    error: z.null(),
  }),
  z.object({
    phase: z.literal("completed"),
    status: z.literal("complete"),
    startedAt: z.number(),
    endedAt: z.number(),
    duration: z.number().nonnegative(),
    error: z.null(),
  }),
  z.object({
    phase: z.literal("failed"),
    status: z.literal("error"),
    startedAt: z.number().nullable(),
    endedAt: z.number().nullable(),
    duration: z.number().nonnegative().nullable(),
    error: failure,
  }),
]);
export const agentEventSchema = eventDetailsSchema
  .and(
    z.object({
      id,
      sessionId: id,
      runId: id.nullable(),
      operationId: id,
      sandboxId: id.nullable(),
      toolCallId: id.nullable(),
      parentEventId: id.nullable(),
      source: z.enum(["tool", "vm"]),
      timestamp: z.number(),
      sequence: z.tuple([
        z.number().int().nonnegative(),
        z.number().int().nonnegative(),
      ]),
    }),
  )
  .and(lifecycle);
export type AgentEvent = z.infer<typeof agentEventSchema>;
export const imageResourceSchema = z.object({
  id,
  sessionId: id,
  runId: id.nullable(),
  operationId: id,
  mediaType: z.literal("image/png"),
  data: z.string(),
});
export type ImageResource = z.infer<typeof imageResourceSchema>;
export const eventUpdateSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("event"), data: agentEventSchema }),
  z.object({ kind: z.literal("image"), data: imageResourceSchema }),
]);
export type EventUpdate = z.infer<typeof eventUpdateSchema>;
export type EventSink = (update: EventUpdate) => void;
