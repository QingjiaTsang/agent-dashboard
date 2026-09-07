import "server-only";
import { Sandbox } from "@e2b/desktop";
import {
  DesktopTokenError,
  type DesktopLease,
} from "@/lib/server/desktop-token";
import { getE2BKey, requireLiveServices } from "@/lib/server/config";

export const resolution = { x: 1024, y: 768 };

export async function getDesktop(lease: DesktopLease) {
  requireLiveServices();
  const timeoutMs = lease.expiresAt - Date.now();
  if (timeoutMs <= 0)
    throw new DesktopTokenError("This desktop expired. Start a new desktop.");
  const desktop = await Sandbox.connect(lease.id, {
    apiKey: getE2BKey(),
    timeoutMs,
  });
  if (!(await desktop.isRunning())) {
    throw new Error(
      "The desktop has ended. Start a new desktop before retrying.",
    );
  }
  return desktop;
}

export async function createDesktop() {
  requireLiveServices();
  const desktop = await Sandbox.create({
    apiKey: getE2BKey(),
    resolution: [resolution.x, resolution.y],
    timeoutMs: 300_000,
  });
  try {
    await desktop.stream.start();
    return desktop;
  } catch {
    await desktop.kill().catch(() => undefined);
    throw new Error("The desktop stream could not start. Please retry.");
  }
}

export async function killDesktop(id: string) {
  requireLiveServices();
  await Sandbox.kill(id, { apiKey: getE2BKey() });
}
