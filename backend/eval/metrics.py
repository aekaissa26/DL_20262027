"""Pure metric functions for the RAG evaluation (no LLM, no database: easy to unit-test).

Retrieval metrics (computed on answerable questions only):
    Hit@k      1 if at least one expected chunk is among the retrieved chunks, else 0
    Recall@k   share of the expected chunks that were retrieved
    RR         1 / rank of the first expected chunk (0 if none) -> averaged = MRR

Refusal metrics (computed on every question, positive class = "the system refused"):
    precision  of the refusals made, how many were correct
    recall     of the questions that should be refused, how many were refused
    accuracy   share of questions where refused == should_refuse
"""

from __future__ import annotations

import re
from statistics import mean

CITATION = re.compile(r"\[(\d+)\]")


def hit_at_k(expected: list[str], retrieved: list[str]) -> float:
    return 1.0 if any(c in retrieved for c in expected) else 0.0


def recall_at_k(expected: list[str], retrieved: list[str]) -> float:
    if not expected:
        return 0.0
    return sum(1 for c in expected if c in retrieved) / len(expected)


def reciprocal_rank(expected: list[str], retrieved: list[str]) -> float:
    for rank, chunk_id in enumerate(retrieved, start=1):
        if chunk_id in expected:
            return 1.0 / rank
    return 0.0


def refusal_scores(rows: list[tuple[bool, bool]]) -> dict[str, float]:
    """rows = [(should_refuse, refused), ...]"""
    tp = sum(1 for s, r in rows if s and r)
    fp = sum(1 for s, r in rows if not s and r)
    fn = sum(1 for s, r in rows if s and not r)
    tn = sum(1 for s, r in rows if not s and not r)
    total = len(rows) or 1
    return {
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "precision": tp / (tp + fp) if tp + fp else 0.0,
        "recall": tp / (tp + fn) if tp + fn else 0.0,
        "accuracy": (tp + tn) / total,
    }


def citation_check(answer: str, n_sources: int) -> tuple[bool, bool]:
    """Returns (has_citation, all_citations_valid). A citation [n] is valid if 1 <= n <= n_sources."""
    nums = [int(m) for m in CITATION.findall(answer)]
    if not nums:
        return False, True
    return True, all(1 <= n <= n_sources for n in nums)


def p95(values: list[float]) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    return s[min(len(s) - 1, int(round(0.95 * (len(s) - 1))))]


def avg(values: list[float]) -> float:
    return mean(values) if values else 0.0
