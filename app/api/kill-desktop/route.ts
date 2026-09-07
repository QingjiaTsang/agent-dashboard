import { z } from "zod";
import { killDesktop } from "@/lib/e2b/utils";
import { ConfigurationError, requireLiveServices } from "@/lib/server/config";
import {
  DesktopTokenError,
  readDesktopToken,
} from "@/lib/server/desktop-token";

export async function POST(request: Request) {
  try {
    requireLiveServices();
    const body = z
      .object({ token: z.string() })
      .safeParse(await request.json().catch(() => null));
    if (!body.success)
      return Response.json(
        { error: "Invalid desktop request." },
        { status: 400 },
      );
    await killDesktop(readDesktopToken(body.data.token, "cleanup").id);
    return Response.json({ stopped: true });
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
