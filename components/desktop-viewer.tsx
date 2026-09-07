"use client";
import { useState } from "react";

export function DesktopViewer({ streamUrl }: { streamUrl: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="relative h-full min-h-48 w-full bg-zinc-950">
      {!loaded && (
        <p
          role="status"
          className="absolute inset-x-0 top-4 text-center text-sm text-zinc-300"
        >
          Loading desktop viewer…
        </p>
      )}
      <iframe
        title="Remote desktop"
        src={streamUrl}
        onLoad={() => setLoaded(true)}
        className="h-full min-h-48 w-full border-0"
        allow="autoplay"
      />
    </div>
  );
}
