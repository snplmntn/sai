"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { play } from "@/lib/sfx";
import { cn } from "@/lib/utils";

// The icon and label follow the `dark` class through CSS rather than React state, so the
// server render matches the client and the right icon shows from the first paint.
export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      data-own-sound
      onClick={() => {
        play("switch");
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      }}
      className={cn("flex size-11 items-center justify-center", className)}
    >
      <Moon className="size-5 dark:hidden" aria-hidden />
      <Sun className="hidden size-5 dark:block" aria-hidden />
      <span className="sr-only dark:hidden">Switch to dark theme</span>
      <span className="sr-only hidden dark:inline">Switch to light theme</span>
    </button>
  );
}
