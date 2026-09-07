import { z } from "zod";
import type { AgentUIMessage } from "@/lib/ai/types";
import { messageMetadataSchema, type ImageResource } from "@/lib/events/schema";

// Version 1's saved action shape matches the installed computer_20251124 schema.
const coordinate = z.tuple([z.number().int(), z.number().int()]);
const computerInput = z.object({
  action: z.enum([
    "key",
    "hold_key",
    "type",
    "cursor_position",
    "mouse_move",
    "left_mouse_down",
    "left_mouse_up",
    "left_click",
    "left_click_drag",
    "right_click",
    "middle_click",
    "double_click",
    "triple_click",
    "scroll",
    "wait",
    "screenshot",
    "zoom",
  ]),
  coordinate: coordinate.optional(),
  duration: z.number().optional(),
  region: z
    .tuple([
      z.number().int(),
      z.number().int(),
      z.number().int(),
      z.number().int(),
    ])
    .optional(),
  scroll_amount: z.number().optional(),
  scroll_direction: z.enum(["up", "down", "left", "right"]).optional(),
  start_coordinate: coordinate.optional(),
  text: z.string().optional(),
});
const bashInput = z.object({
  command: z.string(),
  restart: z.boolean().optional(),
});
const savedImage = z.object({
  type: z.literal("image"),
  imageId: z.string().min(1),
});
const computerOutput = z.discriminatedUnion("type", [
  savedImage,
  z.object({
    type: z.literal("text"),
    text: z.string(),
    coordinate: coordinate.optional(),
  }),
]);
const bashOutput = z.object({
  stdout: z.string(),
  stderr: z.string(),
  exitCode: z.number().int(),
});
const toolBase = {
  toolCallId: z.string().min(1),
  input: z.unknown().optional(),
  rawInput: z.unknown().optional(),
  state: z.enum([
    "input-streaming",
    "input-available",
    "output-available",
    "output-error",
  ]),
  errorText: z.string().optional(),
};
const savedPart = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("text"),
    text: z.string(),
    state: z.enum(["streaming", "done"]).optional(),
  }),
  z.object({ type: z.literal("step-start") }),
  z.object({
    type: z.literal("tool-computer"),
    ...toolBase,
    output: computerOutput.optional(),
  }),
  z.object({
    type: z.literal("tool-bash"),
    ...toolBase,
    output: bashOutput.optional(),
  }),
]);
export const savedMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["user", "assistant", "system"]),
  metadata: messageMetadataSchema.optional(),
  parts: z.array(savedPart),
});
export type SavedMessage = z.infer<typeof savedMessageSchema>;

type Images = Record<string, ImageResource>;
function requireImage(
  images: Images,
  imageId: string,
  sessionId: string,
  runId: string | undefined,
) {
  const image = images[imageId];
  if (!image || image.sessionId !== sessionId || image.runId !== runId)
    throw new Error(
      "A screenshot reference is missing or belongs to another task. History was not saved.",
    );
  return image;
}

export function saveMessages(
  messages: AgentUIMessage[],
  sessionId: string,
  images: Images,
): SavedMessage[] {
  return messages.map((message) => {
    const saved = savedMessageSchema.parse(message);
    if (saved.metadata && saved.metadata.sessionId !== sessionId)
      throw new Error("Message ownership does not match its session.");
    for (const part of saved.parts)
      if (part.type === "tool-computer" && part.output?.type === "image")
        requireImage(
          images,
          part.output.imageId,
          sessionId,
          saved.metadata?.runId,
        );
    return saved;
  });
}

export function restoreMessages(
  messages: SavedMessage[],
  sessionId: string,
  images: Images,
): AgentUIMessage[] {
  return messages.map((message) => {
    if (message.metadata && message.metadata.sessionId !== sessionId)
      throw new Error("Saved message ownership is invalid.");
    return {
      ...message,
      parts: message.parts.map((part): AgentUIMessage["parts"][number] => {
        if (part.type === "text") return { ...part, state: "done" };
        if (part.type === "step-start") return part;
        const errorText =
          part.state === "output-error"
            ? (part.errorText ?? "The tool failed.")
            : "This tool was interrupted before this history was restored. Its remote outcome is unknown.";
        if (part.type === "tool-computer") {
          if (part.state !== "output-available") {
            const input = computerInput.safeParse(part.input);
            return {
              type: part.type,
              toolCallId: part.toolCallId,
              state: "output-error",
              input: input.success ? input.data : undefined,
              rawInput: part.rawInput ?? part.input,
              errorText,
            };
          }
          const input = computerInput.parse(part.input);
          const output = computerOutput.parse(part.output);
          if (output.type === "image") {
            requireImage(
              images,
              output.imageId,
              sessionId,
              message.metadata?.runId,
            );
            return {
              type: part.type,
              toolCallId: part.toolCallId,
              state: "output-available",
              input,
              output: { ...output, data: "" },
            };
          }
          return {
            type: part.type,
            toolCallId: part.toolCallId,
            state: "output-available",
            input,
            output,
          };
        }
        if (part.state !== "output-available") {
          const input = bashInput.safeParse(part.input);
          return {
            type: part.type,
            toolCallId: part.toolCallId,
            state: "output-error",
            input: input.success ? input.data : undefined,
            rawInput: part.rawInput ?? part.input,
            errorText,
          };
        }
        return {
          type: part.type,
          toolCallId: part.toolCallId,
          state: "output-available",
          input: bashInput.parse(part.input),
          output: bashOutput.parse(part.output),
        };
      }),
    };
  });
}

export function messagesForModel(
  messages: AgentUIMessage[],
  sessionId: string,
  images: Images,
): AgentUIMessage[] {
  return messages.map((message) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (
        part.type !== "tool-computer" ||
        part.state !== "output-available" ||
        part.output.type !== "image"
      )
        return part;
      const imageId = part.output.imageId;
      if (!imageId)
        throw new Error(
          "A screenshot reference is missing; this task cannot safely reuse its history.",
        );
      const image = requireImage(
        images,
        imageId,
        sessionId,
        message.metadata?.runId,
      );
      return { ...part, output: { ...part.output, data: image.data } };
    }),
  }));
}
