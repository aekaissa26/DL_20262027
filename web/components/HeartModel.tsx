"use client";

import { PARTS } from "@/lib/anatomy";
import { AnatomyPart } from "./AnatomyPart";
import { InfoPanel3D } from "./InfoPanel3D";

/** The heart plus its answer panel, in heart-local metres. Parent decides position/scale. */
export function HeartModel() {
  return (
    <group>
      {PARTS.map((p) => (
        <AnatomyPart key={p.id} part={p} />
      ))}
      <InfoPanel3D position={[0.15, 0.02, 0]} />
    </group>
  );
}
