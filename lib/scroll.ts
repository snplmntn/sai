import Lenis from "lenis";
import { whoosh } from "@/lib/sfx";

// One smooth-scroll engine for the whole page. Wheel and trackpad glide (Lenis); touch stays
// native, and on touch screens the pinned scenes play themselves (see startAutoplay). Every jump (nav links, in-page # links, SAI) goes through scrollToTarget, which takes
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
  const stopAutoplay = matchMedia("(pointer: coarse)").matches ? startAutoplay() : () => {};
  return () => {
    stopAutoplay();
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

// Touch screens: flicking through a 600vh pinned scene is uneven work, so once the page settles
// inside one (after a swipe down, a tap, or a jump that lands there) it plays through on its own,
// at the pace the track's data-autoplay sets: seconds for the whole track. A touch pauses it (the
// cancel in startSmoothScroll); letting go picks it back up; a swipe up leaves it paused. A scene
// that unpins straight into the next one rides on through it.
const RESUME_MS = 900; // quiet time after a touch or a scroll before the ride starts

function startAutoplay(): () => void {
  let startY = 0;
  let armed = false;
  let timer = 0;
  const tracks = () => [...document.querySelectorAll<HTMLElement>("[data-autoplay]")];
  const span = (el: HTMLElement) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    const stage = (el.firstElementChild as HTMLElement | null)?.offsetHeight ?? window.innerHeight;
    return { top, end: top + el.offsetHeight - stage, secs: Number(el.dataset.autoplay) };
  };
  const ride = (from: number) => {
    const el = tracks().find((t) => {
      const { top, end } = span(t);
      return from >= top - 2 && from < end - 2;
    });
    if (!el || !lenis) return;
    const { top, end, secs } = span(el);
    const duration = (secs * (end - from)) / (end - top);
    lenis.scrollTo(end, {
      duration,
      easing: ramp(Math.min(0.15, 0.5 / duration)),
      force: true,
      onComplete: () => {
        // unpinning straight into the next scene: carry on through it
        const next = tracks().find((t) => t !== el && Math.abs(span(t).top - end) <= window.innerHeight * 1.2);
        if (next) ride(span(next).top);
      },
    });
  };
  const later = () => {
    window.clearTimeout(timer);
    if (armed) timer = window.setTimeout(() => ((armed = false), ride(window.scrollY)), RESUME_MS);
  };
  const onStart = () => {
    startY = window.scrollY;
    armed = false;
    window.clearTimeout(timer);
  };
  const onEnd = (e: TouchEvent) => {
    // a tap on a control is for the control, not a request to play the scene
    if (window.scrollY === startY && (e.target as Element).closest("a,button")) return;
    armed = window.scrollY >= startY - 4; // a swipe up means the visitor wants to look back
    later();
  };
  const opts = { passive: true } as const;
  window.addEventListener("touchstart", onStart, opts);
  window.addEventListener("touchend", onEnd, opts);
  window.addEventListener("touchcancel", onEnd, opts);
  window.addEventListener("scroll", later, opts);
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("touchstart", onStart);
    window.removeEventListener("touchend", onEnd);
    window.removeEventListener("touchcancel", onEnd);
    window.removeEventListener("scroll", later);
  };
}

// Steady speed with a short ease in and out (fraction r of the ride at each end).
const ramp = (r: number) => (t: number) => {
  const k = 1 / (2 * r * (1 - r));
  if (t < r) return t * t * k;
  if (t > 1 - r) return 1 - (1 - t) * (1 - t) * k;
  return (t - r / 2) / (1 - r);
};
