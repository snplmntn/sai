"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { PRINT, useScrollScene, type SceneDef } from "@/lib/three/ink";
import { buildRosso, createThrust, type Rosso } from "@/lib/three/rosso";
import { rev } from "@/lib/sfx";
import { addRev } from "@/lib/revs";
import { RevCount } from "@/components/rev-count";
import { cn } from "@/lib/utils";

type State = {
  car: THREE.Group;
  rosso: Rosso;
  thrust: ReturnType<typeof createThrust>;
  cam: THREE.PerspectiveCamera;
};

// when the visitor last tapped the car (performance.now ms); the frame turns it into a hop
let revAt = -Infinity;
let tapsSeen = 0;
const HOP_MS = 650;

// The car rests in its slot (`anchor`) but the canvas (`host`) covers the whole contact
// section, so it can be thrown out over the heading and links; clicks pass through the canvas.
// Each frame the camera is framed on the slot and widened to the canvas (a view offset), so
// the resting car sits exactly where the slot is, whatever the layout.
let frameOn: { anchor: HTMLElement; host: HTMLElement } | null = null;

// The hero's opening three-quarter view, idling in place (a bob, a slow yaw drift, hover dots).
// Grab it and throw it anywhere in the section (it springs home); tap it to rev the engine.
const SCENE: SceneDef<State, never> = {
  palette: PRINT,
  far: 100,
  pinned: false,
  grab: (s) => [s.car],
  els: [],
  build(kit) {
    tapsSeen = 0; // a fresh grab counts from zero
    const car = new THREE.Group();
    kit.scene.add(car);
    const rosso = buildRosso(kit);
    car.add(rosso.g);
    kit.cam.position.set(-2.4, 1.6, 7.6);
    kit.cam.lookAt(0, -0.1, 0);
    return { car, rosso, thrust: createThrust(kit), cam: kit.cam };
  },
  frame({ car, rosso, thrust, cam }, { time, dt, reduced, grab }) {
    if (frameOn) {
      const a = frameOn.anchor.getBoundingClientRect();
      const c = frameOn.host.getBoundingClientRect();
      if (a.width > 0 && a.height > 0) {
        cam.aspect = a.width / a.height;
        cam.setViewOffset(a.width, a.height, c.left - a.left, c.top - a.top, c.width, c.height);
        cam.updateProjectionMatrix();
      }
    }
    const pulled = grab[0];
    if (pulled.taps !== tapsSeen) {
      tapsSeen = pulled.taps;
      revAt = performance.now();
      rev();
      addRev();
    }
    const h = (performance.now() - revAt) / HOP_MS;
    const hop = h >= 0 && h < 1 && !reduced ? Math.sin(h * Math.PI) * 0.35 * (1 - h * 0.5) : 0;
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
  const anchor = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement | null>(null);
  const host = useRef<HTMLDivElement>(null);
  // presses anywhere in the section can catch the car, wherever it has been thrown
  useEffect(() => {
    if (!anchor.current || !host.current) return;
    stage.current = anchor.current.closest("section") ?? anchor.current;
    frameOn = { anchor: anchor.current, host: host.current };
    return () => {
      frameOn = null;
    };
  }, []);
  useScrollScene(SCENE, stage, host);
  return (
    // a tap on the car (wherever it has been thrown) revs it; see the frame. Not positioned, so
    // the canvas below takes the section as its box.
    <div ref={anchor} className={cn("flex select-none flex-col justify-end", className)}>
      <div ref={host} aria-hidden="true" className="pointer-events-none absolute inset-0 z-10" />
      <p className="label-mono pb-1 text-center">
        <span className="[[data-dragged]_&]:hidden">Grab it · </span>tap to rev
        <RevCount />
      </p>
    </div>
  );
}
