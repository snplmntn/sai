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

// The hero's opening three-quarter view, idling in place (a bob, a slow yaw drift, hover dots),
// on a showroom turntable: drag to spin and it stays where it's left; tap to rev the engine.
const SCENE: SceneDef<State, never> = {
  palette: PRINT,
  far: 100,
  pinned: false,
  drag: "turntable",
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
  frame({ car, rosso, thrust }, { time, dt, reduced, drag }) {
    const h = (performance.now() - revAt) / HOP_MS;
    const hop = h >= 0 && h < 1 && !reduced ? Math.sin(h * Math.PI) * 0.35 * (1 - h * 0.5) : 0;
    car.position.y = Math.sin(time * 2.1) * 0.09 + hop;
    car.rotation.set(
      Math.sin(time * 1.3) * 0.03 + drag.y * 0.5 - hop * 0.25,
      -0.5 + Math.sin(time * 0.23) * 0.22 + drag.x,
      0.06 + Math.sin(time * 1.7) * 0.04,
    );
    car.updateMatrixWorld();
    thrust.step(car, rosso.emit, dt, hop > 0 ? 0.6 : 0, !reduced);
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
        Drag to spin · tap to rev
      </p>
    </div>
  );
}
