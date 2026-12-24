"use client";

import { useRevTotal } from "@/lib/revs";

// " · 4,218 revs", closing a hint line; nothing until the shared count has loaded.
export function RevCount() {
  const total = useRevTotal();
  if (total === null) return null;
  return <span className="tabular-nums"> · {total.toLocaleString("en-US")} {total === 1 ? "rev" : "revs"}</span>;
}
