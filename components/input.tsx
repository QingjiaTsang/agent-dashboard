import { ArrowUp, Square } from "lucide-react";

interface InputProps {
  input: string;
  handleInputChange: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  busy: boolean;
  blocked?: boolean;
  stopping: boolean;
  stop: () => void;
}

export function Input({
  input,
  handleInputChange,
  busy,
  blocked = false,
  stopping,
  stop,
}: InputProps) {
  return (
    <div className="rounded-xl border bg-white p-2 shadow-sm focus-within:ring-2 focus-within:ring-orange-200">
      <textarea
        aria-label="Task"
        rows={2}
        className="max-h-40 min-h-16 w-full resize-y bg-transparent px-2 py-1 text-base outline-none md:text-sm compact:resize-none compact:text-base [@media(height<500px)]:h-9 [@media(height<500px)]:min-h-9"
        value={input}
        placeholder="Ask the agent to do something…"
        onChange={handleInputChange}
        onKeyDown={(event) => {
          if (
            (event.currentTarget.ownerDocument.defaultView?.matchMedia?.(
              "(hover: hover) and (pointer: fine)",
            ).matches ?? true) &&
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            if (!stopping) event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[10px] text-zinc-500">
          <span className="touch:hidden">
            Enter to send · Shift + Enter for a new line
          </span>
          <span className="hidden touch:inline">
            Write a task, then tap send
          </span>
        </span>
        {busy ? (
          <button
            type="button"
            aria-label="Stop task"
            onClick={stop}
            disabled={stopping}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white disabled:opacity-50"
          >
            <Square className="size-4" />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send task"
            disabled={blocked || !input.trim()}
            className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white disabled:opacity-30"
          >
            <ArrowUp className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
