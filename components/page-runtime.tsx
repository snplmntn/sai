"use client";

import { useEffect } from "react";
import { startSmoothScroll } from "@/lib/scroll";
import { startSfx } from "@/lib/sfx";

// Starts the page-wide engines once: smooth scrolling and sound. Renders nothing.
export function PageRuntime() {
  useEffect(() => {
    const stopScroll = startSmoothScroll();
    const stopSfx = startSfx();
    return () => {
      stopScroll();
      stopSfx();
    };
  }, []);
  return null;
}
