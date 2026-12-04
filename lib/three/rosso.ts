// The Rosso flying car, shared by the hero sequence and the parked car in the contact section.

import * as THREE from "three";
import { hull, type ByMode, type Ink, type Kit, type Vec3 } from "./ink";

export type Rosso = {
  g: THREE.Group;
  tails: [Vec3, Vec3]; // tail-light points the light trails leave from
  trail: string;
  emit: THREE.Vector3[]; // where the hover dots fall from, under each pod
};

// a faired wheel pod: a hull bulge, no exposed wheel
function pod(kit: Kit, g: THREE.Group, mat: THREE.Material, x: number, y: number, s: number, o: { L: number; W: number; Ht: number; Hb: number; z: number }) {
  kit.part(hull({ L: o.L, W: o.W, Ht: o.Ht, Hb: o.Hb, nose: 0.45, tail: 0.55 }), mat, g, [x, y, s * o.z]);
}

// Rosso prints red in both themes; at night the paper brightens to the dark theme's red.
export const ROSSO_RED: ByMode<Ink> = {
  light: { paper: "#e0151d", ink: "#3d0205" },
  dark: { paper: "#ff2a32", ink: "#3d0205" },
};
// the black skirt and canopy stay black at night; the light outline carries them
const SKIRT: Ink = { paper: "#4a4a50", ink: "#050505" };

const under = (xs: number[], z: number, y = -0.28) => xs.flatMap((x) => [new THREE.Vector3(x, y, z), new THREE.Vector3(x, y, -z)]);

export function buildRosso(kit: Kit): Rosso {
  const g = new THREE.Group();
  const red = kit.ink(1.05, { print: ROSSO_RED });
  const blk = kit.ink(0.75, { print: { light: SKIRT, dark: SKIRT } });
  const part = kit.part;
  // wide red wedge over a black skirt, faired pods front and rear, F1 wings
  part(hull({ L: 2.4, W: 0.5, Ht: 0.36, Hb: 0.06, nose: 0.8, tail: 0.35, pinch: 0.25 }), red, g, [0, 0.04, 0]);
  part(hull({ L: 2.3, W: 0.56, Ht: 0.04, Hb: 0.2, nose: 0.3, tail: 0.3, pinch: 0.2 }), blk, g, [-0.05, 0, 0]);
  for (const s of [1, -1]) {
    pod(kit, g, red, 1.35, 0.02, s, { L: 0.8, W: 0.3, Ht: 0.34, Hb: 0.08, z: 0.55 });
    pod(kit, g, red, -1.45, 0.04, s, { L: 0.9, W: 0.32, Ht: 0.4, Hb: 0.08, z: 0.58 });
    pod(kit, g, blk, 1.35, -0.08, s, { L: 0.75, W: 0.3, Ht: 0.02, Hb: 0.14, z: 0.56 });
    pod(kit, g, blk, -1.45, -0.08, s, { L: 0.85, W: 0.32, Ht: 0.02, Hb: 0.14, z: 0.59 });
  }
  part(hull({ L: 0.8, W: 0.15, Ht: 0.44, Hb: 0.05, nose: 0.6, tail: 0.9 }), red, g, [-0.75, 0.22, 0]);
  part(new THREE.SphereGeometry(0.5, 40, 20), new THREE.MeshBasicMaterial({ color: "#111111" }), g, [0.15, 0.28, 0], [0, 0, -0.06], [0.85, 0.32, 0.42]);
  part(new THREE.BoxGeometry(0.42, 0.04, 1.9), blk, g, [2.1, -0.16, 0], [0, 0, -0.06]);
  for (const s of [1, -1]) part(new THREE.BoxGeometry(0.44, 0.18, 0.03), blk, g, [2.1, -0.08, s * 0.95]);
  part(new THREE.BoxGeometry(0.4, 0.05, 1.45), red, g, [-2.05, 0.62, 0], [0, 0, 0.12]);
  for (const s of [1, -1]) part(new THREE.BoxGeometry(0.46, 0.42, 0.03), blk, g, [-2.05, 0.47, s * 0.73]);
  part(new THREE.BoxGeometry(0.1, 0.42, 0.06), blk, g, [-1.95, 0.36, 0]);
  kit.light([[1.55, -0.1, -0.62], [2.0, -0.1, -0.35], [2.35, -0.1, 0], [2.0, -0.1, 0.35], [1.55, -0.1, 0.62]], "#ffffff", g, 0.018);
  kit.light([[-2.22, 0.2, -0.12], [-2.22, 0.2, 0.12]], "#ff2a2a", g, 0.03);
  // soft light pool under the car, sells the hover
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 1.9),
    new THREE.MeshBasicMaterial({ map: kit.glowTex, color: "#ff3b30", transparent: true, opacity: 0.3, depthWrite: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -0.34;
  g.add(pool);
  return {
    g,
    tails: [
      [-2.1, 0.62, 0.73],
      [-2.1, 0.62, -0.73],
    ],
    trail: "#ff3b30",
    emit: under([1.35, -1.45], 0.55),
  };
}

// Halftone hover dots: a ring buffer of particles shed under the pods and falling away.
export function createThrust(kit: Kit, n = 900) {
  const pos = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const life = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(
    geo,
    kit.tint(new THREE.PointsMaterial({ size: 0.07, map: kit.dotTex, transparent: true, alphaTest: 0.5 }), "ink"),
  );
  points.frustumCulled = false;
  kit.scene.add(points);
  let head = 0;
  const tmp = new THREE.Vector3();
  const dir = new THREE.Vector3();
  return {
    points,
    // `spawn` false lets live dots finish without shedding new ones
    step(car: THREE.Object3D, emit: THREE.Vector3[], dt: number, warp: number, spawn: boolean) {
      if (spawn)
        for (const e of emit)
          for (let j = 0; j < 3; j++) {
            tmp.set(e.x + (Math.random() - 0.5) * 0.6, e.y - 0.08, e.z + (Math.random() - 0.5) * 0.6).applyMatrix4(car.matrixWorld);
            pos.set([tmp.x, tmp.y, tmp.z], head * 3);
            dir.set(-(0.6 + Math.random() * 1.2) * (1 + warp * 4), -1.4 - Math.random(), (Math.random() - 0.5) * 0.3).transformDirection(car.matrixWorld);
            vel.set([dir.x * 2, dir.y * 2, dir.z * 2], head * 3);
            life[head] = 1;
            head = (head + 1) % n;
          }
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) {
          pos[i * 3 + 1] = -999;
          continue;
        }
        life[i] -= dt * 1.6;
        pos[i * 3] += vel[i * 3] * dt;
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
