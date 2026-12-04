"use client";

import { useRef } from "react";
import * as THREE from "three";
import { PRINT, useScrollScene, type SceneDef } from "@/lib/three/ink";
import { buildRosso, createThrust, type Rosso } from "@/lib/three/rosso";
import { rev } from "@/lib/sfx";
import { cn } from "@/lib/utils";

type State = { car: THREE.Group; rosso: Rosso; thrust: ReturnType<typeof createThrust> };

// when the visitor last tapped the car (performance.now ms); the frame turns it into a hop
let revAt = -Infinity;
const HOP_MS = 650;

// The hero's opening three-quarter view, idling in place (a bob, a slow yaw drift, hover dots).
// Grab it and throw it around its box (it springs back); tap it to rev the engine.
const SCENE: SceneDef<State, never> = {
  palette: PRINT,
  far: 100,
  pinned: false,
  grab: (s) => [s.car],
  els: [],
  build(kit) {
    const car = new THREE.Group();
    kit.scene.add(car);
    const rosso = buildRosso(kit);
    car.add(rosso.g);
    kit.cam.position.set(-2.4, 1.6, 7.6);
    kit.cam.lookAt(0, -0.1, 0);
    return { car, rosso, thrust: createThrust(kit) };
  },
  frame({ car, rosso, thrust }, { time, dt, reduced, grab }) {
    const h = (performance.now() - revAt) / HOP_MS;
    const hop = h >= 0 && h < 1 && !reduced ? Math.sin(h * Math.PI) * 0.35 * (1 - h * 0.5) : 0;
    const pulled = grab[0];
    const idle = 1 - pulled.hold; // held, the bob and rock settle in the visitor's hand
    car.position.set(0, Math.sin(time * 2.1) * 0.09 * idle + hop, 0).add(pulled.off);
    car.rotation.set(
      Math.sin(time * 1.3) * 0.03 * idle - hop * 0.25 + Math.max(-0.2, Math.min(0.2, pulled.vel.y * 0.02)),
      -0.5 + Math.sin(time * 0.23) * 0.22,
      0.06 + Math.sin(time * 1.7) * 0.04 * idle - Math.max(-0.2, Math.min(0.2, pulled.vel.x * 0.025)),
    );
    car.updateMatrixWorld();
    thrust.step(car, rosso.emit, dt, hop > 0 ? 0.6 : Math.min(1, pulled.vel.length() / 10), !reduced);
  },
};

export function RossoParked({ className }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  useScrollScene(SCENE, root, host);
  return (
    // a tap (not a drag; the drag swallows its own click) revs the car
    <div
      ref={root}
      className={cn("relative select-none", className)}
      onClick={() => {
        revAt = performance.now();
        rev();
      }}
    >
      <div ref={host} aria-hidden="true" className="h-full w-full" />
      <p className="label-mono pointer-events-none absolute inset-x-0 bottom-1 text-center [[data-dragged]_&]:opacity-0 transition-opacity">
        Grab it · tap to rev
      </p>
    </div>
  );
}
