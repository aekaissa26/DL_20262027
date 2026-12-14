"use client";

import { Billboard, Text } from "@react-three/drei";
import { useState } from "react";
import { PRESET_QUESTIONS } from "@/lib/anatomy";
import { stripCitations, useTutor } from "@/lib/store";

// Panel size in heart-local metres (the whole heart group is scaled up for display).
const W = 0.17;
const H = 0.21;
const PAD = 0.009;

/**
 * Answer panel rendered IN the 3D scene, so it is visible inside the headset too.
 * Billboard keeps it facing the viewer. Preset-question buttons below it are clickable
 * with the mouse or an XR controller / hand ray.
 */
export function InfoPanel3D({ position }: { position: [number, number, number] }) {
  const { title, answer, status, error, grounded, sources, selectedId } = useTutor();
  const ask = useTutor((s) => s.ask);

  let body = stripCitations(answer);
  if (!body && status === "loading") body = "Thinking…";
  if (!body && status === "idle") body = "Point at or click a structure to learn about it.";

  const refs = Array.from(new Set(sources.map((s) => s.reference).filter(Boolean)));
  const footer = error
    ? error
    : grounded === false
      ? "Not found in the verified anatomy notes."
      : refs.length ? `Sources: ${refs.join(" · ")}` : "";

  return (
    <Billboard position={position} lockX lockZ>
      <mesh>
        <planeGeometry args={[W, H]} />
        <meshBasicMaterial color="#12141c" transparent opacity={0.9} />
      </mesh>

      <Text position={[-W / 2 + PAD, H / 2 - PAD, 0.001]} anchorX="left" anchorY="top"
            fontSize={0.011} maxWidth={W - 2 * PAD} color="#ffffff">
        {title}
      </Text>

      <Text position={[-W / 2 + PAD, H / 2 - PAD - 0.022, 0.001]} anchorX="left" anchorY="top"
            fontSize={0.0062} lineHeight={1.3} maxWidth={W - 2 * PAD} color="#e5e9f0"
            clipRect={[0, -(H - 0.055), W - 2 * PAD, 0]}>
        {body}
      </Text>

      <Text position={[-W / 2 + PAD, -H / 2 + PAD, 0.001]} anchorX="left" anchorY="bottom"
            fontSize={0.0042} maxWidth={W - 2 * PAD} color={error ? "#ff7a70" : "#99bfe6"}>
        {footer}
      </Text>

      {selectedId &&
        PRESET_QUESTIONS.map((q, i) => (
          <PanelButton key={q} label={q}
                       position={[-W / 2 + W / 6 + (i * W) / 3, -H / 2 - 0.016, 0]}
                       onClick={() => ask(q)} />
        ))}
    </Billboard>
  );
}

function PanelButton({ label, position, onClick }:
  { label: string; position: [number, number, number]; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <group position={position}>
      <mesh
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); }}
        onPointerOut={() => setHover(false)}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
      >
        <planeGeometry args={[W / 3 - 0.004, 0.022]} />
        <meshBasicMaterial color={hover ? "#2f5d8a" : "#1d2433"} transparent opacity={0.95} />
      </mesh>
      <Text position={[0, 0, 0.001]} fontSize={0.0038} maxWidth={W / 3 - 0.01}
            textAlign="center" anchorX="center" anchorY="middle" color="#ffffff">
        {label}
      </Text>
    </group>
  );
}
