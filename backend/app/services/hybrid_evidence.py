"""Optional, request-local retrieval. Semantic candidates still require source review."""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, replace
import logging
import math
import re
from time import perf_counter
from typing import Literal

from app.ai.provider import EmbeddingBatch, EmbeddingProviderError, LLMProvider
from app.schemas.evidence import HybridRetrievalStatus, RequirementEvidence, SourcePassage
from app.services import knowledge
from app.services.evidence_mapping import EvidenceContext, relevance, uncertain
from app.services.sanitize import sanitize_for_prompt


logger = logging.getLogger("resumeiq.hybrid-evidence")
Mode = Literal["off", "shadow", "active"]
RRF_K = 60
MAX_EMBEDDING_INPUTS = 104
MAX_INPUT_CHARACTERS = 1200
MAX_BATCH_CHARACTERS = 60_000
_EXACT_CREDENTIAL = re.compile(r"\b(?:CISSP|CISM|PMP|CCNA|CCNP|CKA|CKAD|CFA|CPA|[A-Z]{2,6}-\d{2,4})\b")
_QUANTIFIED_REQUIREMENT = re.compile(r"\b\d+\+?\s+(?:years?|months?)\b", re.I)
_CONCEPTUAL_SKILLS = {"Distributed Systems", "System Design", "Scalability", "Observability", "Testing", "Algorithms", "Machine Learning", "LLM/GenAI", "Microservices"}


@dataclass(frozen=True)
class HybridRetrievalResult:
    context: EvidenceContext
    diagnostics: HybridRetrievalStatus | None = None


def normalized_vectors(batch: EmbeddingBatch, expected_count: int) -> list[tuple[float, ...]]:
    if len(batch.vectors) != expected_count:
        raise ValueError("Embedding count mismatch.")
    vectors: list[tuple[float, ...]] = []
    dimension: int | None = None
    for vector in batch.vectors:
        if not isinstance(vector, (list, tuple)) or not 1 <= len(vector) <= 8192:
            raise ValueError("Invalid embedding dimensions.")
        if dimension is not None and len(vector) != dimension:
            raise ValueError("Inconsistent embedding dimensions.")
        dimension = len(vector)
        if any(type(value) not in (int, float) or not math.isfinite(value) for value in vector):
            raise ValueError("Non-finite embedding.")
        norm = math.hypot(*vector)
        if norm == 0 or not math.isfinite(norm):
            raise ValueError("Invalid embedding norm.")
        vectors.append(tuple(value / norm for value in vector))
    if batch.input_tokens is not None and (type(batch.input_tokens) is not int or batch.input_tokens < 0):
        raise ValueError("Invalid token usage.")
    return vectors


def semantic_allowed(requirement: RequirementEvidence, passage: SourcePassage) -> bool:
    if requirement.topic in knowledge.SKILL_VOCAB and requirement.topic not in _CONCEPTUAL_SKILLS:
        if requirement.topic not in knowledge.extract_skills(passage.text):
            return False
    credentials = _EXACT_CREDENTIAL.findall(requirement.topic)
    return all(re.search(r"(?<!\w)" + re.escape(credential) + r"(?!\w)", passage.text, re.I) for credential in credentials)


def fuse_requirement(
    context: EvidenceContext,
    requirement: RequirementEvidence,
    passages: list[SourcePassage],
    vectors: dict[str, tuple[float, ...]],
    query_vector: tuple[float, ...],
    *,
    min_similarity: float,
) -> RequirementEvidence:
    lexical = [
        passage for passage in context.rank(requirement.topic, "resume", limit=len(passages))
        if semantic_allowed(requirement, passage)
    ]
    semantic = []
    for passage in passages:
        if not semantic_allowed(requirement, passage):
            continue
        similarity = sum(left * right for left, right in zip(query_vector, vectors[passage.passage_id], strict=True))
        if similarity >= min_similarity:
            semantic.append((similarity, passage))
    semantic.sort(key=lambda item: (-item[0], uncertain(item[1]), item[1].start))
    scores: dict[str, float] = {}
    for ranking in (lexical, [passage for _, passage in semantic]):
        for rank, passage in enumerate(ranking, start=1):
            scores[passage.passage_id] = scores.get(passage.passage_id, 0) + 1 / (RRF_K + rank)
    ranked = sorted(
        (passage for passage in passages if passage.passage_id in scores),
        key=lambda passage: (
            -scores[passage.passage_id], uncertain(passage),
            -relevance(requirement.topic, passage), passage.start,
        ),
    )[:2]
    semantic_only = [passage.passage_id for passage in ranked if relevance(requirement.topic, passage) == 0]
    if not ranked:
        status = "not_found"
    elif semantic_only or _QUANTIFIED_REQUIREMENT.search(requirement.requirement.text) or all(uncertain(passage) for passage in ranked):
        status = "needs_clarification"
    else:
        status = "potential_support"
    return requirement.model_copy(update={
        "resume_evidence": ranked,
        "semantic_source_ids": semantic_only,
        "match_status": status,
    })


async def apply_hybrid_evidence(
    context: EvidenceContext,
    provider: LLMProvider,
    *,
    mode: Mode,
    timeout_seconds: float,
    min_similarity: float,
) -> HybridRetrievalResult:
    if mode == "off":
        return HybridRetrievalResult(context)
    started = perf_counter()

    def complete(status: HybridRetrievalStatus, updated: EvidenceContext = context) -> HybridRetrievalResult:
        report = updated.report.model_copy(update={"hybrid_retrieval": status})
        logger.info(
            "hybrid_evidence mode=%s status=%s reason=%s requirements=%d changed=%d semantic_candidates=%d input_tokens=%s elapsed_ms=%d",
            status.mode, status.status, status.reason or "-", status.compared_requirements,
            status.changed_requirements, status.semantic_candidates,
            status.input_tokens if status.input_tokens is not None else "-", status.elapsed_ms,
        )
        return HybridRetrievalResult(replace(updated, report=report), status)

    def failure(reason: Literal["not_configured", "provider_unavailable", "invalid_response", "timeout", "input_limit", "no_candidates"]) -> HybridRetrievalResult:
        return complete(HybridRetrievalStatus(
            mode=mode, status="skipped" if reason == "no_candidates" else "unavailable",
            reason=reason, elapsed_ms=round((perf_counter() - started) * 1000),
        ))

    passages = [passage for passage in context.passages if passage.source == "resume"]
    requirements = context.report.requirements
    if not passages or not requirements:
        return failure("no_candidates")
    inputs = [
        f"Resume section: {sanitize_for_prompt(passage.locator, 160)}\n{sanitize_for_prompt(passage.text, 500)}"
        for passage in passages
    ]
    queries = [
        f"Topic: {sanitize_for_prompt(item.topic, 500)}\nJob requirement: {sanitize_for_prompt(item.requirement.text, 500)}"
        for item in requirements
    ]
    unique_inputs = list(dict.fromkeys(inputs + queries))
    if len(unique_inputs) > MAX_EMBEDDING_INPUTS or any(len(text) > MAX_INPUT_CHARACTERS for text in unique_inputs) or sum(map(len, unique_inputs)) > MAX_BATCH_CHARACTERS:
        return failure("input_limit")
    try:
        batch = await asyncio.wait_for(provider.embed_texts(unique_inputs), timeout_seconds)
        normalized = normalized_vectors(batch, len(unique_inputs))
    except asyncio.CancelledError:
        raise
    except TimeoutError:
        return failure("timeout")
    except EmbeddingProviderError as exc:
        return failure(exc.code)
    except (AttributeError, TypeError, ValueError, OverflowError):
        return failure("invalid_response")
    by_input = dict(zip(unique_inputs, normalized, strict=True))
    vectors = {passage.passage_id: by_input[text] for passage, text in zip(passages, inputs, strict=True)}
    hybrid = [
        fuse_requirement(context, item, passages, vectors, by_input[query], min_similarity=min_similarity)
        for item, query in zip(requirements, queries, strict=True)
    ]
    changed = sum(
        [passage.passage_id for passage in old.resume_evidence] != [passage.passage_id for passage in new.resume_evidence]
        for old, new in zip(requirements, hybrid, strict=True)
    )
    diagnostics = HybridRetrievalStatus(
        mode=mode, status="compared" if mode == "shadow" else "applied",
        elapsed_ms=round((perf_counter() - started) * 1000),
        input_tokens=batch.input_tokens, compared_requirements=len(requirements),
        changed_requirements=changed, semantic_candidates=sum(len(item.semantic_source_ids) for item in hybrid),
    )
    if mode == "shadow":
        return complete(diagnostics)
    return complete(diagnostics, replace(context, report=context.report.model_copy(update={
        "method": "hybrid_rrf_v1", "requirements": hybrid,
    })))
