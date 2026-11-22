"""Evidence-first quality checks for AI-generated resume recommendations.

The main analysis model is allowed to generate useful ideas.  This module is the
separate gate that turns those ideas into candidate-facing recommendations:

1. normalise the public result into stable suggestion records and source pointers;
2. apply deterministic safety and relevance rules;
3. optionally ask the configured provider to score the survivors; and
4. keep uncertainty visible when the evaluator cannot complete.

It intentionally never logs a resume, job description, suggestion text, or model
reasoning.  Only aggregate counters are handed to analytics.
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, replace
from difflib import SequenceMatcher
import re
import time
from typing import Iterable

from app.ai.provider import AnalysisInput, LLMProvider
from app.config import settings
from app.schemas.analysis import (
    AnalysisResult,
    EvaluatedSuggestion,
    EvidenceSource,
    QualitySuggestion,
    ResumeReview,
    SuggestionEvaluation,
    SuggestionEvaluationBatch,
    SuggestionEvidence,
    SuggestionPriority,
    SuggestionQualitySummary,
)
from app.services import knowledge
from app.services.evidence_citations import ground_suggestion, read_citation_selection


_WORD_RE = re.compile(r"[a-zA-Z][a-zA-Z0-9+#./-]*")
_METRIC_RE = re.compile(
    r"\b\d+(?:\.\d+)?\s*(?:%|percent|ms|milliseconds?|seconds?|minutes?|hours?|users?|"
    r"requests?|req/s|rps|x)(?!\w)|\b\d+(?:\.\d+)?[kmb]\b",
    re.IGNORECASE,
)
_PLACEHOLDER_RE = re.compile(
    r"(?:<\s*[A-Za-z0-9_ ]{1,16}\s*>|\[\s*(?:x|y|z|n|metric|number|percentage|percent|scale|company|role|insert[^\]]*)\s*\]|\b(?:x|y|n)\s*%|\b(?:tbd|todo)\b)",
    re.IGNORECASE,
)
# Tight tool-level synonyms (NOT broad multi-tool buckets) so dedupe never merges distinct products.
_DIRECT_SKILL_SYNONYMS: dict[str, str] = {
    "k8s": "kubernetes",
    "postgres": "postgresql",
    "nodejs": "node.js",
    "node": "node.js",
    "reactjs": "react",
    "react.js": "react",
    "nextjs": "next.js",
    "vuejs": "vue",
    "vue.js": "vue",
    "golang": "go",
    "cpp": "c++",
    "dotnet": "c#",
    ".net": "c#",
    "cicd": "ci/cd",
    "iac": "terraform",
    "infrastructure as code": "terraform",
    "amazon web services": "aws",
    "google cloud": "gcp",
    "microsoft azure": "azure",
    "oauth2": "oauth",
    "rest": "rest apis",
    "restful": "rest apis",
    "rest api": "rest apis",
    "retrieval-augmented generation": "rag",
    "llms": "llm",
    "apache kafka": "kafka",
    "apache spark": "spark",
    "tailwindcss": "tailwind",
}
_CONDITIONAL_PHRASES = (
    "if you have",
    "if applicable",
    "only if",
    "only ones you truly have",
    "only skills you truly have",
    "do not claim",
    "honestly claim",
    "if true",
)
_HARD_FAILURE_FLAGS = {
    "unsupported_claim",
    "unsupported_skill_claim",
    "invented_metric",
    "contains_placeholder",
    "rewritten_bullet_not_in_resume",
    "rewritten_bullet_changes_facts",
    "missing_job_description",
    "unrelated_to_target_job",
}
# Match the existing 0.65 confidence floor on the evaluator's 0-100 scale.
_MIN_VERIFICATION_SCORE = 65


@dataclass(frozen=True)
class _Candidate:
    suggestion: QualitySuggestion
    source_group: str | None = None
    source_index: int | None = None
    source_identity: str | None = None
    grounded_source: str | None = None
    evidence_flags: tuple[str, ...] = ()


@dataclass(frozen=True)
class QualityRun:
    summary: SuggestionQualitySummary
    suggestions: list[EvaluatedSuggestion]


def _tokens(value: str) -> set[str]:
    return {
        word.lower()
        for word in _WORD_RE.findall(value)
        if len(word) > 2 and word.lower() not in {"the", "and", "with", "your", "this", "that", "for", "from", "into", "only", "have"}
    }


def _excerpt(text: str, needle: str) -> str | None:
    """Return one bounded source line containing ``needle`` for a report only."""
    needle_tokens = _tokens(needle)
    if not needle_tokens:
        return None
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if needle_tokens & _tokens(line):
            return line[:500]
    return None


def _original_source_span(resume_text: str, original: str) -> str | None:
    """Locate the full original text, allowing source line wrapping and spacing."""
    words = original.split()
    if not words:
        return None
    pattern = r"(?<!\w)" + r"\s+".join(re.escape(word) for word in words) + r"(?!\w)"
    match = re.search(pattern, resume_text, re.IGNORECASE)
    return match.group(0) if match else None


def _evidence(source: EvidenceSource, locator: str, text: str, needle: str) -> SuggestionEvidence:
    return SuggestionEvidence(source=source, locator=locator, excerpt=_excerpt(text, needle))


def _suggestion_id(category: str, index: int) -> str:
    return f"{category}-{index + 1}"


def _priority(index: int) -> SuggestionPriority:
    return "high" if index < 2 else "medium"


def _collect_candidates(result: AnalysisResult, resume_text: str, jd_text: str) -> list[_Candidate]:
    """Map legacy result fields to one consistent, evidence-bearing surface."""
    candidates: list[_Candidate] = []
    resume_skills = knowledge.extract_skills(resume_text)
    jd_skills = knowledge.extract_skills(jd_text)

    for index, skill in enumerate(result.missing_skills):
        is_sentence = len(skill.split()) > 6 or any(ch in skill for ch in ".;,")
        primary_clause = skill.split(";")[0].strip() if is_sentence else skill
        extracted = knowledge.extract_skills(primary_clause)
        needle = sorted(extracted)[0] if extracted else primary_clause
        has_jd_skill = bool(extracted & jd_skills) if is_sentence else (skill in jd_skills)
        candidates.append(_Candidate(
            QualitySuggestion(
                id=_suggestion_id("missing-skill", index),
                category="missing_skill",
                text=skill if is_sentence else (
                    f"{skill} appears in the job description. If you have hands-on experience with it, "
                    "add one specific example; do not claim it otherwise."
                ),
                reason=(
                    f"{needle} is a target-role requirement that is not clearly evidenced in this resume."
                    if not is_sentence or extracted
                    else "Target-role requirement that is not clearly evidenced in this resume."
                ),
                evidence=[_evidence("job_description", "Job description", jd_text, needle)],
                priority=_priority(index),
                confidence=0.9 if has_jd_skill else 0.45,
            ),
            "missing_skills",
            index,
            source_identity=skill,
        ))

    for index, addition in enumerate(result.resume_additions):
        matching_skills = knowledge.extract_skills(f"{addition.add} {addition.reason}") & jd_skills
        evidence = [
            _evidence("job_description", "Job description", jd_text, sorted(matching_skills)[0] if matching_skills else result.target_role or "role")
        ] if matching_skills or result.target_role else [
            SuggestionEvidence(source="inference", locator="Resume quality heuristic")
        ]
        category = "summary" if addition.section.lower() == "summary" else "keyword"
        candidates.append(_Candidate(
            QualitySuggestion(
                id=_suggestion_id("resume-addition", index),
                category=category,
                text=addition.add,
                reason=addition.reason,
                evidence=evidence,
                priority=_priority(index),
                confidence=0.75 if matching_skills or result.target_role else 0.5,
            ),
            "resume_additions",
            index,
        ))

    for index, bullet in enumerate(result.bullet_improvements):
        original_source = _original_source_span(resume_text, bullet.original)
        candidates.append(_Candidate(
            QualitySuggestion(
                id=_suggestion_id("resume-bullet", index),
                category="resume_bullet",
                text=bullet.improved,
                reason=bullet.reason or "Make the existing experience easier to scan and verify.",
                evidence=[SuggestionEvidence(
                    source="resume",
                    locator="Original resume bullet",
                    excerpt=original_source[:500] if original_source else None,
                )],
                priority=_priority(index),
                confidence=0.8,
            ),
            "bullet_improvements",
            index,
            source_identity=bullet.original,
            grounded_source=original_source,
        ))

    for index, project in enumerate(result.missing_projects):
        project_skills = knowledge.extract_skills(project) & jd_skills
        evidence = [
            _evidence("job_description", "Job description", jd_text, sorted(project_skills)[0])
        ] if project_skills else [SuggestionEvidence(source="inference", locator="Target-role project idea")]
        candidates.append(_Candidate(
            QualitySuggestion(
                id=_suggestion_id("project", index),
                category="job_fit",
                text=project,
                reason="Build evidence for a requirement named in the target job before claiming it on a resume.",
                evidence=evidence,
                priority=_priority(index),
                confidence=0.7 if project_skills else 0.45,
            ),
            "missing_projects",
            index,
        ))

    for index, item in enumerate(result.roadmap):
        candidates.append(_Candidate(
            QualitySuggestion(
                id=_suggestion_id("roadmap", index),
                category="missing_skill",
                text=f"Learn and practise {item.skill} before presenting it as experience.",
                reason=f"{item.skill} appears in the target job and is not clearly evidenced in this resume.",
                evidence=[_evidence("job_description", "Job description", jd_text, item.skill)],
                priority=_priority(index),
                confidence=0.85 if item.skill in jd_skills else 0.45,
            ),
            "roadmap",
            index,
            source_identity=item.skill,
        ))

    if result.summary.strip():
        candidates.append(_Candidate(
            QualitySuggestion(
                id="job-fit-summary-1",
                category="job_fit",
                text=result.summary,
                reason="A directional summary of the resume-to-job comparison, not a hiring prediction.",
                evidence=[
                    _evidence("resume", "Resume", resume_text, sorted(resume_skills)[0] if resume_skills else "resume"),
                    _evidence("job_description", "Job description", jd_text, sorted(jd_skills)[0] if jd_skills else "job description"),
                ],
                priority="low",
                confidence=0.65,
            ),
        ))
    return candidates


def _deduplicate(candidates: Iterable[_Candidate]) -> tuple[list[_Candidate], set[tuple[str, int]]]:
    kept: list[_Candidate] = []
    dropped: set[tuple[str, int]] = set()
    for candidate in candidates:
        normalized = " ".join(sorted(_tokens(candidate.suggestion.text)))
        # Free-text advice without a source identity needs exact-text matching;
        # boilerplate similarity alone can erase different project requirements.
        identity = (candidate.source_identity or candidate.suggestion.text).casefold().split()
        duplicate = any(
            candidate.suggestion.category == existing.suggestion.category
            and identity == (existing.source_identity or existing.suggestion.text).casefold().split()
            and SequenceMatcher(None, normalized, " ".join(sorted(_tokens(existing.suggestion.text)))).ratio() >= 0.9
            for existing in kept
        )
        if duplicate:
            if candidate.source_group is not None and candidate.source_index is not None:
                dropped.add((candidate.source_group, candidate.source_index))
            continue
        kept.append(candidate)
    return kept, dropped


def _is_conditional(text: str) -> bool:
    text = text.lower()
    return any(phrase in text for phrase in _CONDITIONAL_PHRASES)


def _canonical_skill_key(skill: str) -> str:
    clean = re.sub(r"\s+", " ", (skill or "").strip()).lower()
    return _DIRECT_SKILL_SYNONYMS.get(clean, clean)


def _skill_directly_in_text(text: str, skill: str) -> bool:
    """Return True if ``skill`` or one of its tight synonyms appears literally in ``text``."""
    clean = (skill or "").strip()
    if not clean or not text:
        return False
    target_key = _canonical_skill_key(clean)
    variants = {clean.lower(), target_key}
    for alias, canon in _DIRECT_SKILL_SYNONYMS.items():
        if canon == target_key:
            variants.add(alias)
    for variant in variants:
        if not variant:
            continue
        if variant == "go":
            if "Go" in knowledge.extract_skills(text):
                return True
            continue
        if variant in {"rest", "react"}:
            extracted = knowledge.extract_skills(text)
            if (variant == "rest" and "REST APIs" in extracted) or (variant == "react" and "React" in extracted):
                return True
            continue
        if re.search(rf"(?<![A-Za-z0-9+#.]){re.escape(variant)}(?![A-Za-z0-9+#])", text, re.IGNORECASE):
            return True
    return False


def _has_placeholder(text: str) -> bool:
    return bool(_PLACEHOLDER_RE.search(text or ""))


def _normalize_line(text: str) -> str:
    cleaned = re.sub(r"\*{1,3}|`", "", text or "")
    cleaned = re.sub(r"\s+", " ", cleaned).strip().lower()
    return cleaned


def sanitize_analysis_lists(result: AnalysisResult, resume_text: str, jd_text: str) -> None:
    """Enforce zero duplicates, zero placeholders, and zero already-on-resume missing skills before verification."""
    del jd_text
    # 1. Deduplicate strengths by tight synonym key
    clean_strengths: list[str] = []
    seen_strength_keys: set[str] = set()
    for raw in result.strengths:
        item = (raw or "").strip()
        if not item:
            continue
        key = _canonical_skill_key(item)
        if key in seen_strength_keys:
            continue
        seen_strength_keys.add(key)
        clean_strengths.append(item)
    result.strengths = clean_strengths

    # 2. Deduplicate missing_skills and drop any skill already directly present in resume_text or strengths
    clean_missing: list[str] = []
    seen_missing_keys: set[str] = set()
    for raw in result.missing_skills:
        item = (raw or "").strip()
        if not item:
            continue
        key = _canonical_skill_key(item)
        if key in seen_missing_keys or key in seen_strength_keys:
            continue
        is_short_skill = len(item.split()) <= 5 and not any(ch in item for ch in ".;,")
        if is_short_skill and _skill_directly_in_text(resume_text, item):
            continue
        seen_missing_keys.add(key)
        clean_missing.append(item)
    result.missing_skills = clean_missing

    # 3. Deduplicate bullet_improvements: at most 1 per original bullet, no placeholders, no no-ops
    clean_bullets = []
    seen_orig: set[str] = set()
    for bullet in result.bullet_improvements:
        orig_norm = _normalize_line(bullet.original)
        imp_norm = _normalize_line(bullet.improved)
        if not orig_norm or not imp_norm or orig_norm in seen_orig:
            continue
        if _has_placeholder(bullet.improved):
            continue
        if orig_norm == imp_norm or SequenceMatcher(None, orig_norm, imp_norm).ratio() >= 0.97:
            continue
        seen_orig.add(orig_norm)
        clean_bullets.append(bullet)
    result.bullet_improvements = clean_bullets

    # 4. Deduplicate resume_additions & strip placeholders
    clean_additions = []
    seen_additions: list[str] = []
    for addition in result.resume_additions:
        add_norm = _normalize_line(addition.add)
        if not add_norm or _has_placeholder(addition.add):
            continue
        if any(SequenceMatcher(None, add_norm, prev).ratio() >= 0.85 for prev in seen_additions):
            continue
        seen_additions.append(add_norm)
        clean_additions.append(addition)
    result.resume_additions = clean_additions

    # 5. Deduplicate missing_projects
    clean_projects: list[str] = []
    seen_projects: list[str] = []
    for proj in result.missing_projects:
        p_norm = _normalize_line(proj)
        if not p_norm or _has_placeholder(proj):
            continue
        if any(SequenceMatcher(None, p_norm, prev).ratio() >= 0.85 for prev in seen_projects):
            continue
        seen_projects.append(p_norm)
        clean_projects.append(proj.strip())
    result.missing_projects = clean_projects

    # 6. Deduplicate roadmap items by canonical skill key
    clean_roadmap = []
    seen_roadmap_keys: set[str] = set()
    for item in result.roadmap:
        key = _canonical_skill_key(item.skill)
        if not key or key in seen_roadmap_keys:
            continue
        if key in seen_strength_keys:
            continue
        seen_roadmap_keys.add(key)
        clean_roadmap.append(item)
    result.roadmap = clean_roadmap


def sanitize_review_result(result: ResumeReview, resume_text: str) -> None:
    """Apply zero-placeholder, zero-duplicate, and source-grounding hygiene to job-agnostic ResumeReview."""
    clean_strengths: list[str] = []
    seen_strengths: list[str] = []
    for raw in result.strengths:
        item = (raw or "").strip()
        norm = _normalize_line(item)
        if not norm or any(SequenceMatcher(None, norm, prev).ratio() >= 0.85 for prev in seen_strengths):
            continue
        seen_strengths.append(norm)
        clean_strengths.append(item)
    result.strengths = clean_strengths

    clean_fixes = []
    seen_fixes: list[str] = []
    for fix in result.fixes:
        norm = _normalize_line(fix.add)
        if not norm or _has_placeholder(fix.add):
            continue
        if any(SequenceMatcher(None, norm, prev).ratio() >= 0.85 for prev in seen_fixes):
            continue
        seen_fixes.append(norm)
        clean_fixes.append(fix)
    result.fixes = clean_fixes

    clean_bullets = []
    seen_orig: set[str] = set()
    for bullet in result.bullet_improvements:
        orig_norm = _normalize_line(bullet.original)
        imp_norm = _normalize_line(bullet.improved)
        if not orig_norm or not imp_norm or orig_norm in seen_orig:
            continue
        if _has_placeholder(bullet.improved):
            continue
        if orig_norm == imp_norm or SequenceMatcher(None, orig_norm, imp_norm).ratio() >= 0.97:
            continue
        if _original_source_span(resume_text, bullet.original) is None:
            continue
        seen_orig.add(orig_norm)
        clean_bullets.append(bullet)
    result.bullet_improvements = clean_bullets


def _deterministic_evaluation(
    candidate: _Candidate,
    resume_text: str,
    jd_text: str,
    vault_text: str | None = None,
) -> SuggestionEvaluation:
    suggestion = candidate.suggestion
    flags: list[str] = list(candidate.evidence_flags)
    evidence_sources = {item.source for item in suggestion.evidence}
    vault_clean = (vault_text or "").strip()
    vault_metrics = (
        {"".join(match.group(0).lower().split()) for match in _METRIC_RE.finditer(vault_clean)}
        if vault_clean else set()
    )
    vault_skills = knowledge.extract_skills(vault_clean) if vault_clean else set()

    if not jd_text.strip():
        flags.append("missing_job_description")
    if not suggestion.evidence or evidence_sources == {"inference"}:
        flags.append("unsupported_claim")
    if suggestion.category in {"resume_bullet", "keyword", "summary"} and _has_placeholder(suggestion.text):
        flags.append("contains_placeholder")

    if suggestion.category == "resume_bullet":
        original = candidate.grounded_source
        if not original or original not in resume_text:
            flags.append("rewritten_bullet_not_in_resume")
        else:
            original_metrics = {"".join(match.group(0).lower().split()) for match in _METRIC_RE.finditer(original)}
            allowed_metrics = original_metrics | vault_metrics
            rewritten_metrics = {"".join(match.group(0).lower().split()) for match in _METRIC_RE.finditer(suggestion.text)}
            if not rewritten_metrics.issubset(allowed_metrics):
                flags.append("invented_metric")
            if len(_tokens(suggestion.text) & _tokens(original)) < 2:
                flags.append("rewritten_bullet_changes_facts")
            if suggestion.citation_status is not None:
                if knowledge.extract_skills(suggestion.text) - (knowledge.extract_skills(original) | vault_skills):
                    flags.append("rewritten_bullet_changes_facts")
                allowed_years = set(re.findall(r"\b(?:19|20)\d{2}\b", original)) | (
                    set(re.findall(r"\b(?:19|20)\d{2}\b", vault_clean)) if vault_clean else set()
                )
                if set(re.findall(r"\b(?:19|20)\d{2}\b", suggestion.text)) - allowed_years:
                    flags.append("rewritten_bullet_changes_facts")
                if re.search(r"\b(?:led|owned|managed|architected)\b", suggestion.text, re.I) and not re.search(r"\b(?:led|owned|managed|architected)\b", original, re.I):
                    flags.append("responsibility_change_needs_review")

    resume_skills = knowledge.extract_skills(resume_text)
    jd_only_skills = knowledge.extract_skills(jd_text) - (resume_skills | vault_skills)
    suggested_skills = knowledge.extract_skills(f"{suggestion.text} {suggestion.reason}")
    directs_resume_change = suggestion.category in {"keyword", "resume_bullet", "summary"}
    if directs_resume_change and suggested_skills & jd_only_skills and not _is_conditional(suggestion.text):
        flags.append("unsupported_skill_claim")

    jd_overlap = _tokens(f"{suggestion.text} {suggestion.reason}") & _tokens(jd_text)
    if suggestion.category != "resume_bullet" and not jd_overlap and "job_description" not in evidence_sources:
        flags.append("unrelated_to_target_job")

    hard_failure = any(flag in _HARD_FAILURE_FLAGS for flag in flags)
    groundedness = 95 if "resume" in evidence_sources or "job_description" in evidence_sources else 25
    relevance = 90 if "job_description" in evidence_sources or jd_overlap else 20
    actionability = 88 if any(word in suggestion.text.lower() for word in ("add", "learn", "build", "rewrite", "practise", "practice")) else 65
    clarity = 85 if len(suggestion.text.split()) <= 65 else 60
    risk = 90 if hard_failure else 15 if suggestion.confidence >= 0.7 else 45
    if hard_failure:
        groundedness = min(groundedness, 35)
        relevance = min(relevance, 35)
    elif candidate.evidence_flags or "responsibility_change_needs_review" in flags:
        groundedness = min(groundedness, 60)
        risk = max(risk, 45)
    explanation = (
        "Blocked because " + ", ".join(flag.replace("_", " ") for flag in flags) + "."
        if hard_failure
        else "Review the cited source passages and unresolved evidence limitations before using this recommendation."
        if candidate.evidence_flags or "responsibility_change_needs_review" in flags
        else "Supported by the supplied resume or job description and phrased as an actionable next step."
    )
    return SuggestionEvaluation(
        groundedness=groundedness,
        role_relevance=relevance,
        actionability=actionability,
        clarity=clarity,
        hallucination_risk=risk,
        passed=not hard_failure,
        flags=flags,
        explanation=explanation,
    )


def _replace_with_provider_scores(
    evaluation: SuggestionEvaluation,
    raw: object,
) -> SuggestionEvaluation:
    """Provider values may lower confidence but cannot override a hard safety failure."""
    parsed = SuggestionEvaluationBatch.model_validate({"evaluations": [raw]}).evaluations[0]
    combined_flags = list(dict.fromkeys([*evaluation.flags, *parsed.flags]))
    hard_failure = any(flag in _HARD_FAILURE_FLAGS for flag in combined_flags)
    return SuggestionEvaluation(
        groundedness=min(evaluation.groundedness, parsed.groundedness),
        role_relevance=min(evaluation.role_relevance, parsed.role_relevance),
        actionability=parsed.actionability,
        clarity=parsed.clarity,
        hallucination_risk=max(evaluation.hallucination_risk, parsed.hallucination_risk),
        passed=evaluation.passed and parsed.passed and not hard_failure,
        flags=combined_flags,
        explanation=evaluation.explanation if evaluation.flags else parsed.explanation,
    )


def _apply_rejections(result: AnalysisResult, rejected: set[tuple[str, int]]) -> None:
    """Do not leave hard-failed or duplicate recommendations in legacy UI lists."""
    for group in ("missing_skills", "resume_additions", "bullet_improvements", "missing_projects", "roadmap"):
        values = getattr(result, group)
        setattr(result, group, [value for index, value in enumerate(values) if (group, index) not in rejected])


async def evaluate_analysis_suggestions(
    *,
    result: AnalysisResult,
    resume_text: str,
    jd_text: str,
    provider: LLMProvider,
    analysis_input: AnalysisInput,
    provider_citations: object = None,
) -> QualityRun:
    """Populate result quality fields and return a privacy-safe evaluation summary."""
    candidates = _collect_candidates(result, resume_text, jd_text)
    if analysis_input.evidence_context is not None:
        context = analysis_input.evidence_context
        selection = read_citation_selection(
            provider_citations, {item.suggestion.id for item in candidates}, required=provider.name != "mock",
        )
        grounded = []
        for item in candidates:
            suggestion, flags = ground_suggestion(
                item.suggestion, context, selection,
                original=item.source_identity if item.source_group == "bullet_improvements" else None,
                identity=item.source_identity if item.suggestion.category == "missing_skill" else None,
            )
            grounded.append(replace(item, suggestion=suggestion, evidence_flags=flags))
        candidates = grounded
    candidates, duplicate_refs = _deduplicate(candidates)
    deterministic = {
        item.suggestion.id: _deterministic_evaluation(item, resume_text, jd_text, analysis_input.vault_text)
        for item in candidates
    }
    eligible = [item for item in candidates if deterministic[item.suggestion.id].passed]
    provider_scores: dict[str, object] = {}
    evaluator = "deterministic"
    latency_ms: int | None = 0
    evaluator_failed = False

    if eligible:
        started = time.perf_counter()
        try:
            raw = await asyncio.wait_for(
                provider.evaluate_suggestions(
                    analysis_input,
                    [item.suggestion.model_dump(mode="json") for item in eligible],
                ),
                timeout=settings.suggestion_evaluation_timeout_seconds,
            )
            latency_ms = int((time.perf_counter() - started) * 1000)
            if raw is not None:
                batch = SuggestionEvaluationBatch.model_validate(raw)
                expected_ids = {item.suggestion.id for item in eligible}
                received_ids = {item.id for item in batch.evaluations}
                # Discard malformed batches before any scores can affect a result.
                if (
                    len(batch.evaluations) != len(eligible)
                    or len(received_ids) != len(batch.evaluations)
                    or received_ids != expected_ids
                ):
                    raise ValueError("Evaluator response must contain each requested suggestion exactly once.")
                provider_scores = {item.id: item.model_dump() for item in batch.evaluations}
                evaluator = provider.name if provider.name == "azure_openai" else "deterministic"
            elif provider.name != "mock":
                evaluator = "unavailable"
                evaluator_failed = True
        except (TimeoutError, asyncio.TimeoutError, ValueError, TypeError):
            latency_ms = int((time.perf_counter() - started) * 1000)
            evaluator = "unavailable"
            evaluator_failed = True
        except Exception:
            # The report remains available, but its model-evaluated confidence is
            # deliberately not silently promoted. Do not log source content here.
            latency_ms = int((time.perf_counter() - started) * 1000)
            evaluator = "unavailable"
            evaluator_failed = True

    evaluated: list[EvaluatedSuggestion] = []
    rejected = set(duplicate_refs)
    for candidate in candidates:
        evaluation = deterministic[candidate.suggestion.id]
        if evaluation.passed and candidate.suggestion.id in provider_scores:
            try:
                evaluation = _replace_with_provider_scores(evaluation, provider_scores[candidate.suggestion.id])
            except (ValueError, TypeError):
                evaluator = "unavailable"
                evaluator_failed = True
        if not evaluation.passed:
            status = "rejected"
            if candidate.source_group is not None and candidate.source_index is not None:
                rejected.add((candidate.source_group, candidate.source_index))
        elif evaluator_failed:
            status = "unverified"
        elif (
            evaluator != "azure_openai"
            or candidate.suggestion.confidence < 0.65
            or evaluation.groundedness < _MIN_VERIFICATION_SCORE
            or evaluation.role_relevance < _MIN_VERIFICATION_SCORE
            or evaluation.hallucination_risk >= 45
            or evaluation.flags
        ):
            status = "needs_review"
        else:
            status = "verified"
        evaluated.append(EvaluatedSuggestion(
            suggestion=candidate.suggestion,
            evaluation=evaluation,
            verification_status=status,
        ))

    _apply_rejections(result, rejected)
    counts = {
        "verified": sum(item.verification_status == "verified" for item in evaluated),
        "needs_review": sum(item.verification_status == "needs_review" for item in evaluated),
        "rejected": sum(item.verification_status == "rejected" for item in evaluated),
        "unverified": sum(item.verification_status == "unverified" for item in evaluated),
    }
    status = (
        "unverified"
        if evaluator_failed
        else "verified"
        if evaluator == "azure_openai" and not counts["needs_review"] and not counts["rejected"]
        else "partially_verified"
    )
    summary = SuggestionQualitySummary(
        status=status,
        evaluator=evaluator,
        evaluation_latency_ms=latency_ms,
        evaluated_count=len(evaluated),
        verified_count=counts["verified"],
        needs_review_count=counts["needs_review"],
        rejected_count=counts["rejected"],
        unverified_count=counts["unverified"],
    )
    result.evaluated_suggestions = evaluated
    result.suggestion_quality = summary
    return QualityRun(summary=summary, suggestions=evaluated)
