"use client";

import { useEffect, useState } from "react";
import type { XRStore } from "@react-three/xr";
import { PART_BY_ID, PARTS, PRESET_QUESTIONS } from "@/lib/anatomy";
import { useTutor } from "@/lib/store";
import { USER_LEVELS, UserLevel } from "@/lib/types";

type Health = "checking" | "online" | "offline";
type XRNavigator = Navigator & { xr?: { isSessionSupported(mode: string): Promise<boolean> } };

/** 2D controls for the desktop browser (hidden inside the headset). */
export function ControlsOverlay({ xrStore }: { xrStore: XRStore }) {
  const { selectedId, hoveredId, level, setLevel, ask, status } = useTutor();
  const [question, setQuestion] = useState("");
  const [health, setHealth] = useState<Health>("checking");
  const [arOk, setArOk] = useState(false);
  const [vrOk, setVrOk] = useState(false);

  // Backend status + check that our 3D part names exist in the knowledge base.
  useEffect(() => {
    fetch("/api/health")
      .then((r) => setHealth(r.ok ? "online" : "offline"))
      .catch(() => setHealth("offline"));

    fetch("/api/components")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { component_id: string }[]) => {
        if (!Array.isArray(list) || list.length === 0) return;
        const known = new Set(list.map((c) => c.component_id));
        const missing = PARTS.filter((p) => p.selectable && !known.has(p.id)).map((p) => p.id);
        if (missing.length) console.warn("[tutor] 3D parts missing from the knowledge base:", missing);
      })
      .catch(() => {});

    const xr = (navigator as XRNavigator).xr;
    xr?.isSessionSupported("immersive-ar").then(setArOk).catch(() => {});
    xr?.isSessionSupported("immersive-vr").then(setVrOk).catch(() => {});
  }, []);

  const submit = () => {
    if (!question.trim()) return;
    ask(question);
    setQuestion("");
  };

  const selectedName = selectedId ? PART_BY_ID[selectedId]?.displayName : null;
  const hoverName = hoveredId ? PART_BY_ID[hoveredId]?.displayName : null;
  const busy = status === "loading" || status === "streaming";

  return (
    <>
      <header className="topbar">
        <div className="brand">Heart Anatomy MR Tutor</div>
        <div className={`health ${health}`}>
          <span className="dot" /> AI backend {health === "checking" ? "…" : health}
        </div>
        <div className="xr-buttons">
          {arOk && <button onClick={() => xrStore.enterAR()}>Enter mixed reality</button>}
          {vrOk && <button onClick={() => xrStore.enterVR()}>Enter VR</button>}
        </div>
      </header>

      {hoverName && <div className="hover-tip">{hoverName}</div>}

      <section className="controls">
        <div className="row hint">
          {selectedName ? <>Selected: <b>{selectedName}</b></> : "Click a structure to select it"}
          <span className="muted"> · drag to rotate · scroll to zoom</span>
        </div>

        <div className="row">
          <select value={level} onChange={(e) => setLevel(e.target.value as UserLevel)}>
            {USER_LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          {PRESET_QUESTIONS.map((q) => (
            <button key={q} className="chip" disabled={!selectedId} onClick={() => ask(q)}>{q}</button>
          ))}
        </div>

        <div className="row">
          <input
            value={question}
            placeholder={selectedId ? `Ask about the ${selectedName?.toLowerCase()}…` : "Select a part first"}
            disabled={!selectedId}
            maxLength={500}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          />
          <button className="primary" disabled={!selectedId || !question.trim()} onClick={submit}>
            {busy ? "Asking…" : "Ask"}
          </button>
        </div>
      </section>
    </>
  );
}
