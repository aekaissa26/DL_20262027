from __future__ import annotations

import asyncio
import json
import logging
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from sse_starlette.sse import EventSourceResponse

from .config import get_settings
from .rag_engine import AnatomyRAGEngine, UnknownComponentError
from .schemas import ErrorResponse, ExplainAnatomyRequest, ExplainAnatomyResponse, HealthResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("heart_mr")

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Loading the embedding model + indexing is blocking and slow-ish: do it once, off the loop.
    engine = await asyncio.to_thread(AnatomyRAGEngine, settings)
    await asyncio.to_thread(engine.build_index)
    app.state.engine = engine
    logger.info("Engine ready: model=%s", settings.llm_model)
    yield


app = FastAPI(
    title="Heart Anatomy MR Tutor API",
    version="1.0.0",
    description="RAG backend that explains heart structures selected in a mixed-reality scene.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def get_engine(request: Request) -> AnatomyRAGEngine:
    """Dependency (overridden in tests)."""
    engine = getattr(request.app.state, "engine", None)
    if engine is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Engine is still starting up")
    return engine


ERROR_RESPONSES = {
    404: {"model": ErrorResponse, "description": "Unknown component_id"},
    502: {"model": ErrorResponse, "description": "LLM provider error"},
    504: {"model": ErrorResponse, "description": "LLM timeout"},
}


# --- Routes -------------------------------------------------------------------------------
@app.get("/health", response_model=HealthResponse, tags=["system"])
async def health(engine: AnatomyRAGEngine = Depends(get_engine)) -> HealthResponse:
    return HealthResponse(
        status="ok",
        indexed_chunks=engine.indexed_count(),
        components=len(engine.components),
        llm_model=settings.llm_model,
    )


@app.get("/api/v1/components", tags=["anatomy"])
async def list_components(engine: AnatomyRAGEngine = Depends(get_engine)) -> list[dict]:
    """Lets Unity validate its mesh names against the KB at startup."""
    return [
        {"component_id": c.component_id, "display_name": c.display_name,
         "category": c.category, "aliases": c.aliases}
        for c in engine.components.values()
    ]


@app.post("/api/v1/explain-anatomy", response_model=ExplainAnatomyResponse,
          responses=ERROR_RESPONSES, tags=["anatomy"])
async def explain_anatomy(
    req: ExplainAnatomyRequest, engine: AnatomyRAGEngine = Depends(get_engine)
) -> ExplainAnatomyResponse:
    """Non-streaming: returns the whole grounded answer as JSON."""
    try:
        return await engine.explain(req)
    except UnknownComponentError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Unknown component_id '{req.component_id}'")
    except asyncio.TimeoutError:
        logger.warning("LLM timeout for %s", req.component_id)
        raise HTTPException(status.HTTP_504_GATEWAY_TIMEOUT, "The language model took too long to answer")
    except Exception:  # provider/network errors: log details, return a safe message
        logger.exception("explain-anatomy failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not generate an explanation right now")


@app.post("/api/v1/explain-anatomy/stream", responses=ERROR_RESPONSES, tags=["anatomy"])
async def explain_anatomy_stream(
    req: ExplainAnatomyRequest, request: Request, engine: AnatomyRAGEngine = Depends(get_engine)
):
    """Streaming (Server-Sent Events). Events: meta, token*, done | error.
    Every `data:` line is a single-line JSON object so newlines in tokens are safe."""
    # Validate the component before opening the stream so Unity gets a real 404.
    try:
        engine.resolve_component(req.component_id)
    except UnknownComponentError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Unknown component_id '{req.component_id}'")

    async def event_source():
        try:
            async for evt in engine.explain_stream(req):
                if await request.is_disconnected():  # user selected another part / closed panel
                    logger.info("Client disconnected, stopping stream")
                    return
                yield {"event": evt["event"], "data": json.dumps(evt["data"], ensure_ascii=False)}
        except Exception:
            logger.exception("stream failed")
            yield {"event": "error", "data": json.dumps({"message": "Could not generate an explanation right now"})}

    return EventSourceResponse(event_source(), ping=15)
