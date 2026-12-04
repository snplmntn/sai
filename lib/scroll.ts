import Lenis from "lenis";
import { whoosh } from "@/lib/sfx";

// One smooth-scroll engine for the whole page. Wheel and trackpad glide (Lenis); touch stays
// native. Every jump (nav links, in-page # links, SAI) goes through scrollToTarget, which takes
// longer the farther it travels so the 3D scenes play on the way past.

export const NAV_OFFSET = 72; // keep in sync with html scroll-padding-top in globals.css

let lenis: Lenis | null = null;
let stopWhoosh = () => {};

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ~1s for a short hop, +0.3s per 1000px, capped at 5s. Top → Projects (~10,600px) ≈ 4.2s.
const rideSeconds = (distance: number) => Math.min(5, 1 + (0.3 * distance) / 1000);

export function startSmoothScroll(): () => void {
  if (reducedMotion()) return () => {};
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
  let raf = requestAnimationFrame(function loop(t) {
    lenis?.raf(t);
    raf = requestAnimationFrame(loop);
  });
  // Touch, pointer or key input cancels a ride in progress (wheel input already takes over).
  const cancel = () => {
    stopWhoosh();
    if (lenis?.isScrolling === "smooth") lenis.scrollTo(window.scrollY, { immediate: true, force: true });
  };
  const opts = { passive: true } as const;
  window.addEventListener("touchstart", cancel, opts);
  window.addEventListener("keydown", cancel);
  window.addEventListener("wheel", stopWhoosh, opts); // Lenis hands the wheel back on its own
  // In-page # links anywhere on the page ride the same scroll, unless their own handler took over.
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
    const id = a?.getAttribute("href")?.slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!a || !el) return;
    e.preventDefault();
    void scrollToTarget(el, { fast: a.hasAttribute("data-scroll-fast") });
    history.replaceState(null, "", `#${id}`);
  };
  document.addEventListener("click", onClick);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("touchstart", cancel);
    window.removeEventListener("keydown", cancel);
    window.removeEventListener("wheel", stopWhoosh);
    document.removeEventListener("click", onClick);
    lenis?.destroy();
    lenis = null;
  };
}

// Resolves when the scroll arrives (or is cancelled), so callers can act on landing.
export function scrollToTarget(
  el: Element,
  { block = "start", fast = false }: { block?: "start" | "center"; fast?: boolean } = {},
): Promise<void> {
  const rect = el.getBoundingClientRect();
  const top =
    block === "center"
      ? window.scrollY + rect.top - (window.innerHeight - rect.height) / 2
      : window.scrollY + rect.top - NAV_OFFSET;
  if (!lenis) {
    window.scrollTo({ top, behavior: "instant" });
    return Promise.resolve();
  }
  const distance = Math.abs(top - window.scrollY);
  const duration = fast ? 0.7 : rideSeconds(distance);
  stopWhoosh();
  stopWhoosh = distance > 40 ? whoosh(duration) : () => {};
  return new Promise((resolve) => {
    lenis!.scrollTo(top, { duration, easing: easeInOutCubic, force: true, onComplete: () => resolve() });
    window.setTimeout(resolve, duration * 1000 + 200); // also settle if a cancel skips onComplete
  });
}
