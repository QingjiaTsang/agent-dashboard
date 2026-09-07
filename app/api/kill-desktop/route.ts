import { eventContextSchema } from "@/lib/events/schema";
import { EventRecorder, OperationTrace } from "@/lib/events/recorder";
import { operationResponse } from "@/lib/server/operation-response";
import { z } from "zod";
import { killDesktop } from "@/lib/e2b/utils";
import { ConfigurationError, requireLiveServices } from "@/lib/server/config";
import {
  DesktopTokenError,
  readDesktopToken,
  assertDesktopSession,
} from "@/lib/server/desktop-token";

export async function POST(request: Request) {
  try {
    requireLiveServices();
    const body = z
      .object({ token: z.string(), context: eventContextSchema })
      .safeParse(await request.json().catch(() => null));
    if (!body.success)
      return Response.json(
        { error: "Invalid desktop request." },
        { status: 400 },
      );
    const lease = readDesktopToken(body.data.token, "cleanup");
    assertDesktopSession(lease, body.data.context.sessionId);
    return operationResponse(async (emit) => {
      await killDesktop(
        lease.id,
        new OperationTrace(
          new EventRecorder(body.data.context, emit, lease.id),
        ),
      );
      return { kind: "ended", data: { stopped: true } };
    });
  } catch (error) {
    if (error instanceof ConfigurationError)
      return Response.json({ error: error.message }, { status: 503 });
    if (error instanceof DesktopTokenError)
      return Response.json({ error: error.message }, { status: 410 });
    return Response.json(
      {
        error:
          "Desktop cleanup could not be confirmed. It will still expire at its timeout.",
      },
      { status: 502 },
    );
  }
}
