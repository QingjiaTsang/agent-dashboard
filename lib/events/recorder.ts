import "server-only";
import type {
  AgentEvent,
  EventContext,
  EventDetails,
  EventSink,
} from "./schema";

export class CommandFailure extends Error {
  constructor(readonly details: Extract<EventDetails, { type: "bash" }>) {
    super("Bash failed. Inspect its output before retrying the command.");
  }
}

export class EventRecorder {
  private sequence = 0;
  private sandboxId: string | null;
  constructor(
    readonly context: EventContext,
    private readonly emit: EventSink,
    sandboxId: string | null = null,
  ) {
    this.sandboxId = sandboxId;
  }
  setSandbox(id: string) {
    this.sandboxId = id;
  }
  invalidTool(toolCallId: string, toolName: string, input: unknown) {
    this.rejectTool(
      {
        type: "invalid_tool",
        payload: { toolName, input: JSON.stringify(input) ?? "" },
      },
      toolCallId,
      "The tool arguments were invalid. No desktop action was executed.",
    );
  }
  rejectTool(details: EventDetails, toolCallId: string, message: string) {
    const identity = {
      ...this.context,
      id: crypto.randomUUID(),
      sandboxId: this.sandboxId,
      timestamp: Date.now(),
      sequence: [this.context.sequence, this.sequence++] satisfies [
        number,
        number,
      ],
      toolCallId,
      parentEventId: null,
    };
    this.emit({
      kind: "event",
      data: {
        ...identity,
        ...details,
        source: "tool",
        phase: "initiated",
        status: "pending",
        startedAt: null,
        endedAt: null,
        duration: null,
        error: null,
      },
    });
    this.emit({
      kind: "event",
      data: {
        ...identity,
        ...details,
        source: "tool",
        phase: "failed",
        status: "error",
        startedAt: null,
        endedAt: null,
        duration: null,
        error: {
          code: "invalid_input",
          message,
        },
      },
    });
  }
  image(data: string) {
    const id = crypto.randomUUID();
    this.emit({
      kind: "image",
      data: {
        id,
        sessionId: this.context.sessionId,
        runId: this.context.runId,
        operationId: this.context.operationId,
        mediaType: "image/png",
        data,
      },
    });
    return id;
  }
  async run<T>(
    details: EventDetails,
    source: "tool" | "vm",
    operation: (trace: OperationTrace) => Promise<T>,
    options: {
      toolCallId?: string;
      parentEventId?: string;
      result?: (value: T) => EventDetails;
    } = {},
  ): Promise<T> {
    const identity = {
      ...this.context,
      id: crypto.randomUUID(),
      sandboxId: this.sandboxId,
      timestamp: Date.now(),
      sequence: [this.context.sequence, this.sequence++] satisfies [
        number,
        number,
      ],
      source,
      toolCallId: options.toolCallId ?? null,
      parentEventId: options.parentEventId ?? null,
    };
    const publish = (event: AgentEvent) =>
      this.emit({ kind: "event", data: event });
    publish({
      ...identity,
      ...details,
      phase: "initiated",
      status: "pending",
      startedAt: null,
      endedAt: null,
      duration: null,
      error: null,
    });
    const startedAt = Date.now();
    const clock = performance.now();
    publish({
      ...identity,
      ...details,
      phase: "executing",
      status: "pending",
      startedAt,
      endedAt: null,
      duration: null,
      error: null,
    });
    try {
      const value = await operation(
        new OperationTrace(this, identity.id, identity.toolCallId),
      );
      publish({
        ...identity,
        sandboxId: this.sandboxId,
        ...(options.result?.(value) ?? details),
        phase: "completed",
        status: "complete",
        startedAt,
        endedAt: Date.now(),
        duration: Math.max(0, performance.now() - clock),
        error: null,
      });
      return value;
    } catch (error) {
      publish({
        ...identity,
        ...(error instanceof CommandFailure && details.type === "bash"
          ? error.details
          : details),
        phase: "failed",
        status: "error",
        startedAt,
        endedAt: Date.now(),
        duration: Math.max(0, performance.now() - clock),
        error: {
          code: "operation_failed",
          message:
            error instanceof CommandFailure
              ? error.message
              : "Operation failed or was interrupted. Its remote outcome may be unknown.",
        },
      });
      throw error;
    }
  }
}

export class OperationTrace {
  constructor(
    readonly recorder: EventRecorder,
    private readonly parentEventId?: string,
    private readonly toolCallId: string | null = null,
  ) {}
  vm<T>(
    details: EventDetails,
    operation: () => Promise<T>,
    result?: (value: T) => EventDetails,
  ) {
    return this.recorder.run(details, "vm", operation, {
      parentEventId: this.parentEventId,
      toolCallId: this.toolCallId ?? undefined,
      result,
    });
  }
}

export function recordVm<T>(
  trace: OperationTrace | undefined,
  details: EventDetails,
  operation: () => Promise<T>,
  result?: (value: T) => EventDetails,
) {
  return trace ? trace.vm(details, operation, result) : operation();
}
