"use client";

import { useRef } from "react";
import * as THREE from "three";
import { PRINT, useScrollScene, type SceneDef } from "@/lib/three/ink";
import { buildRosso, createThrust, type Rosso } from "@/lib/three/rosso";

type State = { car: THREE.Group; rosso: Rosso; thrust: ReturnType<typeof createThrust> };

// The hero's opening three-quarter view, idling in place: a bob, a slow yaw drift, hover dots.
const SCENE: SceneDef<State, never> = {
  palette: PRINT,
  far: 100,
  pinned: false,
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
  frame({ car, rosso, thrust }, { time, dt, reduced }) {
    car.position.y = Math.sin(time * 2.1) * 0.09;
    car.rotation.set(Math.sin(time * 1.3) * 0.03, -0.5 + Math.sin(time * 0.23) * 0.22, 0.06 + Math.sin(time * 1.7) * 0.04);
    car.updateMatrixWorld();
    thrust.step(car, rosso.emit, dt, 0, !reduced);
  },
};

export function RossoParked({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  useScrollScene(SCENE, host, host);
  return <div ref={host} aria-hidden="true" className={className} />;
}
