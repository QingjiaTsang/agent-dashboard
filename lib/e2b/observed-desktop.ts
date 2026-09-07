import "server-only";
import type { Sandbox } from "@e2b/desktop";
import { z } from "zod";
import {
  CommandFailure,
  recordVm,
  type OperationTrace,
} from "@/lib/events/recorder";

const commandResult = z.object({
  stdout: z.string(),
  stderr: z.string(),
  exitCode: z.number().int(),
});

export function observeDesktop(desktop: Sandbox, trace?: OperationTrace) {
  const click = (button: string, execute: () => Promise<void>) =>
    recordVm(trace, { type: "click", payload: { button } }, execute);
  return {
    screenshot: () =>
      recordVm(
        trace,
        { type: "screenshot", payload: {} },
        async () => {
          const data = Buffer.from(await desktop.screenshot()).toString(
            "base64",
          );
          return { data, imageId: trace?.recorder.image(data) };
        },
        (image) => ({
          type: "screenshot",
          payload: { imageId: image.imageId },
        }),
      ),
    getCursorPosition: () =>
      recordVm(
        trace,
        { type: "pointer", payload: { action: "position" } },
        () => desktop.getCursorPosition(),
        ({ x, y }) => ({
          type: "pointer",
          payload: { action: "position", coordinate: [x, y] },
        }),
      ),
    moveMouse: (x: number, y: number) =>
      recordVm(
        trace,
        { type: "pointer", payload: { action: "move", coordinate: [x, y] } },
        () => desktop.moveMouse(x, y),
      ),
    leftClick: () => click("left", () => desktop.leftClick()),
    rightClick: () => click("right", () => desktop.rightClick()),
    middleClick: () => click("middle", () => desktop.middleClick()),
    doubleClick: () => click("double", () => desktop.doubleClick()),
    mousePress: (button: "left") =>
      recordVm(trace, { type: "pointer", payload: { action: "down" } }, () =>
        desktop.mousePress(button),
      ),
    mouseRelease: (button: "left") =>
      recordVm(trace, { type: "pointer", payload: { action: "up" } }, () =>
        desktop.mouseRelease(button),
      ),
    write: (text: string) =>
      recordVm(trace, { type: "type", payload: { text } }, () =>
        desktop.write(text),
      ),
    press: (key: string) =>
      recordVm(trace, { type: "key", payload: { key } }, () =>
        desktop.press(key),
      ),
    scroll: (direction: "up" | "down", amount: number) =>
      recordVm(trace, { type: "scroll", payload: { direction, amount } }, () =>
        desktop.scroll(direction, amount),
      ),
    drag: (start: [number, number], coordinate: [number, number]) =>
      recordVm(
        trace,
        { type: "pointer", payload: { action: "drag", start, coordinate } },
        () => desktop.drag(start, coordinate),
      ),
    commands: {
      run: (command: string, options?: { timeoutMs?: number }) =>
        recordVm(
          trace,
          { type: "bash", payload: { command } },
          async () => {
            try {
              const result = await desktop.commands.run(command, options);
              if (result.exitCode !== 0)
                throw new CommandFailure({
                  type: "bash",
                  payload: { command, ...commandResult.parse(result) },
                });
              return result;
            } catch (error) {
              // E2B CommandExitError carries the command result, separate from service errors.
              const output = commandResult.safeParse(error);
              if (output.success && output.data.exitCode !== 0)
                throw new CommandFailure({
                  type: "bash",
                  payload: { command, ...output.data },
                });
              throw error;
            }
          },
          (result) => ({
            type: "bash",
            payload: {
              command,
              stdout: result.stdout,
              stderr: result.stderr,
              exitCode: result.exitCode,
            },
          }),
        ),
    },
  };
}
