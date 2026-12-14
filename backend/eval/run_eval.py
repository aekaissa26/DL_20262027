"""Evaluate the Heart Anatomy RAG.

Run from the backend/ folder (with the venv active):

    python -m eval.run_eval                 # retrieval only: fast, free, no LLM calls
    python -m eval.run_eval --llm           # + full answers: refusals, citations, latency (uses Groq)
    python -m eval.run_eval --llm --sleep 6 # slower, if you hit Groq rate limits (429)

Results are printed as tables and saved to eval/results/eval_<date>.json and .csv.
"""

from __future__ import annotations

import argparse
import asyncio
import csv
import json
import logging
import sys
import time
from datetime import datetime
from pathlib import Path

from app.rag_engine import AnatomyRAGEngine, is_refusal
from app.schemas import ExplainAnatomyRequest, UserLevel

from .metrics import avg, citation_check, hit_at_k, p95, recall_at_k, reciprocal_rank, refusal_scores

HERE = Path(__file__).parent


def load_items(path: Path, limit: int | None) -> list[dict]:
    items = json.loads(path.read_text(encoding="utf-8"))["items"]
    return items[:limit] if limit else items


def evaluate_retrieval(engine: AnatomyRAGEngine, items: list[dict]) -> list[dict]:
    rows = []
    for it in items:
        comp = engine.resolve_component(it["component_id"])
        res = engine._retrieve_sync(comp, it["question"], UserLevel(it["level"]))
        retrieved = [d.metadata["chunk_id"] for d, _ in res.docs]
        distances = [round(float(s), 3) for _, s in res.docs]
        row = {
            "id": it["id"], "component_id": it["component_id"], "question": it["question"],
            "should_refuse": it["should_refuse"], "expected": it["expected_chunks"],
            "retrieved": retrieved, "distances": distances,
            "retrieval_refused": len(retrieved) == 0,
        }
        if not it["should_refuse"]:
            row["hit"] = hit_at_k(it["expected_chunks"], retrieved)
            row["recall"] = recall_at_k(it["expected_chunks"], retrieved)
            row["rr"] = reciprocal_rank(it["expected_chunks"], retrieved)
        rows.append(row)
    return rows


async def evaluate_answers(engine: AnatomyRAGEngine, items: list[dict], rows: list[dict], sleep_s: float) -> None:
    by_id = {r["id"]: r for r in rows}
    for i, it in enumerate(items, start=1):
        row = by_id[it["id"]]
        req = ExplainAnatomyRequest(component_id=it["component_id"], user_query=it["question"],
                                    user_level=UserLevel(it["level"]))
        t0 = time.perf_counter()
        try:
            resp = await engine.explain(req)
            row["latency_ms"] = int((time.perf_counter() - t0) * 1000)
            row["answer"] = resp.answer
            row["empty"] = not resp.answer.strip()
            row["refused"] = (not row["empty"]) and ((not resp.grounded) or is_refusal(resp.answer))
            has_cit, valid = citation_check(resp.answer, len(resp.sources))
            row["has_citation"], row["citations_valid"] = has_cit, valid
        except Exception as e:  # rate limit, timeout...: record and continue
            row["error"] = f"{type(e).__name__}: {e}"[:200]
        status = 'ERROR' if 'error' in row else ('EMPTY' if row.get('empty') else ('refused' if row['refused'] else 'answered'))
        print(f"  [{i}/{len(items)}] {it['id']} {status}")
        if i < len(items):
            await asyncio.sleep(sleep_s)


def summarise(rows: list[dict], with_llm: bool, k: int) -> dict:
    ans = [r for r in rows if not r["should_refuse"]]
    summary = {
        "questions": len(rows), "answerable": len(ans), "should_refuse": len(rows) - len(ans), "k": k,
        f"hit@{k}": avg([r["hit"] for r in ans]),
        f"recall@{k}": avg([r["recall"] for r in ans]),
        "mrr": avg([r["rr"] for r in ans]),
        "false_retrieval_refusals": sum(1 for r in ans if r["retrieval_refused"]),
    }
    if with_llm:
        done = [r for r in rows if "error" not in r and "refused" in r]
        summary["llm_errors"] = len(rows) - len(done)
        summary["empty_answers"] = sum(1 for r in done if r.get("empty"))
        ans_done = [r for r in done if not r["should_refuse"]]
        summary["answer_success_rate"] = avg([1.0 if (not r["refused"] and not r.get("empty")) else 0.0 for r in ans_done])
        summary["refusal"] = refusal_scores([(r["should_refuse"], r["refused"]) for r in done])
        answered = [r for r in done if not r["refused"] and not r.get("empty")]
        summary["citation_rate"] = avg([1.0 if r["has_citation"] else 0.0 for r in answered])
        summary["valid_citation_rate"] = avg([1.0 if r["citations_valid"] else 0.0 for r in answered])
        lat = [r["latency_ms"] for r in done]
        summary["latency_ms_avg"] = round(avg(lat))
        summary["latency_ms_p95"] = p95(lat)
    return summary


def print_report(rows: list[dict], s: dict, with_llm: bool) -> None:
    k = s["k"]
    print("\n=== Per-question retrieval (answerable questions) ===")
    print(f"{'id':5} {'hit':>4} {'RR':>5}  first retrieved chunk")
    for r in rows:
        if r["should_refuse"]:
            continue
        first = r["retrieved"][0] if r["retrieved"] else "(none)"
        print(f"{r['id']:5} {int(r['hit']):>4} {r['rr']:>5.2f}  {first}")

    print("\n=== Summary ===")
    print(f"Questions: {s['questions']} ({s['answerable']} answerable, {s['should_refuse']} should be refused)")
    print(f"Hit@{k}:     {s[f'hit@{k}']:.1%}")
    print(f"Recall@{k}:  {s[f'recall@{k}']:.1%}")
    print(f"MRR:        {s['mrr']:.3f}")
    print(f"Answerable questions with no chunk retrieved: {s['false_retrieval_refusals']}")
    if with_llm:
        rf = s["refusal"]
        print(f"\nRefusal precision: {rf['precision']:.1%}   recall: {rf['recall']:.1%}   accuracy: {rf['accuracy']:.1%}")
        print(f"  (TP {rf['tp']}, FP {rf['fp']}, FN {rf['fn']}, TN {rf['tn']})")
        print(f"Answers with citations:  {s['citation_rate']:.1%}   valid citations: {s['valid_citation_rate']:.1%}")
        print(f"Answerable questions answered (non-empty): {s['answer_success_rate']:.1%}   empty answers: {s['empty_answers']}")
        print(f"Latency: avg {s['latency_ms_avg']} ms, p95 {s['latency_ms_p95']} ms   LLM errors: {s['llm_errors']}")


def save(rows: list[dict], summary: dict) -> Path:
    out_dir = HERE / "results"
    out_dir.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    json_path = out_dir / f"eval_{stamp}.json"
    json_path.write_text(json.dumps({"summary": summary, "rows": rows}, indent=2, ensure_ascii=False), encoding="utf-8")
    cols = ["id", "component_id", "question", "should_refuse", "hit", "recall", "rr", "retrieval_refused",
            "refused", "has_citation", "citations_valid", "latency_ms", "error", "retrieved", "distances", "answer"]
    with (out_dir / f"eval_{stamp}.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({**r, "retrieved": " | ".join(r["retrieved"]), "distances": " | ".join(map(str, r["distances"]))})
    return json_path


def main() -> None:
    p = argparse.ArgumentParser(description="Evaluate the Heart Anatomy RAG")
    p.add_argument("--set", default=str(HERE / "eval_set.json"), help="path to the evaluation set")
    p.add_argument("--llm", action="store_true", help="also generate answers (calls the LLM)")
    p.add_argument("--sleep", type=float, default=4.0, help="seconds between LLM calls (rate limits)")
    p.add_argument("--limit", type=int, default=None, help="only the first N questions")
    args = p.parse_args()

    logging.basicConfig(level=logging.WARNING)
    if sys.platform == "win32":  # avoids the harmless 'Event loop is closed' message on exit
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    engine = AnatomyRAGEngine()
    engine.build_index()
    items = load_items(Path(args.set), args.limit)

    print(f"Retrieval on {len(items)} questions ...")
    rows = evaluate_retrieval(engine, items)
    if args.llm:
        print(f"Generating answers (pause {args.sleep}s between calls) ...")
        asyncio.run(evaluate_answers(engine, items, rows, args.sleep))

    summary = summarise(rows, args.llm, engine.settings.retrieval_k)
    print_report(rows, summary, args.llm)
    print(f"\nSaved: {save(rows, summary)}")


if __name__ == "__main__":
    main()
