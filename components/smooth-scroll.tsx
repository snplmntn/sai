"use client";

import { useEffect } from "react";
import { startSmoothScroll } from "@/lib/scroll";

// Mounts the page's smooth-scroll engine once. Renders nothing.
export function SmoothScroll() {
  useEffect(() => startSmoothScroll(), []);
  return null;
}
