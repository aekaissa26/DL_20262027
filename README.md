heart-mr-tutor/
├── backend/ Python · FastAPI · RAG
│ ├── app/
│ │ ├── main.py API routes, error handling, SSE streaming
│ │ ├── rag_engine.py Knowledge base loading, indexing, retrieval, prompt, LLM call
│ │ ├── schemas.py Request / response models (Pydantic)
│ │ └── config.py Settings read from .env
│ ├── data/
│ │ └── knowledge_base.json 10 heart structures, 26 text chunks
│ ├── eval/
│ │ ├── eval_set.json 33 test questions
│ │ ├── metrics.py Hit@5, MRR, refusal precision/recall, citations
│ │ └── run_eval.py Runs the evaluation, saves JSON/CSV results
│ ├── tests/ pytest tests (API + metrics)
│ ├── requirements.txt
│ └── .env.example
└── web/ TypeScript · Next.js · React Three Fiber · WebXR
├── app/
│ ├── page.tsx Loads the 3D application
│ └── api/ Proxy routes to the backend (explain, components, health)
├── components/
│ ├── HeartApp.tsx 3D canvas, camera, mixed-reality session
│ ├── HeartModel.tsx All heart parts + answer panel
│ ├── AnatomyPart.tsx One selectable part (hover, click, highlight)
│ ├── InfoPanel3D.tsx Answer panel inside the 3D scene
│ └── ControlsOverlay.tsx Level, preset questions, free question, backend status
├── lib/
│ ├── anatomy.ts Simplified 3D heart geometry (part ids = knowledge base ids)
│ ├── store.ts Shared state (Zustand), sends questions
│ └── sse.ts Reads the streamed answer
├── package.json
└── .env.local.example
