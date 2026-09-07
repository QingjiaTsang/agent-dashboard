import { desktopRequestSchema } from "@/lib/desktop";
import { createDesktop, getDesktop } from "@/lib/e2b/utils";
import {
  ConfigurationError,
  getModelConfig,
  requireLiveServices,
} from "@/lib/server/config";
import {
  createDesktopToken,
  DesktopTokenError,
  readDesktopToken,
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
    const desktop = body.data.token
      ? await getDesktop(readDesktopToken(body.data.token))
      : await createDesktop();
    if (request.signal.aborted && !body.data.token) {
      await desktop.kill().catch(() => undefined);
      return Response.json(
        { error: "Desktop preparation was cancelled." },
        { status: 499 },
      );
    }
    return Response.json({
      id: desktop.sandboxId,
      streamUrl: desktop.stream.getUrl(),
      token: body.data.token ?? createDesktopToken(desktop.sandboxId),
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
