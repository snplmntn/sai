"use client";

import { useEffect, useRef } from "react";
import { play, pressClicks } from "@/lib/sfx";

// A click sends one wave through a 45° halftone dot screen, fading as it spreads.
// Wins (an element or ancestor with data-win) ripple rosso; dark backgrounds get light ink.

const DURATION = 0.7; // seconds
const MAX_LIVE = 6;
const SPACING = 8;
const BAND = 34;

type Ripple = { x: number; y: number; t: number; reach: number; color: string };

const out3 = (t: number) => 1 - Math.pow(1 - t, 3);

// The theme's colour tokens, read at click time so a theme switch needs no listener.
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Ink for the first opaque background under the point. Elements with pointer-events: none
// (this canvas, decorative layers) are skipped by elementsFromPoint. With no opaque background
// the point is over the page paper, so the theme's ink applies.
function inkAt(x: number, y: number) {
  for (const el of document.elementsFromPoint(x, y)) {
    const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
    if (m && (m[3] === undefined || +m[3] > 0.5)) {
      return +m[0] * 0.3 + +m[1] * 0.59 + +m[2] * 0.11 < 90 ? "#f4f4f5" : "#111111";
    }
  }
  return token("--color-ink");
}

function draw(g: CanvasRenderingContext2D, b: Ripple) {
  const fade = 1 - b.t;
  const R = out3(b.t) * b.reach;
  const M = R + BAND;
  g.fillStyle = b.color;
  for (let i = -M; i <= M; i += SPACING) {
    for (let j = -M; j <= M; j += SPACING) {
      const px = (i - j) * Math.SQRT1_2;
      const py = (i + j) * Math.SQRT1_2;
      const e = 1 - Math.abs(Math.hypot(px, py) - R) / BAND;
      if (e <= 0) continue;
      const r = e * e * SPACING * 0.42 * fade;
      if (r < 0.4) continue;
      g.beginPath();
      g.arc(b.x + px, b.y + py, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = fade * 0.9;
  g.beginPath();
  g.arc(b.x, b.y, 2.5 * fade, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
}

export function ClickRipple() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const live: Ripple[] = [];
    let raf = 0;
    let last = 0;
    let sized = false;

    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      g.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (let i = live.length - 1; i >= 0; i--) {
        const b = live[i];
        b.t += dt / DURATION;
        if (b.t >= 1) live.splice(i, 1);
        else draw(g, b);
      }
      if (live.length) raf = requestAnimationFrame(tick);
      else last = 0;
    };

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (pressClicks(e)) play("click");
      if (reduce.matches) return;
      if (!sized) {
        size();
        window.addEventListener("resize", size);
        sized = true;
      }
      const target = e.target instanceof Element ? e.target : null;
      const hit = target?.closest("a,button,[role=button]");
      const win = !!target?.closest("[data-win]");
      if (live.length >= MAX_LIVE) live.shift();
      live.push({
        x: e.clientX,
        y: e.clientY,
        t: 0,
        reach: hit ? 190 : 140,
        color: win ? token("--color-rosso") : inkAt(e.clientX, e.clientY),
      });
      if (!raf) raf = requestAnimationFrame(tick);
    };

    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", size);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      width={0}
      height={0}
      className="pointer-events-none fixed inset-0 z-[60] h-screen w-screen"
    />
  );
}
