"use client";

import { useRef } from "react";
import * as THREE from "three";
import { onRise } from "@/lib/sfx";
import { PROJECTS, PROJECTS_COPY, PROJECT_STATS } from "@/lib/portfolio";
import {
  PRINT,
  clamp,
  logLerp,
  lr,
  mix3,
  progressBar,
  span,
  ss,
  useScrollScene,
  win,
  type Kit,
  type SceneDef,
  type Vec3,
} from "@/lib/three/ink";
import { ROSSO_RED } from "@/lib/three/rosso";
import { Legible } from "@/lib/emphasis";

// The beats over the 300vh track, by scroll progress:
//   0     the arm unfolds beside the section title
//   C0    five pick-and-place cycles, one per project, counted as each lands on the belt
//   .47   pull back over the factory line, with the numbers across the top
//   .68   swing back in, wind up and throw the last block into the lens
//   HIT   the block's face fills the frame; the cut panel in the same colour takes over
//   1     the scene unpins and the panel scrolls up, the project cards right behind it
const C0 = 0.12; // first block cycle starts
const CL = 0.07; // one block cycle
const RELEASE = 0.785;
const HIT = 0.84;

// Shot list: the camera circles a target, in spherical coords.
type Shot = { p: number; tgt: Vec3; az: number; el: number; d: number };
const SHOTS: readonly Shot[] = [
  { p: 0, tgt: [-1.6, 2.6, 0], az: 0.5, el: 0.22, d: 15 },
  { p: 0.1, tgt: [-0.5, 2.6, 0], az: 0.35, el: 0.3, d: 13 },
  { p: 0.3, tgt: [0, 2.4, 0], az: -0.6, el: 0.32, d: 12 },
  { p: 0.47, tgt: [-1, 2.2, 0], az: -1.3, el: 0.28, d: 13 },
  { p: 0.56, tgt: [0, 2, 0], az: -1.7, el: 0.42, d: 48 },
  { p: 0.66, tgt: [0, 2, 0], az: -2.1, el: 0.55, d: 70 },
  { p: 0.74, tgt: [0, 3.4, 0], az: 0, el: 0.26, d: 12 },
  { p: 1, tgt: [0, 3.4, 0], az: 0, el: 0.24, d: 11.5 },
];
// phones: pull back so the whole arm and the belt tags fit the tall frame, below the top text
const NARROW: Partial<Shot>[] = [{ tgt: [1, 5, 0], d: 21 }, { tgt: [0, 4, 0], d: 19 }, { tgt: [0, 3.6, 0], d: 19 }, { tgt: [-1, 3.4, 0], d: 19 }];
const SHOTS_NARROW: readonly Shot[] = SHOTS.map((k, i) => ({ ...k, ...NARROW[i] }));

function shot(keys: readonly Shot[], p: number) {
  const { a, b, t } = span(keys, p);
  return { tgt: mix3(a.tgt, b.tgt, t), az: lr(a.az, b.az, t), el: lr(a.el, b.el, t), d: logLerp(a.d, b.d, t) };
}

// arm poses: [yaw, shoulder, elbow, wrist, grip]
type Pose = readonly number[];
const P: Record<"fold" | "hold" | "pick" | "place" | "wind" | "whip", Pose> = {
  fold: [0, 0.15, -2.5, -1.3],
  hold: [0.2, -0.35, -1.15, -0.7],
  pick: [-0.45, -0.75, -0.95, -0.75, 0.6],
  place: [1.57, -0.75, -0.95, -0.75, 0.6],
  wind: [0.1, 0.45, -0.3, 0.5],
  whip: [0.1, -1.05, -0.55, -0.9, 1],
};
const lp = (a: Pose, b: Pose, t: number): Pose => a.map((v, i) => v + ((b[i] ?? 0) - v) * t);
// how many project blocks sit on the belt at p
const landed = (p: number) => clamp(Math.floor((p - C0) / CL + 0.25), 0, PROJECTS.length);
// arm moves so far: each cycle reaches for a block (u 0) and swings it to the belt (u .35)
const moves = (p: number) => {
  const c = (p - C0) / CL;
  return c < 0 ? 0 : Math.min(PROJECTS.length * 2, Math.floor(c) * 2 + (c % 1 < 0.35 ? 1 : 2));
};
const pad = (n: number) => String(n).padStart(2, "0");

function makeArm(kit: Kit, body: THREE.Material, dark: THREE.Material) {
  const { part, solid } = kit;
  const flat: Vec3 = [1, 1, 1];
  const root = new THREE.Group();
  part(new THREE.CylinderGeometry(1.1, 1.25, 0.4, 40), dark, root, [0, 0.2, 0]);
  const yaw = new THREE.Group();
  yaw.position.y = 0.4;
  root.add(yaw);
  part(new THREE.CylinderGeometry(0.75, 0.8, 0.55, 40), body, yaw, [0, 0.28, 0]);
  const sh = new THREE.Group();
  sh.position.y = 0.95;
  yaw.add(sh);
  part(new THREE.SphereGeometry(0.48, 32, 20), body, sh);
  part(new THREE.CylinderGeometry(0.2, 0.2, 1.25, 24), solid, sh, [0, 0, 0], [Math.PI / 2, 0, 0], flat, false);
  part(new THREE.CapsuleGeometry(0.3, 2.2, 8, 24), body, sh, [0, 1.45, 0]);
  const el = new THREE.Group();
  el.position.y = 2.9;
  sh.add(el);
  part(new THREE.SphereGeometry(0.38, 32, 20), body, el);
  part(new THREE.CylinderGeometry(0.16, 0.16, 1, 24), solid, el, [0, 0, 0], [Math.PI / 2, 0, 0], flat, false);
  part(new THREE.CapsuleGeometry(0.22, 1.8, 8, 24), body, el, [0, 1.15, 0]);
  const wr = new THREE.Group();
  wr.position.y = 2.3;
  el.add(wr);
  part(new THREE.SphereGeometry(0.25, 24, 16), dark, wr);
  part(new THREE.BoxGeometry(0.55, 0.22, 0.42), body, wr, [0, 0.28, 0]);
  const f1 = part(new THREE.BoxGeometry(0.08, 0.42, 0.3), body, wr, [0.2, 0.55, 0]);
  const f2 = part(new THREE.BoxGeometry(0.08, 0.42, 0.3), body, wr, [-0.2, 0.55, 0]);
  const tip = new THREE.Object3D();
  tip.position.y = 0.78;
  wr.add(tip);
  return { root, yaw, sh, el, wr, tip, f1, f2 };
}
type Arm = ReturnType<typeof makeArm>;

function pose(a: Arm, q: Pose) {
  a.yaw.rotation.y = q[0];
  a.sh.rotation.z = q[1];
  a.el.rotation.z = q[2];
  a.wr.rotation.z = q[3];
  const g = q[4] ?? 0;
  a.f1.position.x = 0.2 + g * 0.08;
  a.f2.position.x = -0.2 - g * 0.08;
}
function tipAt(a: Arm, q: Pose) {
  pose(a, q);
  a.root.updateMatrixWorld(true);
  return a.tip.getWorldPosition(new THREE.Vector3());
}

type State = {
  cam: THREE.PerspectiveCamera;
  arm: Arm;
  pickPt: THREE.Vector3;
  placePt: THREE.Vector3;
  beltY: number;
  belt: THREE.Group;
  crew: { a: Arm; b: THREE.Group; ph: number }[];
  blocks: THREE.Group[];
  throwB: THREE.Group;
};

const ELS = ["t2", "intro", "count", "n", "tags", "stats", "cut", "cutText", "bar"] as const;
const tv = new THREE.Vector3();
const tip = new THREE.Vector3();
const tgt = new THREE.Vector3();
const lens = new THREE.Vector3();
const spin = new THREE.Quaternion();
const eul = new THREE.Euler();
const FLY_IN = new THREE.Vector3(30, 16, 26);
// where the thrown block stops: its front face 0.15 from the lens, past every frame edge
const LENS_D = 0.45;

const SCENE: SceneDef<State, (typeof ELS)[number]> = {
  palette: PRINT,
  far: 600,
  pinned: true,
  grab: (s) => s.blocks,
  els: ELS,
  build(kit) {
    const { scene, part, solid } = kit;
    const body = kit.ink(1);
    const dark = kit.ink(0.75);
    const flat: Vec3 = [1, 1, 1];
    // floor grid for depth; white lines tinted by the material so the theme can recolour them
    const grid = new THREE.GridHelper(400, 160, 0xffffff, 0xffffff);
    kit.tint(grid.material as THREE.LineBasicMaterial, "line");
    scene.add(grid);
    const arm = makeArm(kit, body, dark);
    scene.add(arm.root);
    const pickPt = tipAt(arm, P.pick);
    const placePt = tipAt(arm, P.place);
    // conveyor belt along X through the place point
    const beltY = placePt.y - 0.42;
    const belt = new THREE.Group();
    scene.add(belt);
    part(new THREE.BoxGeometry(400, 0.18, 1.3), dark, belt, [0, beltY - 0.09, placePt.z]);
    const leg = new THREE.BoxGeometry(0.12, beltY - 0.18, 0.12);
    for (let x = -198; x < 200; x += 6) part(leg, body, belt, [x, (beltY - 0.18) / 2, placePt.z + 0.5], [0, 0, 0], flat, false);
    // the factory line
    const cube = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const crew: State["crew"] = [];
    for (let i = 1; i <= 6; i++)
      for (const s of [-1, 1]) {
        const a = makeArm(kit, body, dark);
        a.root.position.x = s * i * 7;
        scene.add(a.root);
        crew.push({ a, b: part(cube, i % 2 ? solid : body, scene), ph: i * 0.7 + (s > 0 ? 0 : 0.35) });
      }
    // project blocks; the champion prints in Rosso red
    const red = kit.ink(1.05, { print: ROSSO_RED });
    const blocks = PROJECTS.map((_, i) => part(cube, i === 0 ? red : body, scene));
    // the thrown block is flat ink, so the frame it fills matches the cut panel exactly
    const throwB = part(cube, solid, scene);
    return { cam: kit.cam, arm, pickPt, placePt, beltY, belt, crew, blocks, throwB };
  },
  frame(s, f) {
    const { p, time, reduced } = f;
    const { arm, cam } = s;
    // camera first: the thrown block homes on the lens as it is this frame
    const sh = shot(f.narrow ? SHOTS_NARROW : SHOTS, p);
    tgt.set(...sh.tgt);
    const az = sh.az + f.pointer.x * 0.3;
    const el = clamp(sh.el - f.pointer.y * 0.12, -0.1, 1.4);
    cam.position.set(tgt.x + Math.sin(az) * Math.cos(el) * sh.d, tgt.y + Math.sin(el) * sh.d, tgt.z + Math.cos(az) * Math.cos(el) * sh.d);
    cam.lookAt(tgt);
    cam.fov = 35 + ss(RELEASE, HIT, p) * 22;
    cam.updateProjectionMatrix();
    if (p > RELEASE - 0.015 && p < HIT && !reduced) {
      cam.position.x += (Math.random() - 0.5) * 0.08;
      cam.position.y += (Math.random() - 0.5) * 0.08;
    }
    cam.updateMatrixWorld();
    // main arm: unfold, five pick-and-place cycles, rest, then wind up and throw
    const intro = reduced ? 1 : clamp((time - 0.2) / 2);
    const idle = reduced ? 0 : Math.sin(time * 1.4) * 0.05;
    const hold = [P.hold[0] + idle, P.hold[1] + idle * 0.5, P.hold[2], P.hold[3]];
    const end = C0 + CL * s.blocks.length;
    let q: Pose;
    if (p < C0) q = lp(lp(P.fold, hold, ss(0, 1, intro)), P.place, ss(0.04, C0, p));
    else if (p < end) {
      const u = ((p - C0) / CL) % 1;
      q = u < 0.35 ? lp(P.place, P.pick, ss(0, 0.35, u)) : u < 0.75 ? lp(P.pick, P.place, ss(0.35, 0.75, u)) : P.place;
    } else if (p < 0.68) q = lp(P.place, hold, ss(end, 0.52, p));
    else q = p < 0.76 ? lp(hold, P.wind, ss(0.68, 0.76, p)) : lp(P.wind, P.whip, ss(0.76, RELEASE + 0.005, p));
    pose(arm, q);
    arm.root.updateMatrixWorld(true);
    const k = Math.max(0.001, ss(0.03, 0.13, p));
    s.belt.scale.set(k, 1, 1);
    s.belt.visible = p > 0.03;
    arm.tip.getWorldPosition(tip);
    // blocks fly in, ride the gripper, then the belt
    s.blocks.forEach((b, i) => {
      const a = C0 + i * CL;
      const u = (p - a) / CL;
      b.visible = u >= 0;
      if (u < 0) return;
      if (u < 0.35) {
        const t = ss(0, 0.35, u);
        b.position.lerpVectors(tv.copy(s.pickPt).add(FLY_IN), s.pickPt, 1 - Math.pow(1 - t, 3));
        b.rotation.set(t * 6, t * 4, 0);
      } else if (u < 0.75) {
        b.position.copy(tip);
        b.rotation.set(0, arm.yaw.rotation.y, 0);
      } else {
        b.position.set(s.placePt.x - (p - (a + 0.75 * CL)) * 90, s.beltY + 0.3, s.placePt.z);
        b.rotation.set(0, 0, 0);
      }
      const g = f.grab[i];
      b.position.add(g.off);
      b.rotation.x += g.off.y * 0.9;
      b.rotation.z -= g.off.x * 0.9;
    });
    // throw block: held through the wind-up, released, then it tumbles into the lens and squares
    // up to it, so its face covers the whole frame by HIT
    s.throwB.visible = p > 0.62;
    if (p < RELEASE) {
      s.throwB.position.copy(tip);
      s.throwB.rotation.set(0, arm.yaw.rotation.y, 0);
    } else {
      const t = ss(RELEASE, HIT, p);
      lens.copy(cam.position).add(cam.getWorldDirection(tv).multiplyScalar(LENS_D));
      s.throwB.position.lerpVectors(tip, lens, t * t);
      spin.setFromEuler(eul.set(t * 5, t * 7, t * 2));
      s.throwB.quaternion.slerpQuaternions(spin, cam.quaternion, ss(0.55, 1, t));
    }
    // the crew loops on the clock
    const crewOn = p > 0.42 && p < 0.72;
    s.crew.forEach((c) => {
      c.a.root.visible = c.b.visible = crewOn;
      if (!crewOn) return;
      const u = (time * 0.35 + c.ph) % 1;
      pose(c.a, u < 0.5 ? lp(P.pick, P.place, ss(0, 0.5, u)) : lp(P.place, P.pick, ss(0.5, 1, u)));
      c.a.root.updateMatrixWorld(true);
      c.a.tip.getWorldPosition(c.b.position);
      c.b.rotation.y = c.a.yaw.rotation.y;
    });
  },
  overlay(el, f, s) {
    const { p } = f;
    el.intro.style.opacity = String(1 - ss(0.09, 0.13, p));
    el.t2.style.opacity = String(win(p, 0.12, 0.47, 0.05));
    el.t2.style.transform = `translate(-50%,-50%) scale(${(0.85 + ss(0.12, 0.47, p) * 0.35).toFixed(3)})`;
    el.count.style.opacity = String(win(p, 0.12, 0.5, 0.03));
    el.n.textContent = pad(landed(p));
    onRise("arm-moves", moves(p), "servo");
    onRise("arm-landed", landed(p), "clunk");
    onRise("arm-throw", Number(p >= RELEASE), "throw");
    onRise("arm-hit", Number(p >= HIT), "impact");
    const st = win(p, 0.52, 0.7, 0.02);
    el.stats.style.opacity = st > 0 ? "1" : "0";
    el.stats.dataset.on = String(st > 0.5);
    el.cut.style.opacity = String(ss(HIT, HIT + 0.01, p));
    const ct = ss(0.86, 0.9, p);
    el.cutText.style.opacity = String(ct);
    el.cutText.style.transform = `translateY(${((1 - ct) * 28).toFixed(1)}px)`;
    progressBar(el.bar, p);
    const tags = el.tags.children;
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i] as HTMLElement;
      const u = (p - (C0 + i * CL)) / CL;
      if (!s || u <= 0.35 || p >= 0.49) {
        t.style.opacity = "0";
        continue;
      }
      tv.copy(s.blocks[i].position).project(s.cam);
      t.style.opacity = tv.z < 1 ? "1" : "0";
      t.style.left = `${(tv.x * 0.5 + 0.5) * f.width}px`;
      t.style.top = `${(-tv.y * 0.5 + 0.5) * f.height}px`;
    }
  },
};

const gutter = "left-[max(4vw,16px)]";

export function ProjectsAssembly() {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  useScrollScene(SCENE, root, host);
  const { cut } = PROJECTS_COPY;

  return (
    <div ref={root} data-autoplay="8" className="relative h-[300vh] bg-paper text-ink">
      <div className="sticky top-0 h-lvh overflow-hidden">
        <div className="pointer-events-none absolute inset-0 z-[1]">
          <div
            data-el="t2"
            aria-hidden="true"
            className="absolute top-[40%] left-1/2 whitespace-nowrap text-[clamp(70px,16vw,260px)] leading-none font-black tracking-[-.06em] text-transparent opacity-0 will-change-[opacity,transform] [-webkit-text-stroke:2px_var(--color-ink,#111)] [font-variation-settings:'wdth'_151] [transform:translate(-50%,-50%)]"
          >
            {PROJECTS_COPY.mark}
          </div>
        </div>
        <div ref={host} aria-hidden="true" className="absolute inset-0 z-[2]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-svh">
          <div
            data-el="intro"
            className={`absolute top-1/2 ${gutter} w-[min(540px,40vw)] -translate-y-1/2 max-[700px]:top-[11vh] max-[700px]:w-[calc(100vw-32px)] max-[700px]:translate-y-0`}
          >
            <p className="m-0 font-mono text-[12px] tracking-[.14em] text-mute">{PROJECTS_COPY.label}</p>
            <h2 className="mt-3 text-[clamp(34px,4.6vw,64px)] leading-[.95] font-semibold tracking-[-.045em]">{PROJECTS_COPY.title}</h2>
          </div>
          <div
            data-el="count"
            aria-hidden="true"
            className={`absolute bottom-[8vh] ${gutter} flex items-baseline gap-3 opacity-0 max-[700px]:top-[11vh] max-[700px]:bottom-auto`}
          >
            <span data-el="n" className="text-[clamp(56px,8vw,120px)] leading-[.9] font-semibold tracking-[-.06em] tabular-nums">
              00
            </span>
            <span className="font-mono text-[13px] text-mute">
              / {pad(PROJECTS.length)} {PROJECTS_COPY.counted}
            </span>
          </div>
          <div data-el="tags">
            {PROJECTS.map((pr) => (
              <div
                key={pr.id}
                className="absolute -mt-[34px] -translate-x-1/2 -translate-y-full rounded-full border-[1.5px] border-ink bg-paper px-2.5 py-[5px] text-[14px] font-semibold whitespace-nowrap opacity-0 transition-opacity duration-250"
              >
                <Legible text={pr.title} />
                <span className="ml-1.5 font-normal text-mute max-[700px]:hidden">{pr.blockTag}</span>
              </div>
            ))}
          </div>
          <div
            data-el="stats"
            data-on="false"
            className="group absolute inset-x-0 top-0 grid grid-cols-3 gap-4 transition-opacity duration-300 motion-reduce:transition-none bg-linear-to-b from-paper from-55% to-transparent px-[max(4vw,16px)] pt-[13vh] pb-[12vh] opacity-0 [text-shadow:0_0_10px_var(--color-paper),0_0_22px_var(--color-paper)] max-[700px]:gap-2 max-[700px]:pt-[11vh]"
          >
            {PROJECT_STATS.map((s, i) => (
              <div
                key={s.label}
                className={`flex translate-y-[30px] flex-col opacity-0 transition-[opacity,translate] duration-400 group-data-[on=true]:translate-y-0 group-data-[on=true]:opacity-100 motion-reduce:transition-none ${["", "group-data-[on=true]:delay-100", "group-data-[on=true]:delay-200"][i]}`}
              >
                <b className="text-[clamp(34px,5vw,72px)] leading-none font-semibold tracking-[-.05em] tabular-nums max-[700px]:text-[26px]">
                  {s.value}
                </b>
                <span className="text-[15px] text-mute max-[700px]:mt-1 max-[700px]:text-[12px] max-[700px]:leading-[1.3]">{s.label}</span>
              </div>
            ))}
          </div>
        </div>
        {/* the cut: the thrown block's colour (ink) fills the stage, then scrolls up with it into the cards */}
        <div data-el="cut" className="absolute inset-0 z-[7] flex items-center bg-ink px-[max(4vw,16px)] text-paper opacity-0">
          <div data-el="cutText" className="opacity-0">
            <p className="m-0 text-[clamp(48px,11vw,176px)] leading-[.9] font-semibold tracking-[-.055em]">{cut.title}</p>
            <p className="mt-5 text-[clamp(18px,2vw,26px)] leading-[1.4] opacity-70">{cut.sub}</p>
          </div>
        </div>
        <div data-el="bar" className="absolute bottom-0 left-0 z-[6] h-[3px] w-0 bg-ink" />
      </div>
    </div>
  );
}
