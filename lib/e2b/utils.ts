import "server-only";
import { recordVm, type OperationTrace } from "@/lib/events/recorder";
import { Sandbox } from "@e2b/desktop";
import {
  DesktopTokenError,
  type DesktopLease,
} from "@/lib/server/desktop-token";
import { getE2BKey, requireLiveServices } from "@/lib/server/config";

export const resolution = { x: 1024, y: 768 };

export async function getDesktop(lease: DesktopLease, trace?: OperationTrace) {
  requireLiveServices();
  const timeoutMs = lease.expiresAt - Date.now();
  if (timeoutMs <= 0)
    throw new DesktopTokenError("This desktop expired. Start a new desktop.");
  const desktop = await recordVm(
    trace,
    { type: "desktop", payload: { action: "connect" } },
    () =>
      Sandbox.connect(lease.id, {
        apiKey: getE2BKey(),
        timeoutMs,
      }),
  );
  if (
    !(await recordVm(
      trace,
      { type: "desktop", payload: { action: "check_running" } },
      () => desktop.isRunning(),
    ))
  ) {
    throw new Error(
      "The desktop has ended. Start a new desktop before retrying.",
    );
  }
  return desktop;
}

export async function createDesktop(trace?: OperationTrace) {
  requireLiveServices();
  const desktop = await recordVm(
    trace,
    { type: "desktop", payload: { action: "create" } },
    async () => {
      const created = await Sandbox.create({
        apiKey: getE2BKey(),
        resolution: [resolution.x, resolution.y],
        timeoutMs: 300_000,
      });
      trace?.recorder.setSandbox(created.sandboxId);
      return created;
    },
  );
  try {
    await recordVm(
      trace,
      { type: "desktop", payload: { action: "start_stream" } },
      () => desktop.stream.start(),
    );
    return desktop;
  } catch {
    await recordVm(
      trace,
      { type: "desktop", payload: { action: "terminate" } },
      () => desktop.kill(),
    ).catch(() => undefined);
    throw new Error("The desktop stream could not start. Please retry.");
  }
}

export async function killDesktop(id: string, trace?: OperationTrace) {
  requireLiveServices();
  await recordVm(
    trace,
    { type: "desktop", payload: { action: "terminate" } },
    () => Sandbox.kill(id, { apiKey: getE2BKey() }),
  );
}

export function getExistingStreamUrl(desktop: Pick<Sandbox, "getHost">) {
  // Desktop 2.3.3 does not populate stream.getUrl() on Sandbox.connect().
  // New desktops use the SDK's default noVNC port and interactive scale mode.
  const url = new URL(`https://${desktop.getHost(6080)}/vnc.html`);
  url.searchParams.set("autoconnect", "true");
  url.searchParams.set("resize", "scale");
  return url.toString();
}
