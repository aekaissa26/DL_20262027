"use client";

import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import { XR, createXRStore, useXR } from "@react-three/xr";
import { HeartModel } from "./HeartModel";
import { ControlsOverlay } from "./ControlsOverlay";

// One XR store for the app. Controllers and hands get pointer rays automatically,
// so the same onClick / onPointerOver handlers work in the headset.
const xrStore = createXRStore();

// Desktop: heart enlarged x8 at the origin. Headset: x2 (≈ 25 cm tall), at chest height, 60 cm ahead.
type Placement = { position: [number, number, number]; scale: number };
const DESKTOP: Placement = { position: [0, 0, 0], scale: 8 };
const IN_XR: Placement = { position: [0, 1.25, -0.6], scale: 2 };

function Scene() {
  const session = useXR((s) => s.session);
  const inXR = session != null;
  const place = inXR ? IN_XR : DESKTOP;

  return (
    <>
      {/* No background in XR so passthrough (mixed reality) shows through. */}
      {!inXR && <color attach="background" args={["#0b0d12"]} />}
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 3, 4]} intensity={1.6} />
      <directionalLight position={[-3, 1, -2]} intensity={0.5} />
      <hemisphereLight args={["#ffffff", "#332222", 0.6]} />

      <group position={place.position} scale={place.scale}>
        <HeartModel />
      </group>

      {!inXR && (
        <>
          <ContactShadows position={[0, -0.75, 0]} opacity={0.4} scale={4} blur={2.5} />
          <OrbitControls target={[0.5, 0.05, 0]} minDistance={1} maxDistance={6} enablePan={false} makeDefault />
        </>
      )}
    </>
  );
}

export default function HeartApp() {
  return (
    <main className="app">
      <Canvas camera={{ position: [0.5, 0.3, 2.6], fov: 40, near: 0.01, far: 100 }}>
        <XR store={xrStore}>
          <Scene />
        </XR>
      </Canvas>
      <ControlsOverlay xrStore={xrStore} />
    </main>
  );
}
