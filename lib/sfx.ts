// The page's sound. Recorded cues from Kenney's CC0 packs (public/sfx, picked by ear), plus a
// synthesized whoosh for nav rides, whose swell follows the scroll exactly. Browsers allow
// audio only after a click, tap or key, so the files load and play only after the first one.
// Sound is on by default; the nav's speaker button mutes it and the choice is remembered.

export type Cue = "click" | "switch" | "key" | "chime" | "ping" | "clunk" | "servo" | "throw" | "impact";

const STORE = "sfx";
const MASTER = 0.8;

// each cue's place in the mix, as auditioned: clicks quiet, impacts louder
const LEVEL: Record<Cue | "engine" | "whoosh", number> = {
  click: 0.35,
  switch: 0.45,
  key: 0.4,
  chime: 0.4,
  ping: 0.35,
  clunk: 0.5,
  servo: 0.3,
  throw: 0.45,
  impact: 0.7,
  engine: 0.5,
  whoosh: 0.5,
};
const FILES = ["click", "switch", "key", "chime", "ping", "clunk", "servo", "throw", "impact", "engine"] as const;

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;
type Sound = (typeof FILES)[number];
const bytes = new Map<Sound, Promise<ArrayBuffer>>();
const ready = new Map<Sound, Promise<AudioBuffer | null>>();
const buffers = new Map<Sound, AudioBuffer>();
let muted = false;
const listeners = new Set<() => void>();

export const isMuted = () => muted;

export function setMuted(next: boolean): void {
  muted = next;
  localStorage.setItem(STORE, next ? "off" : "on");
  if (ctx) out.gain.setTargetAtTime(next ? 0 : MASTER, ctx.currentTime, 0.03);
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Called once on mount. Creates the audio graph and loads the sounds inside the first gesture.
export function startSfx(): () => void {
  muted = localStorage.getItem(STORE) === "off";
  listeners.forEach((fn) => fn());
  // download the files (124 KB) once the page is idle, so the first click only waits on decoding
  // (the scenes animate every frame, so idle time may never come: the timeout caps the wait)
  const idle = (fn: () => void) =>
    window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 2000 }) : window.setTimeout(fn, 1500);
  const fetchAll = () => {
    for (const name of FILES) {
      if (!bytes.has(name)) bytes.set(name, fetch(`/sfx/${name}.mp3`).then((r) => r.arrayBuffer()));
    }
  };
  idle(fetchAll);
  const unlock = () => {
    if (!ctx) {
      const c = (ctx = new AudioContext());
      out = c.createGain();
      out.gain.value = muted ? 0 : MASTER;
      out.connect(c.destination);
      noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      fetchAll();
      for (const name of FILES) {
        const decoded = bytes
          .get(name)!
          .then((b) => c.decodeAudioData(b))
          .then((buf) => (buffers.set(name, buf), buf))
          .catch(() => null); // a sound that fails to load stays silent
        ready.set(name, decoded);
      }
    }
    if (ctx.state === "suspended" && !document.hidden) void ctx.resume();
  };
  const onVisibility = () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  };
  const gestures = ["pointerdown", "keydown", "touchend"] as const;
  gestures.forEach((g) => window.addEventListener(g, unlock, { capture: true }));
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    gestures.forEach((g) => window.removeEventListener(g, unlock, { capture: true }));
    document.removeEventListener("visibilitychange", onVisibility);
  };
}

// A context still starting up (the first click creates it) queues sounds and plays them once it
// runs, so only a hidden tab, whose context is suspended on purpose, skips them.
const live = () => (ctx && !muted && !document.hidden ? ctx : null);

// ---------- one-shot cues ----------

const lastPlayed = new Map<Cue, number>();

export function play(cue: Cue, rate = 1): void {
  const c = live();
  if (!c) return;
  const buf = buffers.get(cue);
  if (!buf) {
    // still decoding (the first click): play it if it lands within a beat, else let it go
    const asked = performance.now();
    void ready.get(cue)?.then((b) => b && performance.now() - asked < 250 && play(cue, rate));
    return;
  }
  // a fast scroll past a scene can fire the same cue many times a second; keep it to a rattle
  const now = performance.now();
  if (now - (lastPlayed.get(cue) ?? 0) < 70) return;
  lastPlayed.set(cue, now);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain();
  g.gain.value = LEVEL[cue];
  src.connect(g).connect(out);
  src.start();
}

// Fires `cue` when a scene's counter goes up (a block lands, an agent connects). The first
// reading only records the value, so loading the page mid-scene makes no sound. `climb` raises
// the pitch a little with each step, so a run of pings rises.
const counters = new Map<string, number>();
export function onRise(key: string, value: number, cue: Cue, climb = 0): void {
  const prev = counters.get(key);
  counters.set(key, value);
  if (prev !== undefined && value > prev) play(cue, 1 + Math.max(0, value - 1) * climb);
}

// ---------- presses without the page's click ----------

// Every press on the page clicks (components/click-ripple.tsx), except on things with a sound or a
// feel of their own: an object in a 3D scene, which claims the press as it is picked up, and any
// element marked data-own-sound.
const claimed = new WeakSet<Event>();
export const claimPress = (e: Event): void => void claimed.add(e);
export const pressClicks = (e: Event): boolean =>
  !claimed.has(e) && !(e.target instanceof Element && e.target.closest("[data-own-sound]"));

// ---------- scroll-driven sounds ----------

// A whoosh that swells and fades with a nav ride. Its loudness and pitch follow the ride's speed
// (the derivative of easeInOutCubic), so the sound peaks when the page moves fastest.
// Returns a stop for when the visitor interrupts the ride.
export function whoosh(seconds: number): () => void {
  const c = live();
  if (!c) return () => {};
  const t = c.currentTime;
  const speed = Float32Array.from({ length: 64 }, (_, i) => {
    const x = i / 63;
    return x < 0.5 ? 4 * x * x : 4 * (1 - x) * (1 - x); // 0 → 1 → 0, normalised cubic-ease speed
  });
  const g = c.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(speed.map((s) => 0.0001 + s * LEVEL.whoosh), t, seconds);
  g.connect(out);
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = 0.8;
  f.frequency.value = 250;
  f.frequency.setValueCurveAtTime(speed.map((s) => 250 + s * 1250), t, seconds);
  src.connect(f).connect(g);
  src.start(t);
  src.stop(t + seconds + 0.05);
  return () => {
    const now = c.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setTargetAtTime(0, now, 0.06);
    src.stop(now + 0.4);
  };
}

// Rosso's engine: one recorded loop. The hero calls this every frame with the car's speed
// (0..1); the loop revs (playback rate) and swells with speed, falls silent when the car is
// parked, and fades out when the hero leaves the screen and stops calling.
let engineSrc: AudioBufferSourceNode | null = null;
let engineGain: GainNode;
let engineIdle = 0;

export function engine(level: number): void {
  const c = live();
  const buf = buffers.get("engine");
  if (!c || !buf) return;
  if (!engineSrc) {
    engineGain = c.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(out);
    engineSrc = c.createBufferSource();
    engineSrc.buffer = buf;
    engineSrc.loop = true;
    engineSrc.loopStart = 0.05; // skip the MP3's padding so the loop has no seam
    engineSrc.loopEnd = buf.duration - 0.05;
    engineSrc.connect(engineGain);
    engineSrc.start(0, 0.05);
  }
  const t = c.currentTime;
  const l = Math.min(1, Math.max(0, level));
  engineSrc.playbackRate.setTargetAtTime(0.75 + l * 0.75, t, 0.08);
  engineGain.gain.setTargetAtTime(l < 0.04 ? 0 : (0.15 + l * 0.85) * LEVEL.engine, t, 0.1);
  window.clearTimeout(engineIdle);
  engineIdle = window.setTimeout(() => engineGain.gain.setTargetAtTime(0, c.currentTime, 0.15), 160);
}

// Tapping the car revs one running engine. Each tap opens the throttle a step further from
// wherever the revs are now; left alone they hold for a moment, then wind down to silence.
const STEP = 0.17; // how much of the full range one tap adds
const CLIMB = 0.14; // seconds to reach the new revs
const HOLD = 0.2;
const FALL = 0.75; // seconds for the revs to drop to about a third
const DONE = 0.02; // revs too low to hear
let steady: AudioBuffer | null = null;
let revving: { src: AudioBufferSourceNode; g: GainNode; at: number; from: number; peak: number } | null = null;

// The recording throbs, about once a second, which would drown out the revs building. This
// copy is evened out: each moment is divided by the loudness around it.
function evenOut(c: AudioContext, buf: AudioBuffer): AudioBuffer {
  const out = c.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  const block = Math.round(buf.sampleRate * 0.05);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const x = buf.getChannelData(ch);
    const y = out.getChannelData(ch);
    const peaks = Array.from({ length: Math.ceil(x.length / block) + 1 }, (_, b) => {
      let p = 0.2; // the floor keeps near-silence from being blown up
      for (let i = Math.max(0, (b - 1) * block); i < Math.min(x.length, (b + 1) * block); i++) p = Math.max(p, Math.abs(x[i]));
      return p;
    });
    for (let i = 0; i < x.length; i++) {
      const b = Math.floor(i / block);
      const k = i / block - b;
      y[i] = (0.9 * x[i]) / (peaks[b] * (1 - k) + peaks[b + 1] * k);
    }
  }
  return out;
}

// the revs, 0..1, `s` seconds after a tap that took them from `from` to `peak`
function revsAt(from: number, peak: number, s: number): number {
  if (s < CLIMB) return from + (peak - from) * (s / CLIMB);
  return peak * Math.exp(-Math.max(0, s - CLIMB - HOLD) / FALL);
}
const revPitch = (r: number) => 0.8 + r * 1.6;
// loudness follows the revs and closes to silence at the bottom; full revs stay under full scale
const revGain = (r: number) => LEVEL.engine * (0.45 + r * 1.55) * Math.min(1, Math.max(0, r - DONE) / 0.12);

export function rev(): void {
  const c = live();
  if (!c) return;
  const buf = buffers.get("engine");
  if (!buf) {
    // the first tap also starts the audio: rev once the loop decodes, if that's within a beat
    const asked = performance.now();
    void ready.get("engine")?.then((b) => b && performance.now() - asked < 400 && rev());
    return;
  }
  const t = c.currentTime;
  const from = revving ? revsAt(revving.from, revving.peak, t - revving.at) : 0;
  const peak = Math.min(1, from + STEP);
  if (!revving) {
    const src = c.createBufferSource();
    src.buffer = steady ??= evenOut(c, buf);
    src.loop = true;
    src.loopStart = 0.05; // skip the MP3's padding so the loop has no seam
    src.loopEnd = buf.duration - 0.05;
    const g = c.createGain();
    g.gain.value = 0;
    src.connect(g).connect(out);
    src.start(t, 0.05);
    src.onended = () => {
      g.disconnect();
      if (revving?.src === src) revving = null;
    };
    revving = { src, g, at: t, from, peak };
  }
  Object.assign(revving, { at: t, from, peak });
  const end = CLIMB + HOLD + FALL * Math.log(peak / DONE);
  const rate = revving.src.playbackRate;
  const { gain } = revving.g;
  rate.cancelScheduledValues(t);
  gain.cancelScheduledValues(t);
  rate.setValueAtTime(revPitch(from), t);
  gain.setValueAtTime(revGain(from), t);
  for (let s = CLIMB; s < end + 0.08; s += 0.08) {
    const r = revsAt(from, peak, s);
    rate.linearRampToValueAtTime(revPitch(r), t + s);
    gain.linearRampToValueAtTime(revGain(r), t + s);
  }
  revving.src.stop(t + end + 0.2); // a later tap moves this back
}
