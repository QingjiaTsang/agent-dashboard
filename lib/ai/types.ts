import type { AgentEvent, ImageResource } from "@/lib/events/schema";
import type { InferUITools, UIMessage } from "ai";
import type { createTools } from "@/lib/e2b/tool";

export type AgentUIMessage = UIMessage<
  { sessionId: string; runId: string },
  { event: AgentEvent; image: ImageResource },
  InferUITools<ReturnType<typeof createTools>>
>;
