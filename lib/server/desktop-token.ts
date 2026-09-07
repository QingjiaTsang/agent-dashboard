import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getE2BKey } from "./config";

export class DesktopTokenError extends Error {}
export type DesktopLease = { id: string; expiresAt: number };
function signature(payload: string) {
  return createHmac("sha256", getE2BKey())
    .update(`agent-desktop:${payload}`)
    .digest("base64url");
}
export function createDesktopToken(id: string) {
  const payload = `${id}.${Date.now() + 300_000}`;
  return `${payload}.${signature(payload)}`;
}
export function readDesktopToken(
  token: string,
  purpose: "operate" | "cleanup" = "operate",
): DesktopLease {
  const [id, expiry, signed, extra] = token.split(".");
  if (!id || !expiry || !signed || extra || !Number.isFinite(Number(expiry))) {
    throw new DesktopTokenError(
      "Invalid desktop connection. Start a new desktop.",
    );
  }
  const expected = Buffer.from(signature(`${id}.${expiry}`));
  const received = Buffer.from(signed);
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    throw new DesktopTokenError(
      "Invalid desktop connection. Start a new desktop.",
    );
  }
  if (purpose === "operate" && Date.now() >= Number(expiry)) {
    throw new DesktopTokenError(
      "This desktop connection expired. Start a new desktop; its browser state will be new.",
    );
  }
  return { id, expiresAt: Number(expiry) };
}
