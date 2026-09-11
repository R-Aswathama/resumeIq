"""The benchmark has independent labels; stubs test mechanics, never model quality."""
import asyncio
from collections import Counter

import pytest
from pydantic import ValidationError

from app.ai.mock import MockProvider
from app.ai.provider import EmbeddingBatch
from scripts.evaluate_hybrid_evidence import Dataset, RetrievalCase, evaluate_cases, load_dataset, metrics


def test_labeled_dataset_is_complete_and_separates_development_from_holdout():
    dataset = load_dataset()
    assert len(dataset.cases) == 50
    assert Counter(case.split for case in dataset.cases) == {"development": 40, "holdout": 10}
    assert Counter(case.kind for case in dataset.cases) == {
        "paraphrase": 24, "exact_alias": 12, "hard_negative": 8, "clarification": 6,
    }
    assert all(len(case.passages) >= 2 for case in dataset.cases)


def test_default_benchmark_runs_without_embeddings_and_does_not_claim_hybrid_results():
    result = asyncio.run(evaluate_cases(load_dataset().cases))
    assert result["lexical"]["overall"]["cases"] == 50
    assert result["hybrid"] is None
    assert result["embedding_input_tokens"] is None
    assert result["hybrid_status"] == "not_run_no_embeddings_requested"
    assert result["lexical"]["kinds"]["hard_negative"]["negative_retrieval_rate"] == 0
    assert result["lexical"]["kinds"]["clarification"]["clarification_misses"] == 0


def test_metrics_use_labels_not_similarity_scores():
    rows = [
        {"relevant_ids": ["p1"], "retrieved_ids": ["p1", "p2"], "kind": "exact_alias", "match_status": "potential_support", "elapsed_ms": 1},
        {"relevant_ids": ["p1"], "retrieved_ids": [], "kind": "paraphrase", "match_status": "not_found", "elapsed_ms": 3},
        {"relevant_ids": [], "retrieved_ids": ["p2"], "kind": "hard_negative", "match_status": "needs_clarification", "elapsed_ms": 2},
    ]
    result = metrics(rows)
    assert result["precision_at_2"] == 1 / 3
    assert result["recall_at_2"] == 1 / 2
    assert result["false_gap_rate"] == 1 / 2
    assert result["negative_retrieval_rate"] == 1
    assert result["median_elapsed_ms"] == 2
    assert metrics([])["precision_at_2"] is None


def test_missing_real_embedding_support_fails_instead_of_substituting_synthetic_vectors():
    with pytest.raises(RuntimeError, match="not_configured"):
        asyncio.run(evaluate_cases(load_dataset().cases[:1], MockProvider()))


def test_controlled_provider_exercises_comparison_and_usage_counting():
    class FixtureProvider(MockProvider):
        async def embed_texts(self, texts):
            return EmbeddingBatch(
                [[1.0, 0.0] if "automatic failover" in text or text.startswith("Topic:") else [0.0, 1.0] for text in texts],
                input_tokens=25,
            )

    result = asyncio.run(evaluate_cases(load_dataset().cases[:1], FixtureProvider()))
    assert result["lexical"]["overall"]["recall_at_2"] == 0
    assert result["hybrid"]["overall"]["recall_at_2"] == 1
    assert result["embedding_input_tokens"] == 25
    assert result["hybrid"]["cases"][0]["match_status"] == "needs_clarification"


def test_benchmark_rejects_duplicate_or_fabricated_labels():
    first = load_dataset().cases[0].model_dump()
    with pytest.raises(ValidationError, match="supplied passages"):
        RetrievalCase.model_validate({**first, "relevant_ids": ["invented-id"]})
    with pytest.raises(ValidationError, match="unique"):
        Dataset.model_validate({"version": 1, "description": "test", "cases": [first, first]})
