import type { InferUITools, UIMessage } from "ai";
import type { createTools } from "@/lib/e2b/tool";

export type AgentUIMessage = UIMessage<
  unknown,
  never,
  InferUITools<ReturnType<typeof createTools>>
>;
