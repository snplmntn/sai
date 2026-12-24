// Shared kit for the scroll-driven ink scenes: the halftone print materials, the part and
// hull builders, and the runner that owns the renderer, the observers and the frame loop.
//
// A scene is data plus two pure-ish functions:
//   build(kit)                 → state   (create the meshes once)
//   frame(state, frame)                  (move the world for this scroll position and time)
//   overlay(els, frame, state)           (move the HTML text; runs even when WebGL is missing)
// Each scene keeps its camera moves as a shot list: an array of keys sorted by scroll progress.

import * as THREE from "three";
import { useEffect, type RefObject } from "react";
import { claimPress } from "@/lib/sfx";

export type Vec3 = readonly [number, number, number];

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// fade in over [a, a+f], hold, fade out over [b-f, b]
export const win = (p: number, a: number, b: number, f = 0.035) => ss(a, a + f, p) * (1 - ss(b - f, b, p));
export const lr = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lr(a[0], b[0], t), lr(a[1], b[1], t), lr(a[2], b[2], t)];
export const logLerp = (a: number, b: number, t: number) => Math.exp(lr(Math.log(a), Math.log(b), t));

// The progress rule along a pinned stage's foot. It fades out before the stage unpins, or it
// would scroll away with the stage as a full-width line over the next section.
export function progressBar(el: HTMLElement, p: number) {
  el.style.width = `${(p * 100).toFixed(2)}%`;
  el.style.opacity = String(1 - ss(0.95, 0.99, p));
}

// The two keys around p in a shot list, and the eased mix between them.
export function span<K extends { p: number }>(keys: readonly K[], p: number) {
  let i = 0;
  while (i < keys.length - 2 && p > keys[i + 1].p) i++;
  const a = keys[i];
  const b = keys[i + 1];
  return { a, b, t: ss(a.p, b.p, p) };
}

// Colours set this way reach the shader as written: no sRGB round trip.
const setRaw = (c: THREE.Color, hex: string) => c.setStyle(hex, THREE.LinearSRGBColorSpace);

// The page theme: the `dark` class on <html> (next-themes, attribute="class") means dark.
export type Mode = "light" | "dark";
export type ByMode<T> = Record<Mode, T>;
export type Ink = { paper: string; ink: string };
export type Theme = Ink & { line: string };
// Paper print: black dots on white, inverted at night to light dots on dark paper.
export const PRINT: ByMode<Theme> = {
  light: { paper: "#ffffff", ink: "#111111", line: "#e4e4e7" },
  dark: { paper: "#0a0a0a", ink: "#f4f4f5", line: "#27272a" },
};
// Night print for a section that stays dark in both themes, lifted off the dark page.
export const NIGHT: ByMode<Theme> = {
  light: { paper: "#0a0a0a", ink: "#f4f4f5", line: "#27272a" },
  dark: { paper: "#111113", ink: "#f4f4f5", line: "#27272a" },
};

export const readMode = (): Mode => (document.documentElement.classList.contains("dark") ? "dark" : "light");
// Calls `cb` when the theme class flips. Browser only: call it from an effect.
export function watchMode(cb: (m: Mode) => void) {
  let mode = readMode();
  const mo = new MutationObserver(() => {
    const next = readMode();
    if (next !== mode) cb((mode = next));
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

const LIGHT_DIR = new THREE.Vector3(-0.35, 0.75, 0.55).normalize();
const INK_VS = `varying vec3 vN;void main(){vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
// dot size follows shade on a 45° screen; uDot is the screen pitch in device pixels
const INK_FS = `uniform vec3 uL;uniform float uDot;uniform float uTone;uniform vec3 uBase;uniform vec3 uInk;varying vec3 vN;
void main(){float l=clamp(dot(normalize(vN),uL)*.6+.45,0.,1.)*uTone;
vec2 g=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/uDot;vec2 f=fract(g)-.5;
float r=(1.-l)*.78;float a=1.-smoothstep(r-.07,r+.07,length(f));
gl_FragColor=vec4(mix(uBase,uInk,a),1.);}`;
const OUTLINE_VS = `uniform float uT;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position+normal*uT,1.);}`;
const OUTLINE_FS = `uniform vec3 uC;void main(){gl_FragColor=vec4(uC,1.);}`;

function canvasTexture(draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  draw(c.getContext("2d")!);
  return new THREE.CanvasTexture(c);
}

// `print` swaps the scene's paper and ink for its own pair, per mode
export type InkOptions = { print?: ByMode<Ink>; dot?: number };

export type Kit = {
  scene: THREE.Scene;
  cam: THREE.PerspectiveCamera;
  outline: THREE.ShaderMaterial;
  solid: THREE.MeshBasicMaterial;
  glowTex: THREE.Texture;
  dotTex: THREE.Texture;
  ink(tone?: number, o?: InkOptions): THREE.ShaderMaterial;
  // keep a material's colour on one of the theme's colours, now and on every theme change
  tint<M extends THREE.Material & { color: THREE.Color }>(mat: M, key: keyof Theme): M;
  part(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    parent: THREE.Object3D,
    pos?: Vec3,
    rot?: Vec3,
    sc?: Vec3,
    line?: boolean,
  ): THREE.Group;
  light(pts: Vec3[], color: THREE.ColorRepresentation, parent: THREE.Object3D, r?: number): void;
};

function createKit(palette: ByMode<Theme>, fov: number, far: number) {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.1, far);
  scene.add(cam);
  const inks: { mat: THREE.ShaderMaterial; dot: number }[] = [];
  let dpr = 1;
  // every colour that follows the theme, as a function that applies it
  let mode = readMode();
  const paints: ((m: Mode) => void)[] = [];
  const paint = (fn: (m: Mode) => void) => {
    paints.push(fn);
    fn(mode);
  };
  const outline = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0.03 }, uC: { value: new THREE.Color() } },
    side: THREE.BackSide,
    vertexShader: OUTLINE_VS,
    fragmentShader: OUTLINE_FS,
  });
  paint((m) => setRaw(outline.uniforms.uC.value, palette[m].ink));
  const kit: Kit = {
    scene,
    cam,
    outline,
    solid: new THREE.MeshBasicMaterial(),
    glowTex: canvasTexture((x) => {
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.35, "rgba(255,255,255,.45)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
    }),
    dotTex: canvasTexture((x) => {
      x.fillStyle = "#fff";
      x.beginPath();
      x.arc(32, 32, 28, 0, 7);
      x.fill();
    }),
    ink(tone = 1, o = {}) {
      const dot = o.dot ?? 5.5;
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uL: { value: LIGHT_DIR },
          uDot: { value: dot * dpr },
          uTone: { value: tone },
          uBase: { value: new THREE.Color() },
          uInk: { value: new THREE.Color() },
        },
        vertexShader: INK_VS,
        fragmentShader: INK_FS,
      });
      const print = o.print ?? palette;
      paint((m) => {
        setRaw(mat.uniforms.uBase.value, print[m].paper);
        setRaw(mat.uniforms.uInk.value, print[m].ink);
      });
      inks.push({ mat, dot });
      return mat;
    },
    tint(mat, key) {
      paint((m) => mat.color.set(palette[m][key]));
      return mat;
    },
    part(geo, mat, parent, pos = [0, 0, 0], rot = [0, 0, 0], sc = [1, 1, 1], line = true) {
      const g = new THREE.Group();
      g.position.set(...pos);
      g.rotation.set(...rot);
      g.scale.set(...sc);
      g.add(new THREE.Mesh(geo, mat));
      if (line) g.add(new THREE.Mesh(geo, outline));
      parent.add(g);
      return g;
    },
    // a lit tube with a soft halo and glow sprites along it
    light(pts, color, parent, r = 0.022) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
      parent.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, r, 8), new THREE.MeshBasicMaterial({ color })));
      parent.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 48, r * 3, 8),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }),
        ),
      );
      const n = Math.max(3, Math.round(curve.getLength() * 5));
      const sm = new THREE.SpriteMaterial({ map: kit.glowTex, color, transparent: true, opacity: 0.45, depthWrite: false });
      for (let i = 0; i <= n; i++) {
        const s = new THREE.Sprite(sm);
        s.position.copy(curve.getPoint(i / n));
        s.scale.setScalar(0.42);
        parent.add(s);
      }
    },
  };
  kit.tint(kit.solid, "ink");
  const setMode = (m: Mode) => {
    mode = m;
    for (const fn of paints) fn(m);
  };
  const setDpr = (d: number) => {
    dpr = d;
    for (const { mat, dot } of inks) mat.uniforms.uDot.value = dot * d;
  };
  // what the kit made, including anything built but never added to the scene
  const release = () => {
    for (const { mat } of inks) mat.dispose();
    [outline, kit.solid, kit.glowTex, kit.dotTex].forEach((x) => x.dispose());
  };
  return { kit, setDpr, setMode, release };
}

// A rounded wedge: a superellipsoid along X whose nose dips and tail lifts, with an optional waist.
export function hull({
  L,
  W,
  Ht,
  Hb,
  nose = 0.5,
  tail = 0.2,
  pinch = 0,
  ex = 0.45,
  ez = 0.6,
  ey = 0.75,
}: {
  L: number;
  W: number;
  Ht: number;
  Hb: number;
  nose?: number;
  tail?: number;
  pinch?: number;
  ex?: number;
  ez?: number;
  ey?: number;
}) {
  const g = new THREE.SphereGeometry(1, 96, 48);
  const P = g.attributes.position;
  const v = new THREE.Vector3();
  const pw = (a: number, e: number) => Math.sign(a) * Math.pow(Math.abs(a), e);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i);
    const x = pw(v.x, ex);
    const y = pw(v.y, ey);
    const z = pw(v.z, ez);
    const f = Math.max(0, x);
    const b = Math.max(0, -x);
    const h = y > 0 ? Ht * (1 - nose * f * f - tail * b * b) : Hb * (1 - 0.3 * f * f);
    const w = W * (1 - 0.28 * f * f * f) * (1 - pinch * Math.exp(-(x * x) / 0.12));
    P.setXYZ(i, x * L, y * h, z * w);
  }
  g.computeVertexNormals();
  return g;
}

export type Frame = {
  p: number; // scroll progress through the pinned track, 0..1 (0 for unpinned scenes)
  time: number; // seconds the scene has run on screen; frozen at 0 under reduced motion
  dt: number;
  reduced: boolean;
  narrow: boolean; // stage narrower than 700px
  width: number;
  height: number;
  pointer: { x: number; y: number }; // -0.5..0.5 across the window
  grab: Grabbed[]; // one per object the scene's grab() lists, in the same order; see Grab
};

// Where the visitor has pulled a grabbable object: a world-space offset the scene adds to the
// object's choreographed position; its velocity, for leaning into the motion; and `hold`, which
// eases 0 → 1 while it is held, so the scene can settle its idle bob in the visitor's hand.
// `taps` counts presses released without a drag: a touch on an object can't also be a click
// (the grab cancels it so the page won't scroll), so the scene watches this for taps instead.
export type Grabbed = { off: THREE.Vector3; vel: THREE.Vector3; held: boolean; hold: number; taps: number };

export type SceneDef<S, E extends string> = {
  palette: ByMode<Theme>;
  fov?: number;
  far: number;
  pinned: boolean;
  grab?(s: S): THREE.Object3D[]; // objects the visitor can pick up and throw
  els: readonly E[]; // `data-el` names the overlay drives
  build(kit: Kit): S;
  frame(s: S, f: Frame): void;
  overlay?(el: Record<E, HTMLElement>, f: Frame, s: S | null): void;
};

function collect<E extends string>(root: HTMLElement, names: readonly E[]) {
  const el = {} as Record<E, HTMLElement>;
  for (const n of names) {
    const found = root.querySelector<HTMLElement>(`[data-el="${n}"]`);
    if (!found) throw new Error(`scene overlay is missing [data-el="${n}"]`);
    el[n] = found;
  }
  return el;
}

function dispose(scene: THREE.Scene) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) mats.add(x);
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
    m.dispose();
  });
}

// Mounts a scene's canvas into `host` and drives it until the returned cleanup runs.
// Without WebGL the canvas is skipped and only the HTML overlay runs.
// ---------- grab ----------

// Pick up an object and it follows the pointer on a plane facing the camera; let go and it
// keeps the throw's speed, then a springy pull brings it home with a wobble. Only presses that
// land on an object grab; anywhere else the page behaves as normal. On phones a touch that
// starts on an object grabs it instead of scrolling; any other touch scrolls. Links, buttons and
// fields keep their clicks, and a grab that moved swallows the click that follows, so a tap
// (no movement) still clicks. The first grab marks <html data-dragged>, which hides the hints.
const SPRING = 30; // stiffness of the pull home
const DAMP = 8.5; // just under critical: a slow release settles without swinging past home
const VEL_TAU = 0.08; // seconds of smoothing on the measured velocity
const NO_GRAB: { state: Grabbed[]; step: (dt: number) => void; holding: () => boolean; release: () => void } = {
  state: [],
  step: () => {},
  holding: () => false,
  release: () => {},
};

function createGrab(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  cam: THREE.PerspectiveCamera,
  targets: THREE.Object3D[],
  reduced: boolean,
  wake: () => void,
) {
  if (!targets.length) return NO_GRAB;
  const state: Grabbed[] = targets.map(() => ({ off: new THREE.Vector3(), vel: new THREE.Vector3(), held: false, hold: 0, taps: 0 }));
  const last = targets.map(() => new THREE.Vector3()); // offset at the previous frame
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane();
  const box = new THREE.Box3();
  const sphere = new THREE.Sphere();
  const at = new THREE.Vector3();
  const v = new THREE.Vector3();
  let held: { i: number; id: number; from: THREE.Vector3; start: THREE.Vector3; t: number; moved: number; x: number; y: number } | null = null;
  let hover: { x: number; y: number } | null = null;

  const toNdc = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    return ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  };
  const visible = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  // the object under (x, y): the nearest one whose on-screen bounding circle holds the point,
  // shrunk a little so a press beside the car scrolls instead of grabbing
  const pick = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    let best = -1;
    let bestDist = Infinity;
    targets.forEach((o, i) => {
      if (!visible(o)) return;
      box.setFromObject(o).getBoundingSphere(sphere);
      if (sphere.radius < 0.05) return;
      v.copy(sphere.center).project(cam);
      if (v.z > 1) return;
      const px = ((v.x + 1) / 2) * r.width + r.left;
      const py = ((1 - v.y) / 2) * r.height + r.top;
      const d = cam.position.distanceTo(sphere.center);
      // on-screen radius: project the sphere's edge (camera-up from its centre), which holds for
      // any framing, a view offset included
      at.setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(sphere.radius).add(sphere.center).project(cam);
      const rad = Math.hypot(((at.x - v.x) / 2) * r.width, ((at.y - v.y) / 2) * r.height) * 0.75;
      if (Math.hypot(x - px, y - py) <= Math.max(rad, 28) && d < bestDist) {
        best = i;
        bestDist = d;
      }
    });
    return best;
  };
  // the point on the grab plane under (x, y)
  const onPlane = (x: number, y: number, out: THREE.Vector3) => {
    ray.setFromCamera(toNdc(x, y), cam);
    return ray.ray.intersectPlane(plane, out);
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest("a,button,input,textarea,select,label")) return;
    const i = pick(e.clientX, e.clientY);
    if (i < 0) return;
    targets[i].getWorldPosition(at);
    plane.setFromNormalAndCoplanarPoint(cam.getWorldDirection(v).negate(), at);
    const from = new THREE.Vector3();
    if (!onPlane(e.clientX, e.clientY, from)) return;
    held = { i, id: e.pointerId, from, start: state[i].off.clone(), t: performance.now(), moved: 0, x: e.clientX, y: e.clientY };
    state[i].held = true;
    claimPress(e);
    state[i].vel.set(0, 0, 0);
    last[i].copy(state[i].off);
    if (e.pointerType === "mouse") e.preventDefault(); // no text selection while carrying
    stage.style.cursor = "grabbing";
    wake();
  };
  // a touch that lands on an object must not scroll the page; decided at touchstart
  const touchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (e.touches.length === 1 && !(e.target as Element).closest("a,button") && pick(t.clientX, t.clientY) >= 0) e.preventDefault();
  };
  const move = (e: PointerEvent) => {
    if (!held) {
      if (e.pointerType === "mouse") hover = { x: e.clientX, y: e.clientY };
      return;
    }
    if (e.pointerId !== held.id || !onPlane(e.clientX, e.clientY, at)) return;
    state[held.i].off.copy(held.start).add(at).sub(held.from);
    held.t = performance.now();
    held.moved += Math.abs(e.clientX - held.x) + Math.abs(e.clientY - held.y);
    held.x = e.clientX;
    held.y = e.clientY;
    if (held.moved > 6) document.documentElement.dataset.dragged = "1";
    wake();
  };
  const up = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return;
    const g = state[held.i];
    if (held.moved > 6) {
      const swallow = (c: Event) => c.stopPropagation();
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
    } else g.taps++;
    if (performance.now() - held.t > 90) g.vel.set(0, 0, 0); // held still before letting go: no throw
    g.held = false;
    if (reduced) g.off.set(0, 0, 0); // no flight or wobble: straight home
    held = null;
    stage.style.cursor = "";
    wake();
  };
  stage.addEventListener("pointerdown", down);
  stage.addEventListener("touchstart", touchStart, { passive: false });
  window.addEventListener("pointermove", move, { passive: true });
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);

  const step = (dt: number) => {
    if (hover && !held) {
      stage.style.cursor = pick(hover.x, hover.y) >= 0 ? "grab" : "";
      hover = null;
    }
    if (dt <= 0) return;
    const n = Math.ceil(dt / 0.016);
    const h = dt / n;
    state.forEach((g, i) => {
      g.hold += ((g.held ? 1 : 0) - g.hold) * (1 - Math.exp(-dt * 7));
      if (g.held) {
        // velocity measured per frame and smoothed: steady on a slow drag, and it eases to zero
        // when the visitor holds still, so the lean settles; it becomes the throw on release
        v.subVectors(g.off, last[i]).divideScalar(dt);
        g.vel.lerp(v, 1 - Math.exp(-dt / VEL_TAU));
        last[i].copy(g.off);
        return;
      }
      // the throw, then a damped spring home; substeps keep a hard flick stable
      for (let k = 0; k < n; k++) {
        g.vel.addScaledVector(g.off, -SPRING * h).multiplyScalar(1 - DAMP * h);
        g.off.addScaledVector(g.vel, h);
      }
      if (g.off.lengthSq() < 1e-6 && g.vel.lengthSq() < 1e-4) {
        g.off.set(0, 0, 0);
        g.vel.set(0, 0, 0);
      }
    });
  };
  const release = () => {
    stage.removeEventListener("pointerdown", down);
    stage.removeEventListener("touchstart", touchStart);
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
  };
  return { state, step, holding: () => held !== null, release };
}

// Render resolution adapts to the device. Every scene feeds its frame times in; when frames
// average slower than ~40fps for a couple of seconds, all scenes drop to a lower pixel ratio
// (uDot scales with it, so the halftone dots keep their size on screen). It never steps back up
// within a visit, so a weak phone settles instead of flickering between levels.
let quality = 1;
let paceSum = 0;
let paceFrames = 0;
function pace(elapsed: number) {
  if (elapsed <= 0 || elapsed > 0.25) return; // first frame, or the tab was away
  paceSum += elapsed;
  if (++paceFrames < 90) return;
  if (paceSum / paceFrames > 1 / 40 && quality > 0.5) quality = Math.max(0.5, quality * 0.75);
  paceSum = paceFrames = 0;
}

// The narrowest frame the shot lists are composed for; taller frames zoom out to match its width.
const FIT = 0.75;

export function createScrollScene<S, E extends string>(def: SceneDef<S, E>, root: HTMLElement, host: HTMLElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = collect(root, def.els);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "display:block;width:100%;height:100%";

  let gl: (ReturnType<typeof createKit> & { renderer: THREE.WebGLRenderer; state: S }) | null = null;
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setClearColor(0xffffff, 0);
    const made = createKit(def.palette, def.fov ?? 35, def.far);
    gl = { ...made, renderer, state: def.build(made.kit) };
    host.append(canvas);
  } catch {
    gl = null;
  }

  const pointer = { x: 0, y: 0 };
  let width = host.clientWidth;
  let height = host.clientHeight;
  let visible = false;
  let raf = 0;
  let last = 0;
  let time = 0;
  let applied = quality;

  const progress = () => {
    if (!def.pinned) return 0;
    // against the stage, not the window: Safari's toolbar changes innerHeight mid-scroll
    const r = root.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - height));
  };
  const draw = (dt: number) => {
    grab.step(dt);
    const f: Frame = { p: progress(), time, dt, reduced, narrow: width < 700, width, height, pointer, grab: grab.state };
    if (gl) {
      def.frame(gl.state, f);
      gl.renderer.render(gl.kit.scene, gl.kit.cam);
    }
    def.overlay?.(el, f, gl ? gl.state : null);
  };
  const tick = (now: number) => {
    const elapsed = last ? (now - last) / 1000 : 0;
    last = now;
    pace(elapsed);
    if (applied !== quality) resize();
    time += elapsed; // wall clock while on screen; only the step is capped
    const dt = Math.min(0.05, elapsed);
    draw(dt);
    raf = requestAnimationFrame(tick);
  };
  // reduced motion: one still frame per scroll position or size, no clock
  const still = () => {
    if (!visible || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw(0);
    });
  };
  const run = () => {
    if (reduced) return still();
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const halt = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const resize = () => {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!gl || !width || !height) return;
    applied = quality;
    const dpr = Math.max(0.75, Math.min(width < 700 ? 1.5 : 2, devicePixelRatio || 1) * quality);
    gl.renderer.setPixelRatio(dpr);
    gl.renderer.setSize(width, height, false);
    gl.setDpr(dpr);
    gl.kit.cam.aspect = width / height;
    // a tall frame keeps the side-to-side view of a FIT-wide one, so phones see the whole shot
    gl.kit.cam.zoom = Math.min(1, gl.kit.cam.aspect / FIT);
    gl.kit.cam.updateProjectionMatrix();
    if (reduced) still();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (visible) run();
      else halt();
    },
    { rootMargin: "25% 0px" },
  );
  io.observe(root);

  const onPointer = (e: PointerEvent) => {
    if (grab.holding()) return; // the camera holds still while the visitor carries something
    pointer.x = e.clientX / innerWidth - 0.5;
    pointer.y = e.clientY / innerHeight - 0.5;
  };
  const grab =
    gl && def.grab
      ? createGrab(root, canvas, gl.kit.cam, def.grab(gl.state), reduced, () => {
          run();
          if (reduced) still();
        })
      : NO_GRAB;
  if (!reduced) addEventListener("pointermove", onPointer, { passive: true });
  else addEventListener("scroll", still, { passive: true });
  // recolour in place on a theme flip; the running loop shows it on its next frame
  const unwatch = watchMode((m) => {
    gl?.setMode(m);
    if (reduced) still();
  });

  return () => {
    halt();
    unwatch();
    ro.disconnect();
    io.disconnect();
    removeEventListener("pointermove", onPointer);
    grab.release();
    removeEventListener("scroll", still);
    if (gl) {
      dispose(gl.kit.scene);
      gl.release();
      gl.renderer.dispose();
      gl.renderer.forceContextLoss();
    }
    canvas.remove();
  };
}

export function useScrollScene<S, E extends string>(
  def: SceneDef<S, E>,
  root: RefObject<HTMLElement | null>,
  host: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (!root.current || !host.current) return;
    return createScrollScene(def, root.current, host.current);
  }, [def, root, host]);
}
