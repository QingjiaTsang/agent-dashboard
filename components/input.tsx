import { ArrowUp, Square } from "lucide-react";
import { Input as ShadcnInput } from "./ui/input";

interface InputProps {
  input: string;
  handleInputChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  busy: boolean;
  stopping: boolean;
  stop: () => void;
}

export function Input({
  input,
  handleInputChange,
  busy,
  stopping,
  stop,
}: InputProps) {
  return (
    <div className="relative w-full">
      <ShadcnInput
        aria-label="Task"
        className="bg-secondary py-6 w-full rounded-xl pr-12"
        value={input}
        placeholder="Tell me what to do..."
        onChange={handleInputChange}
      />
      {busy ? (
        <button
          type="button"
          aria-label="Stop task"
          onClick={stop}
          disabled={stopping}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black p-2 text-white disabled:opacity-50"
        >
          <Square className="h-4 w-4" />
        </button>
      ) : (
        <button
          type="submit"
          aria-label="Send task"
          disabled={!input.trim()}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black p-2 text-white disabled:opacity-50"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
