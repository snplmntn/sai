"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";
import { isMuted, setMuted, subscribe } from "@/lib/sfx";
import { cn } from "@/lib/utils";

// The nav's speaker button: mutes or unmutes every sound on the page (lib/sfx.ts).
export function SoundToggle({ className }: { className?: string }) {
  const muted = useSyncExternalStore(subscribe, isMuted, () => false);

  return (
    <button
      type="button"
      onClick={() => setMuted(!muted)}
      aria-pressed={!muted}
      className={cn("flex size-11 items-center justify-center", className)}
    >
      {muted ? <VolumeX className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
      <span className="sr-only">Sound</span>
    </button>
  );
}
