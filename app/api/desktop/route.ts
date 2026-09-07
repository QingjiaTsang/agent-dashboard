import { EventRecorder, OperationTrace } from "@/lib/events/recorder";
import { operationResponse } from "@/lib/server/operation-response";
import { desktopRequestSchema } from "@/lib/desktop";
import {
  createDesktop,
  getDesktop,
  killDesktop,
  getExistingStreamUrl,
} from "@/lib/e2b/utils";
import {
  ConfigurationError,
  getE2BKey,
  getModelConfig,
  requireLiveServices,
} from "@/lib/server/config";
import {
  createDesktopToken,
  DesktopTokenError,
  readDesktopToken,
  assertDesktopSession,
} from "@/lib/server/desktop-token";

export async function POST(request: Request) {
  try {
    requireLiveServices();
    const body = desktopRequestSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success)
      return Response.json(
        { error: "Invalid desktop request." },
        { status: 400 },
      );
    if (body.data.intent === "task") getModelConfig();
    getE2BKey();
    const { token, context } = body.data;
    const lease = token ? readDesktopToken(token) : undefined;
    if (lease) assertDesktopSession(lease, context.sessionId);
    return operationResponse(async (emit) => {
      const recorder = new EventRecorder(context, emit, lease?.id ?? null);
      const trace = new OperationTrace(recorder);
      const expiresAt = lease?.expiresAt ?? Date.now() + 300_000;
      const desktop = lease
        ? await getDesktop(lease, trace)
        : await createDesktop(trace);
      if (request.signal.aborted && !token) {
        await killDesktop(desktop.sandboxId, trace).catch(() => undefined);
        throw new Error("Desktop preparation was cancelled.");
      }
      return {
        kind: "desktop",
        data: {
          id: desktop.sandboxId,
          expiresAt,
          streamUrl: lease
            ? getExistingStreamUrl(desktop)
            : desktop.stream.getUrl(),
          token:
            token ??
            createDesktopToken(desktop.sandboxId, context.sessionId, expiresAt),
        },
      };
    });
  } catch (error) {
    if (error instanceof ConfigurationError)
      return Response.json({ error: error.message }, { status: 503 });
    if (error instanceof DesktopTokenError)
      return Response.json({ error: error.message }, { status: 410 });
    return Response.json(
      {
        error:
          "The desktop could not be prepared or reconnected. Please retry; it may have expired.",
      },
      { status: 502 },
    );
  }
}
