# Heart MR Tutor: web frontend (Next.js + React Three Fiber + WebXR)

Runs in any desktop browser for development, and in **mixed reality** in the Meta Quest browser
(passthrough), or AR on Android Chrome. Talks to the FastAPI backend through a Next.js proxy.

```
web/
├── app/
│   ├── page.tsx                 loads the 3D app (client only)
│   ├── layout.tsx, globals.css
│   └── api/
│       ├── explain/route.ts     POST -> backend /api/v1/explain-anatomy/stream (SSE passthrough)
│       ├── components/route.ts  GET  -> backend /api/v1/components
│       └── health/route.ts      GET  -> backend /health
├── components/
│   ├── HeartApp.tsx             Canvas, lights, XR store, desktop vs headset placement
│   ├── HeartModel.tsx           all parts + the answer panel
│   ├── AnatomyPart.tsx          one selectable structure (hover / select / related highlight)
│   ├── InfoPanel3D.tsx          3D answer panel + preset-question buttons (visible in the headset)
│   └── ControlsOverlay.tsx      2D desktop controls: level, presets, free question, Enter MR
└── lib/
    ├── anatomy.ts               SCHEMATIC heart geometry; part ids = KB component_ids
    ├── store.ts                 zustand state + ask() with cancel-on-new-selection
    ├── sse.ts                   SSE parser with first-byte / idle timeouts
    ├── types.ts                 API types (mirror backend schemas.py)
    └── backend.ts               BACKEND_URL (server side)
```

## Run (desktop)

1. Start the backend (in `backend/`): `uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload`
2. In `web/`:
   ```
   npm install
   copy .env.local.example .env.local      (Mac/Linux: cp)
   npm run dev
   ```
3. Open http://localhost:3000. The top bar should show **AI backend online**.
4. Click a structure, then use the presets or type a question.

## Run on a Meta Quest (mixed reality)

WebXR needs HTTPS when the page is not on `localhost`:

1. `npm run dev:https` (creates a local self-signed certificate on first run).
2. Find your PC's IP (`ipconfig`), e.g. 192.168.1.20. PC and headset on the same Wi-Fi.
3. In the Quest browser open `https://192.168.1.20:3000`, accept the certificate warning,
   then press **Enter mixed reality**.
4. Point with a controller or hand ray; pinch / trigger to select. The answer panel floats beside the heart.

The browser only talks to Next.js, which forwards to the backend, so the backend can stay on plain HTTP.

## Replacing the schematic heart

`lib/anatomy.ts` builds a simple placeholder heart (ellipsoids and tubes), so the whole pipeline works now.
For a real model (e.g. BodyParts3D, CC BY: credit it), name each mesh with its KB `component_id`,
export a `.glb` from Blender, load it with drei's `useGLTF`, and render each named mesh with the same
hover / select logic as `AnatomyPart.tsx`.
