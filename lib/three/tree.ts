// A Christmas tree strapped to Rosso's roof. Adapted from Clackables' "Tree on a car".

import * as THREE from "three";
import type { ByMode, Ink, Kit, Vec3 } from "./ink";

const same = (ink: Ink): ByMode<Ink> => ({ light: ink, dark: ink });
const GREEN = same({ paper: "#1f8a55", ink: "#06281a" });
const BROWN = same({ paper: "#a4663a", ink: "#371705" });
const CREAM = same({ paper: "#fff4dc", ink: "#7a5a38" });

// ruffled skirts from the trunk to the tip: place along the tree, radius, length
const SKIRTS = [[0.84, 0.56, 0.95], [0.3, 0.5, 0.95], [-0.24, 0.42, 0.9], [-0.74, 0.32, 0.85], [-1.18, 0.22, 0.75]] as const;
const STRAPS = [[0.42, 0.51], [-0.62, 0.36]] as const; // place along the tree, radius there
const LIE: Vec3 = [0, 0, Math.PI / 2]; // the tip points at the tail

function skirt(r: number, l: number) {
  const profile = [[0, 0.06], [r * 0.6, 0.04], [r, 0], [r * 0.96, 0.08], [r * 0.45, l * 0.55], [0.001, l]];
  const g = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 60);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const far = Math.hypot(x, z) / r;
    const wave = 0.1 * Math.cos(Math.atan2(z, x) * 10) * far * far;
    p.setXYZ(i, x * (1 + wave), y - wave * 0.5, z * (1 + wave));
  }
  g.computeVertexNormals();
  return g;
}

export function loadTree(kit: Kit, car: THREE.Object3D): void {
  const tree = new THREE.Group();
  tree.position.set(-0.35, 0.8, 0);
  tree.scale.setScalar(0.66);
  car.add(tree);
  const green = kit.ink(1, { print: GREEN });
  const brown = kit.ink(1, { print: BROWN });
  const cream = kit.ink(1, { print: CREAM });
  kit.part(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 24), brown, tree, [1.02, 0, 0], LIE);
  kit.part(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 24), cream, tree, [1.325, 0, 0], LIE, undefined, false);
  for (const [x, r, l] of SKIRTS) kit.part(skirt(r, l), green, tree, [x, 0, 0], LIE);
  for (const [x, r] of STRAPS) {
    kit.part(new THREE.TorusGeometry(r + 0.03, 0.035, 10, 48), cream, tree, [x, 0, 0], [0, Math.PI / 2, 0]);
    // down to the body on both sides
    for (const s of [1, -1]) {
      const rope = new THREE.LineCurve3(new THREE.Vector3(x, 0, s * (r + 0.03)), new THREE.Vector3(x, -0.8, s * 0.55));
      kit.part(new THREE.TubeGeometry(rope, 1, 0.03, 8), cream, tree);
    }
  }
}
