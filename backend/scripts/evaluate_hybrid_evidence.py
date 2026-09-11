"""Compare retrieval candidates against synthetic labels, without generating resume claims."""
from __future__ import annotations

import argparse
import asyncio
import json
from pathlib import Path
from statistics import median
from time import perf_counter
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.ai.provider import LLMProvider
from app.config import settings
from app.services.evidence_mapping import build_evidence_context
from app.services.hybrid_evidence import apply_hybrid_evidence


DEFAULT_DATASET = Path(__file__).resolve().parents[1] / "evaluation" / "hybrid_evidence_cases.json"


class PassageLabel(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=40)
    section: Literal["Experience", "Projects", "Education", "Skills"] = "Experience"
    text: str = Field(min_length=1, max_length=500)


class RetrievalCase(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=80)
    split: Literal["development", "holdout"]
    kind: Literal["paraphrase", "exact_alias", "hard_negative", "clarification"]
    requirement: str = Field(min_length=1, max_length=500)
    passages: list[PassageLabel] = Field(min_length=1, max_length=8)
    relevant_ids: list[str] = Field(max_length=8)

    @model_validator(mode="after")
    def validate_labels(self):
        ids = [item.id for item in self.passages]
        if len(ids) != len(set(ids)) or len({item.text for item in self.passages}) != len(ids):
            raise ValueError("Passage IDs and text must be unique within each case.")
        if not set(self.relevant_ids) <= set(ids) or len(self.relevant_ids) != len(set(self.relevant_ids)):
            raise ValueError("Relevant IDs must name distinct supplied passages.")
        if (self.kind == "hard_negative") != (not self.relevant_ids):
            raise ValueError("Only hard-negative cases have no relevant passages.")
        return self


class Dataset(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Literal[1]
    description: str
    cases: list[RetrievalCase] = Field(min_length=1, max_length=1000)

    @model_validator(mode="after")
    def unique_ids(self):
        if len({case.id for case in self.cases}) != len(self.cases):
            raise ValueError("Benchmark case IDs must be unique.")
        return self


def load_dataset(path: Path = DEFAULT_DATASET) -> Dataset:
    return Dataset.model_validate_json(path.read_text(encoding="utf-8"))


def metrics(rows: list[dict]) -> dict:
    relevant = sum(len(row["relevant_ids"]) for row in rows)
    returned = sum(len(row["retrieved_ids"]) for row in rows)
    correct = sum(len(set(row["relevant_ids"]) & set(row["retrieved_ids"])) for row in rows)
    positives = [row for row in rows if row["relevant_ids"]]
    negatives = [row for row in rows if not row["relevant_ids"]]
    clarified = [row for row in rows if row["kind"] == "clarification"]
    return {
        "cases": len(rows),
        "precision_at_2": correct / returned if returned else None,
        "recall_at_2": correct / relevant if relevant else None,
        "false_gap_rate": sum(not row["retrieved_ids"] for row in positives) / len(positives) if positives else None,
        "negative_retrieval_rate": sum(bool(row["retrieved_ids"]) for row in negatives) / len(negatives) if negatives else None,
        "clarification_misses": sum(row["match_status"] != "needs_clarification" for row in clarified),
        "median_elapsed_ms": round(median(row["elapsed_ms"] for row in rows), 2) if rows else None,
    }


async def evaluate_cases(
    cases: list[RetrievalCase],
    provider: LLMProvider | None = None,
    *,
    min_similarity: float = 0.65,
) -> dict:
    lexical_rows = []
    hybrid_rows = []
    tokens = 0
    usage_known = True
    for case in cases:
        resume = "\n".join(f"{passage.section}\n- {passage.text}" for passage in case.passages)
        started = perf_counter()
        context = build_evidence_context(resume, f"Requirements\n{case.requirement}")
        if len(context.report.requirements) != 1:
            raise ValueError(f"Benchmark case {case.id} must map to exactly one requirement.")
        lexical_ms = (perf_counter() - started) * 1000
        by_text = {passage.text: passage.id for passage in case.passages}

        def row(item, elapsed):
            return {
                "id": case.id, "split": case.split, "kind": case.kind,
                "relevant_ids": case.relevant_ids,
                "retrieved_ids": [by_text[passage.text] for passage in item.resume_evidence],
                "match_status": item.match_status, "elapsed_ms": round(elapsed, 2),
            }

        lexical_rows.append(row(context.report.requirements[0], lexical_ms))
        if provider is not None:
            result = await apply_hybrid_evidence(
                context, provider, mode="active",
                timeout_seconds=settings.hybrid_evidence_timeout_seconds, min_similarity=min_similarity,
            )
            if result.diagnostics is None or result.diagnostics.status != "applied":
                reason = result.diagnostics.reason if result.diagnostics else "missing_diagnostics"
                raise RuntimeError(f"Real embedding evaluation unavailable for case {case.id}: {reason}")
            usage_known = usage_known and result.diagnostics.input_tokens is not None
            tokens += result.diagnostics.input_tokens or 0
            hybrid_rows.append(row(result.context.report.requirements[0], lexical_ms + result.diagnostics.elapsed_ms))

    def summarize(rows):
        return {
            "overall": metrics(rows),
            "splits": {split: metrics([row for row in rows if row["split"] == split]) for split in ("development", "holdout")},
            "kinds": {kind: metrics([row for row in rows if row["kind"] == kind]) for kind in ("paraphrase", "exact_alias", "hard_negative", "clarification")},
            "cases": rows,
        }

    return {
        "dataset_kind": "synthetic_hand_labeled",
        "scope": "Candidate retrieval only; this does not measure generated claim truthfulness or hiring outcomes.",
        "lexical": summarize(lexical_rows),
        "hybrid": summarize(hybrid_rows) if provider is not None else None,
        "hybrid_status": "evaluated" if provider is not None else "not_run_no_embeddings_requested",
        "min_similarity": min_similarity,
        "embedding_input_tokens": tokens if provider is not None and usage_known else None,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--provider", choices=("lexical", "azure"), default="lexical")
    parser.add_argument("--split", choices=("all", "development", "holdout"), default="all")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    dataset = load_dataset(args.dataset)
    cases = [case for case in dataset.cases if args.split == "all" or case.split == args.split]
    if not cases:
        parser.error("No cases selected.")
    provider = None
    if args.provider == "azure":
        if not settings.azure_openai_embedding_deployment:
            parser.error("Configure AZURE_OPENAI_EMBEDDING_DEPLOYMENT before requesting real embeddings.")
        from app.ai.factory import get_provider
        provider = get_provider()
        if provider.name != "azure_openai":
            parser.error("The Azure OpenAI provider is unavailable; no synthetic fallback is evaluated.")
    try:
        result = asyncio.run(evaluate_cases(cases, provider, min_similarity=settings.hybrid_evidence_min_similarity))
    except (RuntimeError, ValueError) as exc:
        parser.exit(1, f"Benchmark failed: {exc}\n")
    encoded = json.dumps(result, indent=2) + "\n"
    if args.output:
        args.output.write_text(encoded, encoding="utf-8")
    else:
        print(encoded, end="")


if __name__ == "__main__":
    main()
