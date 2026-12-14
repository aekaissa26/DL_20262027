"use client";

import { useMemo, type ReactNode } from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { PartDef, Shape } from "@/lib/anatomy";
import { useTutor } from "@/lib/store";

const HOVER = new THREE.Color("#ffe14d");
const SELECTED = new THREE.Color("#33e6ff");
const RELATED = new THREE.Color("#a673ff");
const TINT = 0.55;

/** One selectable structure. Works with mouse (desktop) and with controller rays / hands in XR:
 *  @react-three/xr turns XR input into the same pointer events. */
export function AnatomyPart({ part }: { part: PartDef }) {
  const isHovered = useTutor((s) => s.hoveredId === part.id);
  const isSelected = useTutor((s) => s.selectedId === part.id);
  const isRelated = useTutor((s) => s.relatedIds.includes(part.id));
  const setHovered = useTutor((s) => s.setHovered);
  const select = useTutor((s) => s.select);

  const color = useMemo(() => {
    const base = new THREE.Color(part.color);
    if (!part.selectable) return base;
    const tint = isSelected ? SELECTED : isHovered ? HOVER : isRelated ? RELATED : null;
    return tint ? base.lerp(tint, TINT) : base;
  }, [part.color, part.selectable, isHovered, isSelected, isRelated]);

  const handlers = part.selectable
    ? {
        onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHovered(part.id); },
        onPointerOut: () => { if (useTutor.getState().hoveredId === part.id) setHovered(null); },
        onClick: (e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta > 6) return; // it was a drag (orbiting), not a click
          select(part.id);
        },
      }
    : {};

  return (
    <group name={part.id} {...handlers}>
      {part.shapes.map((shape, i) => (
        <ShapeMesh key={i} shape={shape} color={color} emissive={isSelected} />
      ))}
    </group>
  );
}

function ShapeMesh({ shape, color, emissive }: { shape: Shape; color: THREE.Color; emissive: boolean }) {
  const material = (
    <meshStandardMaterial
      color={color}
      roughness={0.55}
      metalness={0.05}
      emissive={emissive ? color : "#000000"}
      emissiveIntensity={emissive ? 0.25 : 0}
    />
  );

  switch (shape.kind) {
    case "ellipsoid":
      return (
        <mesh position={shape.position} rotation={[0, 0, THREE.MathUtils.degToRad(shape.rotZDeg)]}
              scale={shape.size} castShadow receiveShadow>
          <sphereGeometry args={[0.5, 48, 32]} />
          {material}
        </mesh>
      );
    case "sphere":
      return (
        <mesh position={shape.position}>
          <sphereGeometry args={[shape.radius, 24, 16]} />
          {material}
        </mesh>
      );
    case "tube":
      return <TubeMesh points={shape.points} radius={shape.radius}>{material}</TubeMesh>;
    case "disk":
      return <DiskMesh shape={shape}>{material}</DiskMesh>;
  }
}

function TubeMesh({ points, radius, children }: { points: [number, number, number][]; radius: number; children: ReactNode }) {
  const geometry = useMemo(() => {
    if (points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return new THREE.TubeGeometry(curve, Math.max(24, points.length * 12), radius, 14, false);
  }, [points, radius]);
  if (!geometry) return null;
  return <mesh geometry={geometry} castShadow>{children}</mesh>;
}

function DiskMesh({ shape, children }: { shape: Extract<Shape, { kind: "disk" }>; children: ReactNode }) {
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(...shape.normal).normalize()),
    [shape.normal],
  );
  const r = shape.diameter / 2;
  return (
    <mesh position={shape.position} quaternion={quaternion}>
      <cylinderGeometry args={[r, r, shape.thickness, 40]} />
      {children}
    </mesh>
  );
}
