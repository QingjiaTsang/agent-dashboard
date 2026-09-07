import "server-only";
import { z } from "zod";
import type { DesktopLease } from "@/lib/server/desktop-token";
import { anthropic } from "@ai-sdk/anthropic";
import { setTimeout as delay } from "node:timers/promises";
import { getDesktop, resolution } from "./utils";

export type ComputerResult =
  | { type: "image"; data: string }
  | { type: "text"; text: string };
export type BashResult = { stdout: string; stderr: string; exitCode: number };
export class ToolActionError extends Error {}

function point(coordinate: [number, number] | undefined): [number, number] {
  if (
    !coordinate ||
    !coordinate.every(Number.isInteger) ||
    coordinate[0] < 0 ||
    coordinate[0] >= resolution.x ||
    coordinate[1] < 0 ||
    coordinate[1] >= resolution.y
  ) {
    throw new Error("A valid screen coordinate is required.");
  }
  return coordinate;
}

export const computerTool = (lease: DesktopLease) =>
  anthropic.tools.computer_20251124<ComputerResult>({
    displayWidthPx: resolution.x,
    displayHeightPx: resolution.y,
    displayNumber: 1,
    enableZoom: false,
    execute: async (input, { abortSignal }) => {
      abortSignal?.throwIfAborted();
      const desktop = await getDesktop(lease);
      const {
        action,
        coordinate,
        text,
        duration,
        scroll_direction,
        scroll_amount,
        start_coordinate,
      } = input;
      try {
        switch (action) {
          case "screenshot": {
            const image = await desktop.screenshot();
            abortSignal?.throwIfAborted();
            return {
              type: "image",
              data: Buffer.from(image).toString("base64"),
            };
          }
          case "cursor_position": {
            const position = await desktop.getCursorPosition();
            abortSignal?.throwIfAborted();
            return {
              type: "text",
              text: `Cursor at (${position.x}, ${position.y})`,
            };
          }
          case "mouse_move":
            await desktop.moveMouse(...point(coordinate));
            break;
          case "left_click":
          case "right_click":
          case "double_click":
          case "middle_click":
          case "triple_click": {
            if (coordinate) await desktop.moveMouse(...point(coordinate));
            if (action === "left_click") await desktop.leftClick();
            if (action === "right_click") await desktop.rightClick();
            if (action === "double_click") await desktop.doubleClick();
            if (action === "middle_click") await desktop.middleClick();
            if (action === "triple_click")
              await desktop.commands.run(
                "xdotool click --repeat 3 --delay 100 1",
              );
            break;
          }
          case "left_mouse_down":
            await desktop.mousePress("left");
            break;
          case "left_mouse_up":
            await desktop.mouseRelease("left");
            break;
          case "type": {
            if (!text) throw new Error("Text is required.");
            await desktop.write(text);
            break;
          }
          case "key": {
            if (!text) throw new Error("Key is required.");
            await desktop.press(text === "Return" ? "enter" : text);
            break;
          }
          case "wait": {
            if (
              duration === undefined ||
              !Number.isFinite(duration) ||
              duration < 0
            )
              throw new Error("Duration is required.");
            await delay(Math.min(duration, 2) * 1000, undefined, {
              signal: abortSignal,
            });
            break;
          }
          case "hold_key": {
            if (
              !text ||
              !/^[a-zA-Z0-9_+]+$/.test(text) ||
              duration === undefined ||
              !Number.isFinite(duration) ||
              duration < 0
            )
              throw new Error("Key and duration are required.");
            await desktop.commands.run(`xdotool keydown '${text}'`);
            try {
              await delay(Math.min(duration, 2) * 1000, undefined, {
                signal: abortSignal,
              });
            } finally {
              await desktop.commands.run(`xdotool keyup '${text}'`);
            }
            break;
          }
          case "scroll": {
            if (
              !scroll_direction ||
              !Number.isInteger(scroll_amount) ||
              !scroll_amount ||
              scroll_amount < 1 ||
              scroll_amount > 100
            )
              throw new Error("Scroll direction and amount are required.");
            if (coordinate) await desktop.moveMouse(...point(coordinate));
            if (scroll_direction === "up" || scroll_direction === "down")
              await desktop.scroll(scroll_direction, scroll_amount);
            else
              await desktop.commands.run(
                `xdotool click --repeat ${scroll_amount} --delay 100 ${scroll_direction === "left" ? 6 : 7}`,
              );
            break;
          }
          case "left_click_drag": {
            const start = start_coordinate
              ? point(start_coordinate)
              : await desktop
                  .getCursorPosition()
                  .then(({ x, y }): [number, number] => [x, y]);
            await desktop.drag(start, point(coordinate));
            break;
          }
          case "zoom":
            throw new Error("Zoom is disabled for this integration.");
        }
        abortSignal?.throwIfAborted();
        return { type: "text", text: `${action} completed.` };
      } catch {
        throw new ToolActionError(
          `${action} failed or was interrupted. Its remote outcome may be unknown; review the desktop before retrying.`,
        );
      }
    },
    toModelOutput: ({ output }) =>
      output.type === "image"
        ? {
            type: "content",
            value: [
              {
                type: "file",
                data: { type: "data", data: output.data },
                mediaType: "image/png",
              },
            ],
          }
        : { type: "text", value: output.text },
  });

export const bashTool = (lease: DesktopLease) =>
  anthropic.tools.bash_20250124<BashResult>({
    execute: async ({ command, restart }, { abortSignal }) => {
      abortSignal?.throwIfAborted();
      if (restart || !command?.trim())
        throw new Error(
          "Provide a command; persistent shell restarts are not supported.",
        );
      const desktop = await getDesktop(lease);
      try {
        const result = await desktop.commands.run(command, {
          timeoutMs: 60_000,
        });
        abortSignal?.throwIfAborted();
        if (result.exitCode !== 0) throw new Error("Command failed.");
        return {
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
        };
      } catch {
        throw new ToolActionError(
          "Bash failed or was interrupted. Review the desktop before retrying the command.",
        );
      }
    },
    toModelOutput: ({ output }) => ({
      type: "text",
      value:
        output.stdout + (output.stderr ? `\n${output.stderr}` : "") ||
        "Command completed with no output.",
    }),
  });

export function createTools(lease: DesktopLease) {
  return {
    computer: {
      ...computerTool(lease),
      outputSchema: z.discriminatedUnion("type", [
        z.object({ type: z.literal("image"), data: z.string() }),
        z.object({ type: z.literal("text"), text: z.string() }),
      ]),
    },
    bash: {
      ...bashTool(lease),
      outputSchema: z.object({
        stdout: z.string(),
        stderr: z.string(),
        exitCode: z.number().int(),
      }),
    },
  };
}
