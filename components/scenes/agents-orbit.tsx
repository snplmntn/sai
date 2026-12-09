"use client";

import { useRef } from "react";
import * as THREE from "three";
import { play } from "@/lib/sfx";
import { AGENTS, AGENTS_COPY, AGENT_ROLES } from "@/lib/portfolio";
import { NIGHT, clamp, progressBar, logLerp, lr, mix3, span, ss, useScrollScene, win, type Kit, type SceneDef, type Vec3 } from "@/lib/three/ink";

const ROSSO = "#e0151d";
const BEAMS = 72;
const EARTH = new THREE.Vector3(0, -52, -30);
const ER = 44;

// Shot list over the 250vh track: the camera circles the satellite at a target, in spherical coords.
type Shot = { p: number; tgt: Vec3; az: number; el: number; d: number };
const SHOTS: readonly Shot[] = [
  { p: 0, tgt: [0.4, 0.7, 0], az: -0.6, el: 0.14, d: 11 },
  { p: 0.16, tgt: [0, 0.6, 0], az: -3.4, el: 0.35, d: 7.5 },
  { p: 0.3, tgt: [-2.8, -3, -6], az: -5.9, el: 0.28, d: 21 },
  { p: 0.5, tgt: [-2, -5, -10], az: -6.6, el: 0.36, d: 30 },
  { p: 0.7, tgt: [0, -40, -30], az: -7.1, el: 0.55, d: 150 },
  { p: 1, tgt: [0, -40, -30], az: -7.5, el: 0.45, d: 160 },
];
// phones: the frame is tall, so the satellite sits below the top-anchored text
const NARROW: Partial<Shot>[] = [
  { tgt: [0, 0.6, 0], d: 22 },
  { d: 13 },
  { tgt: [0, 2.2, -2], d: 24 },
  { tgt: [0, 0, -8], d: 36 },
  { tgt: [0, -44, -30], d: 290 }, // back far enough that all three orbits fit across
  { tgt: [0, -44, -30], d: 300 },
];
const SHOTS_NARROW: readonly Shot[] = SHOTS.map((k, i) => ({ ...k, ...NARROW[i] }));
const SAT: Vec3 = [0, 0.6, 0];
// beams light up one tool at a time while the camera pulls back
const beamsAt = (p: number) => Math.round(ss(0.28, 0.5, p) * BEAMS);
// Scroll says how many beams should be out; each one then flies on its own clock, so a fast
// scroll still lands them one after another. A beam leaves once the one before it is a few
// steps along, and pulls back in reverse order when the visitor scrolls up.
const FLIGHT = 0.7; // seconds from the satellite to the ground
const STAGGER = 0.1; // how far along the previous beam must be before the next one leaves
const RIPPLES = 12; // landing rings in flight at once
const RIPPLE_DOTS = 28;
const RIPPLE_LIFE = 1.1;

// the constellation: orbit radius, tilt, phase; one per agent, labelled with its short role (AGENT_ROLES)
const RINGS: readonly [number, number, number][] = [
  [ER + 14, 0.35, 0],
  [ER + 20, -0.25, 1.2],
  [ER + 27, 0.12, 2.4],
];

function shot(keys: readonly Shot[], p: number) {
  const { a, b, t } = span(keys, p);
  return { tgt: mix3(a.tgt, b.tgt, t), az: lr(a.az, b.az, t), el: lr(a.el, b.el, t), d: logLerp(a.d, b.d, t) };
}

function satellite(kit: Kit, white: THREE.Material, scale = 1) {
  const s = new THREE.Group();
  s.scale.setScalar(scale);
  const { part, solid } = kit;
  part(new THREE.BoxGeometry(1.1, 1.3, 1.1), kit.ink(1), s);
  part(new THREE.BoxGeometry(1.12, 0.5, 1.12), kit.ink(0.7), s, [0, -0.42, 0], [0, 0, 0], [1, 1, 1], false);
  part(new THREE.CylinderGeometry(0.05, 0.05, 0.8, 10), kit.ink(1), s, [0, 0.95, 0]);
  part(new THREE.SphereGeometry(0.55, 32, 12, 0, Math.PI * 2, 0, 1.1), kit.ink(1), s, [0, 1.5, 0], [Math.PI, 0, 0]);
  part(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), solid, s, [0, 1.55, 0], [0, 0, 0], [1, 1, 1], false);
  const wings: THREE.Group[] = [];
  const cells: { g: THREE.Group; c: number }[] = [];
  for (const side of [-1, 1]) {
    part(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10), kit.ink(1), s, [side * 1, 0, 0], [0, 0, Math.PI / 2]);
    const w = new THREE.Group();
    w.position.set(side * 1.45, 0, 0);
    s.add(w);
    wings.push(w);
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 8; c++) {
        const lit = Math.random() < 0.35;
        const g = part(new THREE.BoxGeometry(0.42, 0.05, 0.4), lit ? solid : white, w, [side * (c * 0.46 + 0.23), 0, (r - 1.5) * 0.44]);
        cells.push({ g, c });
      }
    w.rotation.x = 0.25;
  }
  return { s, wings, cells };
}

type State = {
  cam: THREE.PerspectiveCamera;
  earth: THREE.Group;
  sat: ReturnType<typeof satellite>;
  minis: ReturnType<typeof satellite>[];
  rings: THREE.Mesh[];
  beamPos: Float32Array;
  beamGeo: THREE.BufferGeometry;
  hitPos: Float32Array;
  hitGeo: THREE.BufferGeometry;
  hitMat: THREE.PointsMaterial;
  targets: THREE.Vector3[];
  flight: Float32Array; // 0 (in the satellite) → 1 (landed), per beam
  landed: number;
  ripples: { g: THREE.Points; mat: THREE.PointsMaterial; beam: number; age: number }[];
  nextRipple: number;
  packetPos: Float32Array;
  packetGeo: THREE.BufferGeometry;
};

const ELS = ["t2", "t3", "count", "n", "tags", "t4", "bar"] as const;
const UP = new THREE.Vector3(0, 1, 0);
const X = new THREE.Vector3(1, 0, 0);
const tv = new THREE.Vector3();
const tip = new THREE.Vector3();
const tgt = new THREE.Vector3();
const site = new THREE.Vector3();
const normal = new THREE.Vector3();
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const fract = (x: number) => x - Math.floor(x);

// a beam touches down: a ring spreads from its site and the agent ping sounds, climbing a
// little through a run of landings
function land(s: State, beam: number) {
  const r = s.ripples[s.nextRipple];
  s.nextRipple = (s.nextRipple + 1) % RIPPLES;
  r.beam = beam;
  r.age = 0;
  play("ping", 1 + (beam % 8) * 0.05);
}

const SCENE: SceneDef<State, (typeof ELS)[number]> = {
  palette: NIGHT,
  far: 800,
  pinned: true,
  grab: (s) => [s.sat.s, ...s.minis.map((m) => m.s)],
  els: ELS,
  build(kit) {
    const { scene } = kit;
    // Earth: a halftone sphere under a turning wire globe
    const earth = new THREE.Group();
    earth.position.copy(EARTH);
    scene.add(earth);
    const globe = new THREE.SphereGeometry(ER, 96, 64);
    earth.add(new THREE.Mesh(globe, kit.ink(0.95, { dot: 6.5 })));
    earth.add(
      new THREE.LineSegments(
        new THREE.WireframeGeometry(new THREE.SphereGeometry(ER * 1.003, 36, 18)),
        kit.tint(new THREE.LineBasicMaterial({ transparent: true, opacity: 0.18 }), "ink"),
      ),
    );
    earth.add(new THREE.Mesh(globe, kit.outline));

    const white = kit.ink(1.25);
    const sat = satellite(kit, white);
    scene.add(sat.s);
    const rings: THREE.Mesh[] = [];
    const minis = RINGS.map(([r, tilt]) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 6, 200), kit.solid);
      ring.rotation.x = Math.PI / 2 + tilt;
      ring.position.copy(EARTH);
      scene.add(ring);
      rings.push(ring);
      const m = satellite(kit, white, 0.9);
      m.wings.forEach((w) => (w.rotation.x = 0.25));
      scene.add(m.s);
      return m;
    });

    // 72 beams to Earth, each ending in a hit dot
    const beamPos = new Float32Array(BEAMS * 6);
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute("position", new THREE.BufferAttribute(beamPos, 3));
    const beams = new THREE.LineSegments(beamGeo, new THREE.LineBasicMaterial({ color: ROSSO, transparent: true, opacity: 0.75 }));
    beams.frustumCulled = false;
    scene.add(beams);
    const targets = Array.from({ length: BEAMS }, (_, i) => {
      const a = (i / BEAMS) * Math.PI * 2 * 3.1 + Math.random() * 0.4;
      const lat = 0.15 + Math.random() * 0.55;
      return new THREE.Vector3(Math.cos(a) * Math.sin(lat), Math.cos(lat), Math.sin(a) * Math.sin(lat)).multiplyScalar(ER);
    });
    const hitPos = new Float32Array(BEAMS * 3);
    const hitGeo = new THREE.BufferGeometry();
    hitGeo.setAttribute("position", new THREE.BufferAttribute(hitPos, 3));
    const hitMat = new THREE.PointsMaterial({ size: 0.9, map: kit.dotTex, transparent: true, alphaTest: 0.5, color: ROSSO });
    const hits = new THREE.Points(hitGeo, hitMat);
    hits.frustumCulled = false;
    scene.add(hits);

    // landing rings: a circle of halftone dots that spreads over the surface around a new site
    const ring = new Float32Array(RIPPLE_DOTS * 3);
    for (let i = 0; i < RIPPLE_DOTS; i++) {
      const a = (i / RIPPLE_DOTS) * Math.PI * 2;
      ring.set([Math.cos(a), Math.sin(a), 0], i * 3);
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute("position", new THREE.BufferAttribute(ring, 3));
    const ripples = Array.from({ length: RIPPLES }, () => {
      const mat = new THREE.PointsMaterial({ size: 0.55, map: kit.dotTex, transparent: true, alphaTest: 0.3, color: ROSSO, depthWrite: false });
      const g = new THREE.Points(ringGeo, mat);
      g.visible = false;
      scene.add(g);
      return { g, mat, beam: -1, age: RIPPLE_LIFE };
    });

    // packets of light running down the live beams
    const packetPos = new Float32Array(BEAMS * 3).fill(-999);
    const packetGeo = new THREE.BufferGeometry();
    packetGeo.setAttribute("position", new THREE.BufferAttribute(packetPos, 3));
    const packets = new THREE.Points(packetGeo, kit.tint(new THREE.PointsMaterial({ size: 0.42, map: kit.dotTex, transparent: true, alphaTest: 0.5 }), "ink"));
    packets.frustumCulled = false;
    scene.add(packets);

    // star dust for depth
    const dust = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) dust.set([(Math.random() - 0.5) * 300, Math.random() * 120 - 10, -Math.random() * 300 + 40], i * 3);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dust, 3));
    const dustMat = new THREE.PointsMaterial({ size: 0.35, map: kit.dotTex, transparent: true, alphaTest: 0.5 });
    scene.add(new THREE.Points(dustGeo, kit.tint(dustMat, "ink")));

    return {
      cam: kit.cam,
      earth,
      sat,
      minis,
      rings,
      beamPos,
      beamGeo,
      hitPos,
      hitGeo,
      hitMat,
      targets,
      flight: new Float32Array(BEAMS),
      landed: 0,
      ripples,
      nextRipple: 0,
      packetPos,
      packetGeo,
    };
  },
  frame(s, f) {
    const { p, time, reduced } = f;
    const sh = shot(f.narrow ? SHOTS_NARROW : SHOTS, p);
    // deploy when the scene first comes on screen: panels unfold cell by cell
    const dep = reduced ? 1 : clamp((time - 0.3) / 1.8);
    s.sat.wings.forEach((w) => {
      w.scale.x = 0.05 + 0.95 * ss(0, 1, dep);
      w.rotation.x = lr(1.4, 0.25, ss(0, 1, dep));
    });
    s.sat.cells.forEach(({ g, c }) => g.scale.setScalar(Math.max(0.001, ss((c / 8) * 0.8, (c / 8) * 0.8 + 0.2, dep))));
    s.sat.s.position.set(SAT[0], SAT[1] + (reduced ? 0 : Math.sin(time * 1.2) * 0.12), SAT[2]).add(f.grab[0].off);
    s.sat.s.rotation.set(Math.sin(time * 0.5) * 0.06, time * (reduced ? 0 : 0.12) + p * 2, Math.sin(time * 0.7) * 0.05);
    // camera from spherical coords around the shot's target
    const { cam } = s;
    tgt.set(...sh.tgt);
    const az = sh.az + f.pointer.x * 0.25;
    const el = clamp(sh.el - f.pointer.y * 0.12, -0.2, 1.52);
    cam.position.set(tgt.x + Math.sin(az) * Math.cos(el) * sh.d, tgt.y + Math.sin(el) * sh.d, tgt.z + Math.cos(az) * Math.cos(el) * sh.d);
    cam.lookAt(tgt);
    cam.fov = 35 + ss(0.22, 0.28, p) * (1 - ss(0.28, 0.36, p)) * 14;
    cam.updateProjectionMatrix();
    s.earth.rotation.y = time * (reduced ? 0 : 0.03) + p * 1.5;
    // beams: scroll sets how many should be out; each flies, lands and retracts on its own clock
    const nb = beamsAt(p);
    const step = f.dt / FLIGHT;
    for (let i = 0; i < BEAMS; i++) {
      const was = s.flight[i];
      if (reduced) s.flight[i] = i < nb ? 1 : 0;
      else if (i < nb) {
        if (i === 0 || s.flight[i - 1] >= STAGGER) s.flight[i] = Math.min(1, was + step);
      } else if (i === BEAMS - 1 || s.flight[i + 1] <= 1 - STAGGER) s.flight[i] = Math.max(0, was - step * 1.6);
      if (was < 1 && s.flight[i] === 1 && !reduced) land(s, i);
    }
    let landed = 0;
    s.sat.s.updateMatrixWorld();
    tip.set(0, -0.7, 0).applyMatrix4(s.sat.s.matrixWorld);
    for (let i = 0; i < BEAMS; i++) {
      const k = s.flight[i];
      if (k <= 0) {
        s.beamPos.set([0, -999, 0, 0, -999, 0], i * 6);
        s.hitPos.set([0, -999, 0], i * 3);
        s.packetPos.set([0, -999, 0], i * 3);
        continue;
      }
      tv.copy(s.targets[i]).applyAxisAngle(UP, s.earth.rotation.y).add(EARTH);
      site.lerpVectors(tip, tv, easeOut(k)); // the beam's head eases in as it lands
      s.beamPos.set([tip.x, tip.y, tip.z, site.x, site.y, site.z], i * 6);
      if (k >= 1) {
        landed++;
        s.hitPos.set([tv.x, tv.y + 0.3, tv.z], i * 3);
        // a packet runs down every live beam, each on its own phase
        site.lerpVectors(tip, tv, fract(time * 0.55 + i * 0.37));
        s.packetPos.set([site.x, site.y, site.z], i * 3);
      } else {
        s.hitPos.set([0, -999, 0], i * 3);
        s.packetPos.set([0, -999, 0], i * 3);
      }
    }
    s.landed = landed;
    s.beamGeo.attributes.position.needsUpdate = true;
    s.hitGeo.attributes.position.needsUpdate = true;
    s.packetGeo.attributes.position.needsUpdate = true;
    // the lit sites breathe
    s.hitMat.size = 0.9 + (reduced ? 0 : Math.sin(time * 2.4) * 0.18);
    // landing rings spread over the surface and fade, riding the turning Earth
    for (const r of s.ripples) {
      if (r.beam < 0) continue;
      r.age += f.dt;
      if (r.age >= RIPPLE_LIFE || s.flight[r.beam] < 1) {
        r.g.visible = false;
        r.beam = -1;
        continue;
      }
      const t = r.age / RIPPLE_LIFE;
      tv.copy(s.targets[r.beam]).applyAxisAngle(UP, s.earth.rotation.y);
      normal.copy(tv).normalize();
      r.g.position.copy(tv).add(EARTH).addScaledVector(normal, 0.15);
      r.g.lookAt(site.copy(r.g.position).add(normal));
      r.g.scale.setScalar(0.4 + easeOut(t) * 3.2);
      r.mat.opacity = 1 - t;
      r.g.visible = true;
    }
    // constellation
    const cv = ss(0.46, 0.58, p);
    RINGS.forEach(([r, tilt, ph], i) => {
      s.rings[i].visible = cv > 0.01;
      const a = time * (0.12 + i * 0.04) + ph;
      const m = s.minis[i].s;
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyAxisAngle(X, tilt).add(EARTH).add(f.grab[i + 1].off);
      m.scale.setScalar(3.2 * cv + 0.001);
      m.rotation.y = time * 0.4;
    });
  },
  overlay(el, f, s) {
    const { p } = f;
    el.t2.style.opacity = String(1 - ss(0.12, 0.2, p));
    el.t2.style.transform = `translate(-50%,-50%) scale(${(0.8 + ss(0, 0.2, p) * 0.5).toFixed(3)})`;
    el.t3.style.opacity = String(win(p, 0.26, 0.52));
    el.n.textContent = String(s ? s.landed : beamsAt(p));
    el.count.style.opacity = String(win(p, 0.26, 0.56));
    el.t4.style.opacity = String(ss(0.62, 0.68, p));
    progressBar(el.bar, p);
    const tags = el.tags.children;
    const tw = ss(0.58, 0.62, p);
    for (let i = 0; i < tags.length; i++) {
      const t = tags[i] as HTMLElement;
      if (!s) {
        t.style.opacity = "0";
        continue;
      }
      tv.copy(s.minis[i].s.position).project(s.cam);
      t.style.opacity = String(tw * (tv.z < 1 ? 1 : 0));
      t.style.left = `${(tv.x * 0.5 + 0.5) * f.width}px`;
      t.style.top = `${(-tv.y * 0.5 + 0.5) * f.height}px`;
    }
  },
};

export function AgentsOrbit() {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  useScrollScene(SCENE, root, host);

  return (
    // dark in both themes; at night a lifted surface with hairline edges, so it parts from the dark page
    <section id="agents" className="bg-[#0a0a0a] text-[#f4f4f5] dark:border-y dark:border-[#27272a] dark:bg-[#111113]">
      <div ref={root} data-autoplay="7" className="relative h-[250vh]">
        <div className="sticky top-0 h-lvh overflow-hidden">
          <div className="pointer-events-none absolute inset-0 z-[1]">
            <div
              data-el="t2"
              aria-hidden="true"
              className="absolute top-[44%] left-1/2 whitespace-nowrap text-[clamp(56px,18vw,300px)] leading-none font-black tracking-[-.06em] text-transparent will-change-[opacity,transform] [-webkit-text-stroke:2px_#3f3f46] [font-variation-settings:'wdth'_151] [transform:translate(-50%,-50%)]"
            >
              {AGENTS_COPY.mark}
            </div>
          </div>
          <div ref={host} aria-hidden="true" className="absolute inset-0 z-[2]" />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-svh">
            <div data-el="t3" className="absolute top-[14vh] left-[max(4vw,16px)] w-[min(560px,90vw)] opacity-0">
              <h2 className="m-0 text-[clamp(34px,4.6vw,64px)] leading-[.95] font-semibold tracking-[-.045em] whitespace-pre-line">
                {AGENTS_COPY.server.title}
              </h2>
              <p className="mt-3.5 text-[17px] leading-[1.55] text-[#a1a1aa]">{AGENTS_COPY.server.body}</p>
            </div>
            <div
              data-el="count"
              className="absolute top-[14vh] right-[max(4vw,16px)] text-[clamp(64px,10vw,150px)] leading-[.9] font-semibold tracking-[-.06em] tabular-nums opacity-0 max-[700px]:top-auto max-[700px]:bottom-[8vh]"
            >
              <span data-el="n">0</span>
              <small className="text-[.4em] tracking-[-.03em] text-[#71717a]">/{BEAMS}</small>
            </div>
            <div data-el="tags">
              {AGENTS.map((a) => (
                <div
                  key={a.id}
                  className="absolute rounded-full border-[1.5px] border-[#f4f4f5] bg-[#0a0a0a] px-2.5 py-1.5 text-[15px] font-semibold whitespace-nowrap opacity-0 [transform:translate(14px,-50%)] dark:bg-[#111113]"
                >
                  {a.name}
                  <span className="ml-1.5 font-normal text-[#a1a1aa] max-[700px]:hidden">{AGENT_ROLES[a.id]}</span>
                </div>
              ))}
            </div>
            <div data-el="t4" className="absolute bottom-[9vh] left-[max(4vw,16px)] w-[min(520px,90vw)] opacity-0 [text-shadow:0_0_10px_#0a0a0a,0_0_22px_#0a0a0a,0_0_36px_#0a0a0a] max-[700px]:bottom-[14vh] max-[700px]:w-[calc(100vw-32px)] max-[700px]:rounded-xl max-[700px]:bg-[#0a0a0a]/90 max-[700px]:p-4 dark:[text-shadow:0_0_10px_#111113,0_0_22px_#111113,0_0_36px_#111113] dark:max-[700px]:bg-[#111113]/90">
              <h2 className="m-0 text-[clamp(30px,4vw,52px)] leading-[.95] font-semibold tracking-[-.045em]">
                {AGENTS_COPY.constellation}
              </h2>
            </div>
          </div>
          <div data-el="bar" className="absolute bottom-0 left-0 z-[6] h-[3px] w-0 bg-[#f4f4f5]" />
        </div>
      </div>
      <div className="px-[max(4vw,16px)] pt-16 pb-24">
        <h2 className="mx-auto mb-10 max-w-[1240px] text-[clamp(44px,7vw,112px)] leading-[.9] font-semibold tracking-[-.05em]">
          {AGENTS_COPY.heading}
        </h2>
        <div className="mx-auto grid max-w-[1240px] grid-cols-3 gap-px border border-[#27272a] bg-[#27272a] max-[700px]:grid-cols-1">
          {AGENTS.map((a) => (
            <article key={a.id} data-sai-target={a.id} className="flex flex-col gap-2.5 bg-[#0a0a0a] p-7 dark:bg-[#111113]">
              <span className="font-mono text-[12px] text-[#71717a]">{a.tag}</span>
              <h3 className="m-0 text-[28px] font-semibold tracking-[-.02em]">{a.name}</h3>
              <p className="m-0 text-[16px] leading-[1.55] text-[#a1a1aa]">{a.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
