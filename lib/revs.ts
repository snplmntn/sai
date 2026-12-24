// The shared rev count in the browser. A rev shows at once and is sent a moment later, with any
// others made meanwhile; the server's answer brings everyone else's. The count is null, and so
// hidden, until the server has given a real one, and again if it stops answering.

import { useSyncExternalStore } from "react";

const MAX_BATCH = 20; // the most app/api/revs accepts at once
const WAIT_MS = 500;

let total: number | null = null;
let unsent = 0;
let sending = false;
let sent = false; // once revs have gone out, a late first load is out of date
let loading = false;
let timer = 0;
const listeners = new Set<() => void>();

function show(next: number | null) {
  total = next;
  listeners.forEach((fn) => fn());
}

async function ask(init?: RequestInit): Promise<number> {
  const res = await fetch("/api/revs", init);
  if (!res.ok) throw new Error(`rev count: ${res.status}`);
  return ((await res.json()) as { total: number }).total;
}

function load() {
  if (loading) return;
  loading = true;
  ask().then(
    (n) => void (sent || show(n + unsent)),
    () => {}, // stays hidden
  );
  document.addEventListener("visibilitychange", () => document.hidden && void flush());
}

async function flush() {
  window.clearTimeout(timer);
  timer = 0;
  if (sending || !unsent) return;
  const n = Math.min(unsent, MAX_BATCH);
  unsent -= n;
  sending = sent = true;
  try {
    show((await ask({ method: "POST", body: JSON.stringify({ n }), keepalive: true })) + unsent);
  } catch {
    show(null);
  }
  sending = false;
  if (unsent) timer ||= window.setTimeout(flush, WAIT_MS);
}

export function addRev(): void {
  unsent++;
  if (total !== null) show(total + 1);
  timer ||= window.setTimeout(flush, WAIT_MS);
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  load();
  return () => void listeners.delete(fn);
}
export const useRevTotal = () => useSyncExternalStore(subscribe, () => total, () => null);
