"use client";

import { useRef } from "react";
import * as THREE from "three";
import { HERO_COPY, HERO_STATS, LINKS, PERSON } from "@/lib/portfolio";
import { engine, rev } from "@/lib/sfx";
import { PRINT, clamp, progressBar, mix3, span, ss, useScrollScene, win, type Kit, type SceneDef, type Vec3 } from "@/lib/three/ink";
import { buildRosso, createThrust, type Rosso } from "@/lib/three/rosso";
import { loadTree } from "@/lib/three/tree";
import { addRev } from "@/lib/revs";
import { HeroParol } from "@/components/hero-parol";
import { RevCount } from "@/components/rev-count";

// Shot list, keyed by scroll progress through the 600vh track.
type Shot = { p: number; car: Vec3; rot: Vec3; cam: Vec3; look: Vec3 };
const SHOTS: readonly Shot[] = [
  { p: 0, car: [2.75, -0.15, 0], rot: [0, -0.5, 0.06], cam: [0, 0.5, 9], look: [0.9, 0, 0] },
  { p: 0.12, car: [2.9, 0.35, -0.5], rot: [0, -0.75, 0.18], cam: [0, 0.5, 8.6], look: [1.2, 0.1, 0] },
  { p: 0.28, car: [16, 5, -46], rot: [0.1, -0.15, -0.55], cam: [-0.6, 0.9, 8], look: [4, 1.2, -12] },
  { p: 0.42, car: [-34, 7, -92], rot: [0, -2.7, 0.7], cam: [0.4, 1.1, 8], look: [-5, 2, -30] },
  { p: 0.55, car: [0, 1.4, -70], rot: [0.04, -1.5708, 0], cam: [0, 0.7, 8], look: [0, 0.8, -20] },
  { p: 0.7, car: [0, 0.15, 1.2], rot: [-0.06, -1.5708, 0.05], cam: [0, 0.55, 8.5], look: [0, 0.3, 0] },
  { p: 0.8, car: [0, -0.05, 3.4], rot: [0.18, -1.5708, -0.08], cam: [0, 0.9, 8.4], look: [0, 0.25, 3] },
  { p: 0.94, car: [0, -0.35, 5.6], rot: [0.32, -1.5708, 0], cam: [0, 0.75, 8.1], look: [0, -0.1, 6] },
  { p: 1, car: [0, -0.4, 5.9], rot: [0.34, -1.5708, 0], cam: [0, 0.75, 8.05], look: [0, -0.15, 6.4] },
];
// phones: the car opens high in the frame, above the bottom-anchored hero text
const NARROW: Partial<Shot>[] = [{ car: [0, 1.6, -7], look: [0, 0.9, 0] }, { car: [0.3, 1.9, -8] }];
const SHOTS_NARROW: readonly Shot[] = SHOTS.map((k, i) => ({ ...k, ...NARROW[i] }));
const FLY_FROM: Vec3 = [-26, 9, -120];

function shot(keys: readonly Shot[], p: number) {
  const { a, b, t } = span(keys, p);
  return { car: mix3(a.car, b.car, t), rot: mix3(a.rot, b.rot, t), cam: mix3(a.cam, b.cam, t), look: mix3(a.look, b.look, t) };
}

// light trails from the tail lights: a ribbon of the last 40 positions, fading out
const TR = 40;
function trail(kit: Kit, color: string) {
  const pos = new Float32Array(TR * 6);
  const col = new Float32Array(TR * 8);
  const idx: number[] = [];
  for (let i = 0; i < TR - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const c = new THREE.Color(color);
  for (let i = 0; i < TR; i++) {
    const a = Math.pow(1 - i / (TR - 1), 1.6);
    for (let k = 0; k < 2; k++) col.set([c.r, c.g, c.b, a], (i * 2 + k) * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  const m = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  m.frustumCulled = false;
  kit.scene.add(m);
  return { m, pos, geo, h: [] as [THREE.Vector3, THREE.Vector3][] };
}

// warp speed lines, carried by the camera
const WARP = 320;

type State = {
  cam: THREE.PerspectiveCamera;
  car: THREE.Group;
  rosso: Rosso;
  trails: ReturnType<typeof trail>[];
  thrust: ReturnType<typeof createThrust>;
  warp: { pos: Float32Array; geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial; seeds: { x: number; y: number; z: number; l: number }[] };
  prev: THREE.Vector3;
  speed: number;
  taps: number; // taps on the car already answered
  look: THREE.Vector3;
};

const ELS = ["t1", "t2", "t3", "t4", "black", "t5", "bar", "hint", "skip", "parol"] as const;

const SCENE: SceneDef<State, (typeof ELS)[number]> = {
  palette: PRINT,
  far: 400,
  pinned: true,
  grab: (s) => [s.car],
  els: ELS,
  build(kit) {
    const car = new THREE.Group();
    kit.scene.add(car);
    const rosso = buildRosso(kit);
    car.add(rosso.g);
    const pos = new Float32Array(WARP * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = kit.tint(new THREE.LineBasicMaterial({ transparent: true, opacity: 0 }), "ink");
    kit.cam.add(new THREE.LineSegments(geo, mat));
    const seeds = Array.from({ length: WARP }, () => {
      const a = Math.random() * 6.283;
      const r = 1.6 + Math.random() * 7;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.7, z: -Math.random() * 90, l: 1 + Math.random() * 4 };
    });
    return {
      cam: kit.cam,
      car,
      rosso,
      trails: [trail(kit, rosso.trail), trail(kit, rosso.trail)],
      thrust: createThrust(kit),
      warp: { pos, geo, mat, seeds },
      prev: new THREE.Vector3(),
      speed: 0,
      taps: 0,
      look: new THREE.Vector3(),
    };
  },
  frame(s, f) {
    const { car, cam } = s;
    const sh = shot(f.narrow ? SHOTS_NARROW : SHOTS, f.p);
    // intro: fly in from deep space when the page opens
    const intro = f.reduced ? 1 : clamp(f.time / 2.2);
    const e = 1 - Math.pow(1 - intro, 3);
    const flying = intro < 1 && f.p < 0.02;
    const cp = flying ? mix3(FLY_FROM, sh.car, e) : sh.car;
    const cr = flying ? mix3([0, -0.2, -0.6], sh.rot, e) : sh.rot;
    // the scroll's own motion drives warp and shake; a grab's pull is added after, so carrying
    // the car around doesn't punch the camera. Held, the idle bob and rock settle in the hand.
    const pulled = f.grab[0];
    const idle = 1 - pulled.hold;
    const hover = f.reduced ? 0 : Math.sin(f.time * 2.1) * 0.09 * (1 - ss(0.1, 0.25, f.p)) * idle;
    car.position.set(cp[0], cp[1] + hover, cp[2]);
    car.rotation.set(
      cr[0] + Math.sin(f.time * 1.3) * 0.03 * idle + Math.max(-0.2, Math.min(0.2, pulled.vel.y * 0.02)),
      cr[1],
      cr[2] + Math.sin(f.time * 1.7) * 0.04 * idle - Math.max(-0.2, Math.min(0.2, pulled.vel.x * 0.025)),
    );
    cam.position.set(sh.cam[0] + f.pointer.x * 0.5, sh.cam[1] - f.pointer.y * 0.3, sh.cam[2]);
    s.look.set(...sh.look);
    cam.lookAt(s.look);
    // speed drives the warp lines, the FOV punch and the shake
    if (f.dt > 0) s.speed += (clamp(car.position.distanceTo(s.prev) / f.dt / 60) - s.speed) * 0.12;
    s.prev.copy(car.position);
    car.position.add(pulled.off);
    const warp = f.reduced ? 0 : s.speed;
    cam.fov = 35 + warp * 16;
    cam.updateProjectionMatrix();
    if (warp > 0.35) {
      cam.position.x += (Math.random() - 0.5) * 0.04 * warp;
      cam.position.y += (Math.random() - 0.5) * 0.04 * warp;
    }
    const w = s.warp;
    w.mat.opacity = clamp(warp * 1.4) * 0.9;
    const adv = (14 + warp * 160) * f.dt;
    w.seeds.forEach((d, i) => {
      d.z += adv;
      if (d.z > -0.5) d.z = -90;
      const len = d.l * (0.3 + warp * 6);
      w.pos.set([d.x, d.y, d.z, d.x, d.y, d.z - len], i * 6);
    });
    w.geo.attributes.position.needsUpdate = true;
    // light trails and hover dots
    car.updateMatrixWorld();
    s.trails.forEach((t, k) => {
      const at = new THREE.Vector3(...s.rosso.tails[k]).applyMatrix4(car.matrixWorld);
      const up = new THREE.Vector3(0, 0.05, 0).transformDirection(car.matrixWorld).multiplyScalar(0.05);
      t.h.unshift([at, up]);
      if (t.h.length > TR) t.h.pop();
      for (let i = 0; i < TR; i++) {
        const [q, u] = t.h[Math.min(i, t.h.length - 1)];
        t.pos.set([q.x + u.x, q.y + u.y, q.z + u.z, q.x - u.x, q.y - u.y, q.z - u.z], i * 6);
      }
      t.geo.attributes.position.needsUpdate = true;
      (t.m.material as THREE.MeshBasicMaterial).opacity = f.reduced ? 0 : clamp(0.15 + warp * 2);
    });
    s.thrust.step(car, s.rosso.emit, f.dt, warp, !f.reduced);
    // a tap revs it, as on the parked car
    if (pulled.taps !== s.taps) {
      s.taps = pulled.taps;
      rev();
      addRev();
    }
    engine(Math.max(s.speed, Math.min(1, pulled.vel.length() / 12)));
  },
  overlay(el, { p }) {
    el.t1.style.opacity = String(p < 0.02 ? 1 : 1 - ss(0.05, 0.12, p));
    el.t1.style.pointerEvents = p < 0.1 ? "auto" : "none";
    el.t2.style.opacity = String(win(p, 0.13, 0.4, 0.06));
    el.t2.style.transform = `translate(-50%,-50%) scale(${(0.7 + ss(0.13, 0.4, p) * 0.7).toFixed(3)})`;
    el.t3.style.opacity = String(win(p, 0.42, 0.58));
    el.t3.style.transform = `translateY(${((1 - ss(0.42, 0.5, p)) * 40).toFixed(1)}px)`;
    const w4 = win(p, 0.6, 0.82, 0.03);
    el.t4.style.opacity = w4 > 0 ? "1" : "0";
    el.t4.dataset.on = String(w4 > 0.5);
    el.black.style.opacity = String(ss(0.86, 0.96, p));
    el.t5.style.opacity = String(ss(0.93, 0.99, p));
    progressBar(el.bar, p);
    // the parol is winched up out of the shot as the car leaves
    const up = ss(0.01, 0.09, p);
    el.parol.style.transform = `translateY(${(-up * 40).toFixed(2)}svh)`;
    el.parol.style.visibility = up < 1 ? "visible" : "hidden";
    el.hint.style.opacity = String(1 - ss(0, 0.04, p));
    const skip = 1 - ss(0.84, 0.9, p);
    el.skip.style.opacity = String(skip);
    el.skip.style.pointerEvents = skip > 0.5 ? "auto" : "none";
  },
};

// In the holidays Rosso brings a Christmas tree home on its roof, all the way through the sequence.
const HOLIDAY_SCENE: typeof SCENE = {
  ...SCENE,
  build(kit) {
    const s = SCENE.build(kit);
    loadTree(kit, s.rosso.g);
    return s;
  },
};

const btn =
  "inline-flex min-h-[46px] items-center rounded-[10px] border px-5 text-[15px] font-semibold no-underline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-current";

export function HeroRosso({ holiday }: { holiday: boolean }) {
  const root = useRef<HTMLElement>(null);
  const host = useRef<HTMLDivElement>(null);
  useScrollScene(holiday ? HOLIDAY_SCENE : SCENE, root, host);

  return (
    <section id="top" ref={root} aria-label="Intro" data-autoplay="12" className="relative h-[600vh] bg-paper text-ink">
      <div className="sticky top-0 h-lvh overflow-hidden">
        <div className="pointer-events-none absolute inset-0 z-[1]">
          <div
            data-el="t2"
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 whitespace-nowrap text-[clamp(80px,19vw,320px)] leading-none font-black tracking-[-.06em] text-transparent opacity-0 will-change-[opacity,transform] [-webkit-text-stroke:2px_var(--color-ink,#111)] [font-variation-settings:'wdth'_151] [transform:translate(-50%,-50%)]"
          >
            {HERO_COPY.mark}
          </div>
        </div>
        <div ref={host} aria-hidden="true" className="absolute inset-0 z-[2]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-svh">
          <div
            data-el="t1"
            className="pointer-events-auto absolute top-1/2 left-[max(4vw,16px)] w-[min(560px,90vw)] -translate-y-1/2 max-[700px]:top-auto max-[700px]:bottom-[calc(6vh+64px)] max-[700px]:translate-y-0"
          >
            <h1 className="m-0 text-[clamp(52px,8.4vw,128px)] leading-[.86] font-semibold tracking-[-.055em]">{PERSON.name}</h1>
            <p className="mt-[22px] mb-[26px] max-w-[28em] text-[clamp(16px,1.4vw,20px)] leading-[1.55] text-mute">{PERSON.headline}</p>
            <div className="flex flex-wrap gap-3">
              <a href="#projects" className={`${btn} border-ink bg-ink text-paper`}>
                See my work
              </a>
              <a href={LINKS.resume} download={LINKS.resumeFileName} className={`${btn} border-line bg-paper text-ink`}>
                Download CV
              </a>
            </div>
          </div>
          <div
            data-el="t3"
            className="absolute bottom-[12vh] left-[max(4vw,16px)] w-[min(560px,90vw)] opacity-0 will-change-[opacity,transform]"
          >
            <h2 className="m-0 text-[clamp(34px,4.6vw,64px)] leading-[.95] font-semibold tracking-[-.045em] whitespace-pre-line">
              {HERO_COPY.agents.title}
            </h2>
            <p className="mt-3.5 text-[17px] leading-[1.55] text-mute">{HERO_COPY.agents.sub}</p>
          </div>
          <div
            data-el="t4"
            data-on="false"
            className="group absolute inset-x-0 top-[13vh] grid grid-cols-3 gap-4 px-[max(4vw,16px)] opacity-0 max-[700px]:top-[10vh] max-[700px]:grid-cols-1"
          >
            {HERO_STATS.map((s, i) => (
              <div
                key={s.label}
                className={`flex translate-y-[30px] flex-col opacity-0 transition-[opacity,translate] duration-400 group-data-[on=true]:translate-y-0 group-data-[on=true]:opacity-100 motion-reduce:transition-none ${["", "group-data-[on=true]:delay-100", "group-data-[on=true]:delay-200"][i]}`}
              >
                <b className="text-[clamp(34px,5vw,72px)] leading-none font-semibold tracking-[-.05em] tabular-nums max-[700px]:text-[40px]">
                  {s.value}
                </b>
                <span className="text-[15px] text-mute">{s.label}</span>
              </div>
            ))}
          </div>
          <div data-el="hint" className="absolute bottom-7 left-1/2 max-[700px]:bottom-[88px] -translate-x-1/2 font-mono text-[12px] whitespace-nowrap text-mute">
            scroll<span className="max-[380px]:hidden [[data-dragged]_&]:hidden"> · grab Rosso</span> · tap to rev
            <RevCount />
          </div>
        </div>
        <div data-el="parol" className="pointer-events-none absolute inset-0 z-[3]">
          {holiday && <HeroParol />}
        </div>
        {/* the cut into Agents; at night a lifted surface, so it still reads as a change of scene */}
        <div data-el="black" className="pointer-events-none absolute inset-0 z-[4] bg-[#0a0a0a] opacity-0 dark:bg-[#141416]" />
        <div data-el="t5" className="pointer-events-none absolute top-1/2 left-[max(4vw,16px)] z-[5] -translate-y-1/2 text-white opacity-0">
          <h2 className="m-0 text-[clamp(44px,7vw,112px)] leading-[.9] font-semibold tracking-[-.05em] whitespace-pre-line">
            {HERO_COPY.cut.title}
          </h2>
          <p className="mt-4 text-[17px] text-[#a1a1aa]">{HERO_COPY.cut.sub}</p>
        </div>
        <a
          href="#agents"
          data-scroll-fast
          data-el="skip"
          className="absolute top-[72px] right-[max(4vw,16px)] z-[6] inline-flex min-h-11 min-w-11 items-center px-2 font-mono text-[12px] text-mute underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-current"
        >
          Skip intro
        </a>
        <div data-el="bar" className="absolute bottom-0 left-0 z-[6] h-[3px] w-0 bg-ink" />
      </div>
    </section>
  );
}
