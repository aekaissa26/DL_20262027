/**
 * SCHEMATIC heart (placeholder, not anatomically exact).
 * Part ids MUST equal the backend knowledge-base component_ids.
 *
 * Heart-local frame (metres, real size): +x = patient's LEFT (viewer's right),
 * +y = superior, +z = anterior (toward the viewer).
 *
 * To use a real segmented model later (e.g. BodyParts3D exported to GLB), give each mesh
 * the same name as these ids and render it with <AnatomyPart> (see components/HeartModel.tsx).
 */

export type Vec3 = [number, number, number];

export type Shape =
  | { kind: "ellipsoid"; position: Vec3; size: Vec3; rotZDeg: number }
  | { kind: "tube"; points: Vec3[]; radius: number }
  | { kind: "disk"; position: Vec3; normal: Vec3; diameter: number; thickness: number }
  | { kind: "sphere"; position: Vec3; radius: number };

export interface PartDef {
  id: string;           // = KB component_id
  displayName: string;
  color: string;
  selectable: boolean;  // false = visual only (not in the KB yet)
  shapes: Shape[];
}

// ---------------------------------------------------------------- chambers
const LV = { position: [0.02, -0.02, -0.012] as Vec3, size: [0.06, 0.09, 0.06] as Vec3, rotZDeg: 30 };
const RV = { position: [-0.012, -0.012, 0.012] as Vec3, size: [0.055, 0.075, 0.045] as Vec3, rotZDeg: 25 };
const RA = { position: [-0.042, 0.025, -0.005] as Vec3, size: [0.04, 0.05, 0.04] as Vec3, rotZDeg: 0 };
const LA = { position: [0.018, 0.038, -0.035] as Vec3, size: [0.05, 0.035, 0.035] as Vec3, rotZDeg: 0 };
const CHAMBERS = [LV, RV, RA, LA];

/** Most anterior (+z) point of the chamber surfaces at (x, y), or null if outside the heart.
 *  Used to lay the coronary arteries on the visible surface. */
function frontSurfaceZ(x: number, y: number): number | null {
  let best: number | null = null;
  for (const e of CHAMBERS) {
    const t = (e.rotZDeg * Math.PI) / 180;
    const dx = x - e.position[0], dy = y - e.position[1];
    const lx = dx * Math.cos(t) + dy * Math.sin(t);   // into the ellipsoid's own frame
    const ly = -dx * Math.sin(t) + dy * Math.cos(t);
    const a = e.size[0] / 2, b = e.size[1] / 2, c = e.size[2] / 2;
    const k = 1 - (lx * lx) / (a * a) - (ly * ly) / (b * b);
    if (k <= 0) continue;
    const z = e.position[2] + c * Math.sqrt(k);
    if (best === null || z > best) best = z;
  }
  return best;
}

function onSurface(xy: [number, number][], lift: number): Vec3[] {
  const pts: Vec3[] = [];
  for (const [x, y] of xy) {
    const z = frontSurfaceZ(x, y);
    if (z !== null) pts.push([x, y, z + lift]);
  }
  return pts;
}

// ---------------------------------------------------------------- vessels
const AORTA: Vec3[] = [
  [0.0, 0.03, -0.005], [0.0, 0.07, 0.0], [0.008, 0.1, -0.015], [0.025, 0.108, -0.035],
  [0.04, 0.09, -0.055], [0.042, 0.04, -0.06], [0.042, -0.06, -0.06],
];
const PULMONARY: Vec3[] = [
  [-0.004, 0.022, 0.03], [-0.002, 0.055, 0.028], [0.012, 0.078, 0.01], [0.026, 0.084, -0.012],
];
const LAD = onSurface(
  // Anterior interventricular groove (between RV and LV), down to the apex.
  [[0.0064, 0.01], [0.0126, 0.0], [0.0155, -0.01], [0.0165, -0.02], [0.02, -0.032],
   [0.028, -0.044], [0.036, -0.054], [0.041, -0.058]],
  0.0022,
);
const RCA = onSurface(
  // Right atrioventricular groove, then down the right (acute) border.
  [[-0.026, 0.022], [-0.0312, 0.02], [-0.0389, 0.01], [-0.0405, 0.0], [-0.039, -0.012],
   [-0.034, -0.025], [-0.027, -0.036]],
  0.0022,
);

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const PARTS: PartDef[] = [
  { id: "LeftVentricle", displayName: "Left ventricle", color: "#9e1f1f", selectable: true,
    shapes: [{ kind: "ellipsoid", ...LV }] },
  { id: "RightVentricle", displayName: "Right ventricle", color: "#c73d38", selectable: true,
    shapes: [{ kind: "ellipsoid", ...RV }] },
  { id: "RightAtrium", displayName: "Right atrium", color: "#cc666b", selectable: true,
    shapes: [{ kind: "ellipsoid", ...RA }] },
  { id: "LeftAtrium", displayName: "Left atrium", color: "#b34d5c", selectable: true,
    shapes: [{ kind: "ellipsoid", ...LA }] },
  { id: "Aorta", displayName: "Aorta", color: "#d93333", selectable: true,
    shapes: [{ kind: "tube", points: AORTA, radius: 0.012 },
             { kind: "sphere", position: AORTA[AORTA.length - 1], radius: 0.012 }] },
  { id: "PulmonaryTrunk_visual", displayName: "Pulmonary trunk", color: "#5966bf", selectable: false,
    shapes: [{ kind: "tube", points: PULMONARY, radius: 0.011 },
             { kind: "sphere", position: PULMONARY[PULMONARY.length - 1], radius: 0.011 }] },
  { id: "AorticValve", displayName: "Aortic valve", color: "#f2e0b3", selectable: true,
    shapes: [{ kind: "disk", position: AORTA[0], normal: sub(AORTA[1], AORTA[0]), diameter: 0.028, thickness: 0.003 }] },
  { id: "MitralValve", displayName: "Mitral valve", color: "#f2e0b3", selectable: true,
    shapes: [{ kind: "disk", position: [0.012, 0.022, -0.028], normal: sub(LV.position, LA.position),
               diameter: 0.026, thickness: 0.003 }] },
  { id: "LeftAnteriorDescendingArtery", displayName: "Left anterior descending artery", color: "#ff8026",
    selectable: true, shapes: [{ kind: "tube", points: LAD, radius: 0.0028 }] },
  { id: "RightCoronaryArtery", displayName: "Right coronary artery", color: "#ff8026", selectable: true,
    shapes: [{ kind: "tube", points: RCA, radius: 0.0028 }] },
];

export const PART_BY_ID: Record<string, PartDef> = Object.fromEntries(PARTS.map((p) => [p.id, p]));

export const DEFAULT_QUESTION = "What is this structure and what does it do?";

export const PRESET_QUESTIONS = [
  "What is its blood supply?",
  "What happens if its artery is blocked?",
  "What is its clinical relevance?",
];
