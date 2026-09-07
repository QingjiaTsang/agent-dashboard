import { z } from "zod";
import {
  agentEventSchema,
  eventContextSchema,
  imageResourceSchema,
  type EventSink,
} from "./events/schema";

export const desktopConnectionSchema = z.object({
  id: z.string().min(1),
  streamUrl: z.url(),
  token: z.string().min(1),
  expiresAt: z.number().finite().positive(),
});
export type DesktopConnection = z.infer<typeof desktopConnectionSchema>;
export const desktopRequestSchema = z.object({
  context: eventContextSchema,
  token: z.string().min(1).optional(),
  intent: z.enum(["desktop", "task"]).default("desktop"),
});

export const operationFrameSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("event"), data: agentEventSchema }),
  z.object({ kind: z.literal("image"), data: imageResourceSchema }),
  z.object({ kind: z.literal("desktop"), data: desktopConnectionSchema }),
  z.object({
    kind: z.literal("ended"),
    data: z.object({ stopped: z.boolean() }),
  }),
  z.object({ kind: z.literal("error"), message: z.string() }),
]);
export type OperationResult = Extract<
  z.infer<typeof operationFrameSchema>,
  { kind: "desktop" | "ended" }
>;

export async function readOperationResponse(
  response: Response,
  onEvent: EventSink,
): Promise<OperationResult> {
  if (!response.ok)
    throw await responseError(
      response,
      "The desktop request failed. Please retry.",
    );
  if (!response.body) throw new Error("The desktop response was empty.");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let result: OperationResult | undefined;
  const consume = (line: string) => {
    const frame = operationFrameSchema.parse(JSON.parse(line));
    if (frame.kind === "event" || frame.kind === "image") onEvent(frame);
    else if (frame.kind === "error") throw new Error(frame.message);
    else result = frame;
  };
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += chunk.value;
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (line.trim()) consume(line);
      }
    }
    if (buffer.trim()) consume(buffer);
    if (!result)
      throw new Error("The desktop response ended without a confirmed result.");
    return result;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

export async function responseError(response: Response, fallback: string) {
  const body: unknown = await response.json().catch(() => null);
  const error = z.object({ error: z.string() }).safeParse(body);
  return new Error(error.success ? error.data.error : fallback);
}
