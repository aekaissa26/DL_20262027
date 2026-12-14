"""API contract tests with a fake engine (no LLM, no embeddings needed).

Run from backend/:  pytest -q
"""

from fastapi.testclient import TestClient

from app.main import app, get_engine
from app.rag_engine import UnknownComponentError
from app.schemas import ExplainAnatomyResponse


class _Comp:
    component_id = "LeftVentricle"
    display_name = "Left ventricle"
    category = "chamber"
    aliases = ["LV"]


class FakeEngine:
    components = {"LeftVentricle": _Comp()}

    def indexed_count(self) -> int:
        return 3

    def resolve_component(self, cid: str):
        if cid.lower() not in ("leftventricle", "lv"):
            raise UnknownComponentError(cid)
        return _Comp()

    async def explain(self, req):
        self.resolve_component(req.component_id)
        return ExplainAnatomyResponse(
            component_id="LeftVentricle", display_name="Left ventricle",
            answer="Occlusion of the LAD causes anterior wall infarction [1].",
            grounded=True, sources=[], related_components=["LeftAnteriorDescendingArtery"], latency_ms=5,
        )

    async def explain_stream(self, req):
        yield {"event": "meta", "data": {"component_id": "LeftVentricle", "grounded": True}}
        yield {"event": "token", "data": {"text": "Hello "}}
        yield {"event": "token", "data": {"text": "heart"}}
        yield {"event": "done", "data": {"latency_ms": 1}}


# No `with TestClient(...)` -> lifespan (real model loading) is not executed.
app.dependency_overrides[get_engine] = lambda: FakeEngine()
client = TestClient(app)

PAYLOAD = {
    "component_id": "LeftVentricle",
    "user_query": "What happens if this artery is blocked?",
    "user_level": "medical_student",
}


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["indexed_chunks"] == 3


def test_explain_ok():
    r = client.post("/api/v1/explain-anatomy", json=PAYLOAD)
    assert r.status_code == 200
    body = r.json()
    assert body["grounded"] is True
    assert "LeftAnteriorDescendingArtery" in body["related_components"]


def test_unknown_component_404():
    r = client.post("/api/v1/explain-anatomy", json={**PAYLOAD, "component_id": "Spleen"})
    assert r.status_code == 404


def test_validation_rejects_bad_ids_and_levels():
    assert client.post("/api/v1/explain-anatomy", json={**PAYLOAD, "component_id": "Left Ventricle!"}).status_code == 422
    assert client.post("/api/v1/explain-anatomy", json={**PAYLOAD, "user_level": "wizard"}).status_code == 422
    assert client.post("/api/v1/explain-anatomy", json={**PAYLOAD, "user_query": "   "}).status_code == 422


def test_stream_events():
    with client.stream("POST", "/api/v1/explain-anatomy/stream", json=PAYLOAD) as r:
        assert r.status_code == 200
        text = "".join(r.iter_text())
    assert "event: meta" in text and "event: token" in text and "event: done" in text
