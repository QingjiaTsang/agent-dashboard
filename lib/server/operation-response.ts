import "server-only";
import type { OperationResult } from "@/lib/desktop";
import type { EventSink, EventUpdate } from "@/lib/events/schema";

export function operationResponse(
  execute: (emit: EventSink) => Promise<OperationResult>,
) {
  const encoder = new TextEncoder();
  let closed = false;
  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        const write = (
          frame:
            | EventUpdate
            | OperationResult
            | { kind: "error"; message: string },
        ) => {
          if (!closed)
            controller.enqueue(encoder.encode(JSON.stringify(frame) + "\n"));
        };
        try {
          write(await execute(write));
        } catch {
          write({
            kind: "error",
            message:
              "The desktop operation failed or was interrupted. Cleanup may be incomplete; please retry.",
          });
        } finally {
          if (!closed) {
            closed = true;
            controller.close();
          }
        }
      },
      cancel() {
        closed = true;
      },
    }),
    {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
      },
    },
  );
}
