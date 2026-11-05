"""Resolve model-selected IDs against this request's source text, never model quotes."""
from __future__ import annotations

from dataclasses import dataclass
import logging

from pydantic import ValidationError

from app.schemas.analysis import QualitySuggestion, SuggestionEvidence
from app.schemas.evidence import SourceCitation, SourcePassage, SuggestedCitationBatch
from app.services.evidence_mapping import EvidenceContext, relevance, uncertain


logger = logging.getLogger("resumeiq.evidence")
_PRIORITY = {"required": "high", "preferred": "low", "unspecified": "medium"}


@dataclass(frozen=True)
class CitationSelection:
    references: dict[str, list[str]]
    invalid: bool = False
    required: bool = False


def read_citation_selection(raw: object, known_ids: set[str], *, required: bool) -> CitationSelection:
    if raw is None:
        return CitationSelection({}, required=required)
    try:
        batch = SuggestedCitationBatch.model_validate({"citations": raw})
        ids = [item.suggestion_id for item in batch.citations]
        if len(ids) != len(set(ids)) or not set(ids) <= known_ids:
            raise ValueError("Invalid suggestion reference IDs.")
    except (ValidationError, ValueError):
        logger.warning("Generated citation batch rejected; source references need review.")
        return CitationSelection({}, invalid=True, required=required)
    return CitationSelection({item.suggestion_id: item.source_ids for item in batch.citations}, required=required)


def as_evidence(passage: SourcePassage) -> SuggestionEvidence:
    return SuggestionEvidence(
        source=passage.source,
        locator=passage.locator,
        excerpt=passage.text,
        citation=SourceCitation(**passage.model_dump(include=set(SourceCitation.model_fields))),
    )


def _primary_skill_clause(text: str) -> str:
    """Strip contrast clauses ('the resume currently shows...') so only the target skill is queried."""
    clause = text.split(";")[0]
    for marker in ("the resume currently", "the resume shows", "your resume currently", "your resume shows"):
        idx = clause.lower().find(marker)
        if idx > 0:
            clause = clause[:idx]
    return clause.strip()


def ground_suggestion(
    suggestion: QualitySuggestion,
    context: EvidenceContext,
    selection: CitationSelection,
    *,
    original: str | None = None,
    identity: str | None = None,
) -> tuple[QualitySuggestion, tuple[str, ...]]:
    is_full_sentence = bool(identity) and (len(identity.split()) > 6 or any(ch in identity for ch in ".;,"))
    effective_identity = _primary_skill_clause(identity) if (identity and is_full_sentence) else identity
    query = effective_identity or original or _primary_skill_clause(suggestion.text) or f"{suggestion.text} {suggestion.reason}"
    requirements = context.matching_requirements(query)
    flags: list[str] = []
    selected: list[SourcePassage] = []
    requested = selection.references.get(suggestion.id, [])
    if selection.invalid:
        flags.append("invalid_citation_batch")
    elif selection.required and not requested:
        flags.append("missing_source_references")

    exact = context.original_bullet(original) if original else None
    for passage_id in requested:
        passage = context.resolve(passage_id)
        if passage is None:
            flags.append("invalid_source_reference")
        elif relevance(query, passage) <= 0:
            flags.append("unrelated_source_reference")
        elif original and passage.source == "resume" and (
            exact is None or passage.end <= exact.start or passage.start >= exact.end
        ):
            flags.append("unrelated_original_bullet_reference")
        else:
            selected.append(passage)

    # Server matches keep the report useful when optional provider citations are absent.
    # Any invalid provider selection stays flagged; it is not rescued into "verified".
    sources: list[SourcePassage] = [exact] if exact else []
    sources.extend(item.requirement for item in requirements)
    sources.extend(selected)
    if not any(item.source == "job_description" for item in sources):
        sources.extend(context.rank(query, "job_description", 1))
    if not original:
        sources.extend(context.rank(query, "resume", 2))
    if not sources:
        flags.append("no_matching_source_passage")
    if original and not exact:
        flags.append("original_source_not_indexed")

    resume_matches = [item for item in sources if item.source == "resume"]
    if suggestion.category in {"keyword", "summary"} and not resume_matches:
        flags.append("candidate_evidence_missing")
    if resume_matches and all(uncertain(item) for item in resume_matches):
        flags.append("candidate_evidence_needs_clarification")
    if suggestion.id == "job-fit-summary-1":
        flags.append("summary_evidence_is_partial")
    if context.report.resume_truncated or context.report.job_description_truncated:
        flags.append("source_coverage_limited")

    distinct: dict[str, SourcePassage] = {}
    for passage in sources:
        distinct.setdefault(passage.passage_id, passage)
    evidence = [as_evidence(passage) for passage in list(distinct.values())[:5]]
    updated = suggestion.model_copy(update={
        "evidence": evidence or [SuggestionEvidence(source="inference", locator="No matching source passage found")],
        "requirement_ids": [item.id for item in requirements],
        "citation_status": "needs_review" if flags else "model_selected" if selected else "server_matched" if evidence else "unavailable",
        "priority": _PRIORITY[requirements[0].importance] if requirements and suggestion.id != "job-fit-summary-1" else suggestion.priority,
    })
    if identity and suggestion.category == "missing_skill" and resume_matches:
        flags.append("existing_resume_mention_needs_review")
        if not is_full_sentence:
            updated.text = (
                f"Check the depth of your {identity} experience for this role. "
                "Related wording already appears in your resume; clarify what you actually did rather than adding an unsupported claim."
            )
            updated.reason = "The job requirement and related resume passages are shown below. A mention alone does not confirm the required level."
        updated.citation_status = "needs_review"
    if not requirements and suggestion.category == "missing_skill":
        flags.append("job_requirement_not_found")
        if not is_full_sentence:
            updated.text = f"Verify whether {identity or 'this skill'} is relevant to the role before changing your resume."
            updated.reason = "A supporting job requirement could not be located in the reviewed source text."
        updated.citation_status = "needs_review"
    return updated, tuple(dict.fromkeys(flags))
