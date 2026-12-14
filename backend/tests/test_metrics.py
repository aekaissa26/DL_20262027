from eval.metrics import citation_check, hit_at_k, p95, recall_at_k, reciprocal_rank, refusal_scores


def test_retrieval_metrics():
    assert hit_at_k(["a"], ["b", "a"]) == 1.0
    assert hit_at_k(["a"], ["b"]) == 0.0
    assert recall_at_k(["a", "c"], ["a", "b"]) == 0.5
    assert reciprocal_rank(["a"], ["b", "a"]) == 0.5
    assert reciprocal_rank(["a"], []) == 0.0


def test_refusal_scores():
    r = refusal_scores([(True, True), (True, False), (False, True), (False, False)])
    assert (r["precision"], r["recall"], r["accuracy"]) == (0.5, 0.5, 0.5)


def test_citations_and_latency():
    assert citation_check("text [1][2]", 2) == (True, True)
    assert citation_check("text [3]", 2) == (True, False)
    assert citation_check("no citation", 2) == (False, True)
    assert p95([1, 2, 3, 4, 100]) == 100
