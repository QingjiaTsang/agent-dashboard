import type { anthropic } from "@ai-sdk/anthropic";
import type { EventDetails } from "@/lib/events/schema";

type ComputerInput = Parameters<
  NonNullable<ReturnType<typeof anthropic.tools.computer_20251124>["execute"]>
>[0];
export function computerEventDetails(input: ComputerInput): EventDetails {
  switch (input.action) {
    case "screenshot":
      return { type: "screenshot", payload: {} };
    case "left_click":
    case "right_click":
    case "middle_click":
    case "double_click":
    case "triple_click":
      return {
        type: "click",
        payload: { button: input.action, coordinate: input.coordinate },
      };
    case "type":
      return { type: "type", payload: { text: input.text } };
    case "key":
    case "hold_key":
      return {
        type: "key",
        payload: { key: input.text, duration: input.duration },
      };
    case "scroll":
      return {
        type: "scroll",
        payload: {
          direction: input.scroll_direction,
          amount: input.scroll_amount,
          coordinate: input.coordinate,
        },
      };
    case "wait":
      return { type: "wait", payload: { seconds: input.duration } };
    case "cursor_position":
      return { type: "pointer", payload: { action: "position" } };
    case "mouse_move":
      return {
        type: "pointer",
        payload: { action: "move", coordinate: input.coordinate },
      };
    case "left_mouse_down":
      return { type: "pointer", payload: { action: "down" } };
    case "left_mouse_up":
      return { type: "pointer", payload: { action: "up" } };
    case "left_click_drag":
      return {
        type: "pointer",
        payload: {
          action: "drag",
          coordinate: input.coordinate,
          start: input.start_coordinate,
        },
      };
    case "zoom":
      return {
        type: "invalid_tool",
        payload: { toolName: "computer", input: JSON.stringify(input) },
      };
  }
}
