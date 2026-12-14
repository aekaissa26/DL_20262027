"use client";

import dynamic from "next/dynamic";

// three.js / WebXR need the browser: render the 3D app on the client only.
const HeartApp = dynamic(() => import("@/components/HeartApp"), {
  ssr: false,
  loading: () => <div style={{ padding: 24, color: "#8a93a6" }}>Loading 3D heart…</div>,
});

export default function Page() {
  return <HeartApp />;
}
