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
        className="max-h-40 min-h-16 w-full resize-y bg-transparent px-2 py-1 text-sm outline-none"
        value={input}
        placeholder="Ask the agent to do something…"
        onChange={handleInputChange}
        onKeyDown={(event) => {
          if (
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
        <span className="text-[10px] text-zinc-400">
          Enter to send · Shift + Enter for a new line
        </span>
        {busy ? (
          <button
            type="button"
            aria-label="Stop task"
            onClick={stop}
            disabled={stopping}
            className="rounded-lg bg-zinc-900 p-2 text-white disabled:opacity-50"
          >
            <Square className="size-4" />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="Send task"
            disabled={blocked || !input.trim()}
            className="rounded-lg bg-zinc-900 p-2 text-white disabled:opacity-30"
          >
            <ArrowUp className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
