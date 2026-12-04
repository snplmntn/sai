// The page's sound: print-shop and machine noises synthesized with Web Audio, so there are no
// files to load and the scroll-driven sounds (the ride whoosh, Rosso's engine) track the page
// exactly. Browsers allow audio only after a click, tap or key, so nothing plays before then.
// Sound is on by default; the nav's speaker button mutes it and the choice is remembered.

export type Cue = "tick" | "switch" | "key" | "chime" | "ping" | "clunk" | "servo" | "throw" | "impact";

const STORE = "sfx";
const MASTER = 0.55;

let ctx: AudioContext | null = null;
let out: GainNode;
let noise: AudioBuffer;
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

// Called once on mount. Creates the audio graph inside the visitor's first gesture.
export function startSfx(): () => void {
  muted = localStorage.getItem(STORE) === "off";
  listeners.forEach((fn) => fn());
  const unlock = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : MASTER;
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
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

// ---------- building blocks ----------

function env(c: AudioContext, peak: number, attack: number, decay: number, at = c.currentTime): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  g.connect(out);
  return g;
}

function burst(c: AudioContext, filter: BiquadFilterType, freq: number, q: number, dest: AudioNode, at: number, length: number) {
  const src = c.createBufferSource();
  src.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f).connect(dest);
  src.start(at, Math.random() * 0.5, length);
  return f;
}

function tone(c: AudioContext, type: OscillatorType, from: number, to: number, dest: AudioNode, at: number, length: number) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(from, at);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + length);
  o.connect(dest);
  o.start(at);
  o.stop(at + length + 0.05);
}

// ---------- one-shot cues ----------

const CUES: Record<Cue, (c: AudioContext, t: number) => void> = {
  // a rubber stamp on paper: a papery snap over a soft thump
  tick: (c, t) => {
    burst(c, "bandpass", 2400, 0.9, env(c, 0.22, 0.002, 0.04, t), t, 0.05);
    tone(c, "sine", 160, 70, env(c, 0.18, 0.002, 0.06, t), t, 0.07);
  },
  // a wall switch: two hard clicks
  switch: (c, t) => {
    burst(c, "bandpass", 2600, 0.8, env(c, 0.6, 0.001, 0.025, t), t, 0.035);
    burst(c, "bandpass", 1700, 1.2, env(c, 0.45, 0.001, 0.03, t + 0.055), t + 0.055, 0.035);
  },
  // a keyboard key: a thock
  key: (c, t) => {
    burst(c, "bandpass", 1500, 1.2, env(c, 0.2, 0.001, 0.03, t), t, 0.04);
    tone(c, "sine", 320, 180, env(c, 0.14, 0.002, 0.05, t), t, 0.06);
  },
  // SAI replied: two soft bell notes
  chime: (c, t) => {
    tone(c, "triangle", 659.3, 659.3, env(c, 0.12, 0.006, 0.7, t), t, 0.75);
    tone(c, "sine", 1318.5, 1318.5, env(c, 0.03, 0.006, 0.4, t), t, 0.45);
    tone(c, "triangle", 987.8, 987.8, env(c, 0.1, 0.006, 0.9, t + 0.12), t + 0.12, 0.95);
  },
  // an agent comes online: a radio blip with one echo
  ping: (c, t) => {
    tone(c, "sine", 1450, 1250, env(c, 0.1, 0.004, 0.35, t), t, 0.4);
    tone(c, "sine", 1450, 1250, env(c, 0.035, 0.004, 0.3, t + 0.16), t + 0.16, 0.35);
  },
  // a block lands on the belt
  clunk: (c, t) => {
    tone(c, "sine", 110, 48, env(c, 0.32, 0.002, 0.14, t), t, 0.16);
    burst(c, "lowpass", 900, 0.7, env(c, 0.16, 0.002, 0.05, t), t, 0.06);
  },
  // the arm moves: a short servo whirr
  servo: (c, t) => {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    g.connect(out);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 1100;
    lp.connect(g);
    tone(c, "sawtooth", 170, 290, lp, t, 0.38);
    tone(c, "sawtooth", 172, 293, lp, t, 0.38);
  },
  // the arm throws the last block
  throw: (c, t) => {
    const f = burst(c, "bandpass", 400, 1.4, env(c, 0.2, 0.12, 0.25, t), t, 0.4);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
  },
  // the block hits the lens
  impact: (c, t) => {
    tone(c, "sine", 75, 38, env(c, 0.5, 0.002, 0.3, t), t, 0.32);
    burst(c, "lowpass", 1400, 0.6, env(c, 0.3, 0.002, 0.12, t), t, 0.15);
  },
};

const lastPlayed = new Map<Cue, number>();

export function play(cue: Cue): void {
  const c = live();
  if (!c) return;
  // a fast scroll past a scene can fire the same cue many times a second; keep it to a rattle
  const now = performance.now();
  if (now - (lastPlayed.get(cue) ?? 0) < 70) return;
  lastPlayed.set(cue, now);
  CUES[cue](c, c.currentTime);
}

// Fires `cue` when a scene's counter goes up (a block lands, an agent connects). The first
// reading only records the value, so loading the page mid-scene makes no sound.
const counters = new Map<string, number>();
export function onRise(key: string, value: number, cue: Cue): void {
  const prev = counters.get(key);
  counters.set(key, value);
  if (prev !== undefined && value > prev) play(cue);
}

// ---------- scroll-driven sounds ----------

// A whoosh that swells and fades with a nav ride. Its loudness and pitch follow the ride's speed
// (the derivative of easeInOutCubic), so the sound peaks when the page moves fastest.
// Returns a stop for when the visitor interrupts the ride.
export function whoosh(seconds: number): () => void {
  const c = live();
  if (!c) return () => {};
  const t = c.currentTime;
  const n = 64;
  const speed = Float32Array.from({ length: n }, (_, i) => {
    const x = i / (n - 1);
    return x < 0.5 ? 4 * x * x : 4 * (1 - x) * (1 - x); // 0 → 1 → 0, normalised cubic-ease speed
  });
  const g = c.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(speed.map((s) => 0.0001 + s * 0.16), t, seconds);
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

// Rosso's engine. The hero calls this every frame with the car's speed (0..1); it hums and
// climbs with speed, and falls silent when the car is parked or the hero scrolls out of view.
let engineGain: GainNode | null = null;
let engineOscs: OscillatorNode[] = [];
let engineFilter: BiquadFilterNode;
let engineIdle = 0;

export function engine(level: number): void {
  const c = live();
  if (!c) return;
  if (!engineGain) {
    engineGain = c.createGain();
    engineGain.gain.value = 0;
    engineGain.connect(out);
    engineFilter = c.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.Q.value = 2;
    engineFilter.connect(engineGain);
    engineOscs = [
      ["sawtooth", 1],
      ["sawtooth", 1.012],
      ["sine", 0.5],
    ].map(([type, ratio]) => {
      const o = c.createOscillator();
      o.type = type as OscillatorType;
      o.frequency.value = 55 * (ratio as number);
      o.connect(engineFilter);
      o.start();
      return o;
    });
  }
  const t = c.currentTime;
  const l = Math.min(1, Math.max(0, level));
  const base = 48 + l * 120;
  engineOscs.forEach((o, i) => o.frequency.setTargetAtTime(base * [1, 1.012, 0.5][i], t, 0.08));
  engineFilter.frequency.setTargetAtTime(220 + l * 2200, t, 0.08);
  engineGain.gain.setTargetAtTime(l < 0.04 ? 0 : 0.02 + l * 0.075, t, 0.1);
  // the hero stops calling when it leaves the screen; fade out rather than hold the last note
  window.clearTimeout(engineIdle);
  engineIdle = window.setTimeout(() => engineGain?.gain.setTargetAtTime(0, c.currentTime, 0.15), 160);
}
