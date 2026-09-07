import { expect, it } from "vitest";
import { createServer } from "node:http";
import { once } from "node:events";
import { Sandbox } from "@e2b/desktop";
import { getExistingStreamUrl } from "@/lib/e2b/utils";

it("the installed E2B SDK sends the requested remaining timeout to a loopback server", async () => {
  let receivedPath: string | undefined;
  let receivedBody: unknown;
  const server = createServer(async (request, response) => {
    receivedPath = request.url;
    let body = "";
    for await (const chunk of request) body += String(chunk);
    receivedBody = JSON.parse(body);
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({
        sandboxID: "test-desktop",
        envdVersion: "0.4.0",
        envdAccessToken: "fake-token",
      }),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Missing loopback test port.");
    const desktop = await Sandbox.connect("test-desktop", {
      apiKey: "fake-key",
      apiUrl: `http://127.0.0.1:${address.port}`,
      timeoutMs: 60_000,
      requestTimeoutMs: 3_000,
    });
    expect(() => desktop.stream.getUrl()).toThrow("Server is not running");
    const viewer = new URL(getExistingStreamUrl(desktop));
    expect(viewer.protocol).toBe("https:");
    expect(viewer.host).toBe(desktop.getHost(6080));
    expect(viewer.pathname).toBe("/vnc.html");
    expect(viewer.searchParams.get("autoconnect")).toBe("true");
    expect(viewer.searchParams.get("resize")).toBe("scale");
    expect(viewer.searchParams.has("view_only")).toBe(false);
    expect(receivedPath).toBe("/sandboxes/test-desktop/connect");
    expect(receivedBody).toMatchObject({ timeout: 60 });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}, 10_000);
