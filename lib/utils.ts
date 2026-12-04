import { scrollToTarget } from "@/lib/scroll";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Height of the fixed navbar (components/navbar.tsx, h-16).
export const NAV_HEIGHT = 64;

// Smooth scroll to an anchor, landing just below the fixed navbar.
export const smoothScrollTo = (
  e: React.MouseEvent<HTMLAnchorElement>,
  href: string,
) => {
  const elem = document.getElementById(href.replace("#", ""));
  if (!elem) return;
  e.preventDefault();
  void scrollToTarget(elem);
  history.replaceState(null, "", href);
};
