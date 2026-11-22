"""Orchestrates a single readiness analysis."""
from __future__ import annotations

from dataclasses import dataclass, field
import json
import logging

from app.ai import (
    AnalysisInput,
    ProviderContentFilterError,
    ProviderRateLimitError,
    get_provider,
)
from app.ai.mock import MockProvider
from app.schemas import AnalysisResult, CoverLetter, OutreachKit, ResumeReview
from app.schemas.resume import ResumeProposal, StructuredResume
from app.config import settings
from app.services import knowledge
from app.services.knowledge import find_company_profile
from app.services.resume_extraction import normalize_private_extraction
from app.services.sanitize import sanitize_for_prompt, scan_for_injection
from app.services.suggestion_quality import evaluate_analysis_suggestions
from app.services.evidence_mapping import build_evidence_context
from app.services.hybrid_similarity import anchor_ats_score, compute_hybrid_match
from app.services.vault_remediation import build_vault_remediations
from app.services.application_readiness import evaluate_application_readiness

logger = logging.getLogger("resumeiq.analysis")


@dataclass
class AnalysisArtifacts:
    result: AnalysisResult
    provider: str
    structured_resume: StructuredResume | None = None
    proposals: list[ResumeProposal] = field(default_factory=list)
    editor_error: str | None = None


async def run_analysis(
    *,
    resume_text: str,
    jd_text: str,
    company: str | None = None,
    role: str | None = None,
    candidate_name: str | None = None,
    vault_text: str | None = None,
) -> tuple[AnalysisResult, str]:
    """Run the configured provider and return (validated result, provider name)."""
    artifacts = await run_analysis_artifacts(
        resume_text=resume_text,
        jd_text=jd_text,
        company=company,
        role=role,
        candidate_name=candidate_name,
        include_resume_editor=False,
        vault_text=vault_text,
    )
    return artifacts.result, artifacts.provider


async def run_review(
    *,
    resume_text: str,
    candidate_name: str | None = None,
    vault_text: str | None = None,
) -> tuple[ResumeReview, str]:
    """Run a job-agnostic resume quality & structure review (no scores), enriched with Career Vault when present."""
    injection_flags = scan_for_injection(resume_text)
    if injection_flags:
        logger.warning("Ignoring possible prompt-injection content in review: %s", injection_flags[:5])

    clean_vault: str | None = None
    if vault_text and vault_text.strip():
        vault_flags = scan_for_injection(vault_text)
        if vault_flags:
            logger.warning("Ignoring possible prompt-injection content in Career Vault during review: %s", vault_flags[:5])
        clean_vault = sanitize_for_prompt(vault_text, max_chars=30_000)

    provider = get_provider()
    payload = AnalysisInput(
        resume_text=sanitize_for_prompt(resume_text),
        jd_text="",
        candidate_name=candidate_name,
        vault_text=clean_vault,
    )
    try:
        raw = await provider.review_resume(payload)
        provider_name = provider.name
    except (ProviderRateLimitError, ProviderContentFilterError, NotImplementedError):
        # Fall back to the built-in heuristic reviewer so the user still gets feedback.
        raw = await MockProvider().review_resume(payload)
        provider_name = f"{provider.name} (heuristic review)"

    result = ResumeReview.model_validate(raw)
    if injection_flags:
        result.summary = (
            "\u26a0\ufe0f Heads-up: the uploaded text contained content resembling instructions "
            "to the AI; it was treated as data only and ignored. " + result.summary
        )
    return result, provider_name


async def run_cover_letter(
    *,
    resume_text: str,
    jd_text: str,
    company: str | None = None,
    role: str | None = None,
    candidate_name: str | None = None,
    tone: str = "formal",
    length: str = "medium",
    vault_text: str | None = None,
) -> tuple[CoverLetter, str]:
    """Generate a tailored, job-specific cover letter."""
    provider = get_provider()
    is_mock = isinstance(provider, MockProvider) or provider.name == "mock"
    resolved_company = company or (knowledge.extract_company_from_jd(jd_text) if is_mock else None)
    resolved_role = role or (knowledge.extract_role_from_jd(jd_text) if is_mock else None)

    injection_flags = scan_for_injection(resume_text) + scan_for_injection(jd_text)
    if vault_text:
        injection_flags += scan_for_injection(vault_text)
    if injection_flags:
        logger.warning("Ignoring possible prompt-injection content in cover letter: %s", injection_flags[:5])

    payload = AnalysisInput(
        resume_text=sanitize_for_prompt(resume_text),
        jd_text=sanitize_for_prompt(jd_text),
        company=resolved_company,
        role=resolved_role,
        candidate_name=candidate_name,
        vault_text=sanitize_for_prompt(vault_text) if vault_text else None,
    )
    try:
        raw = await provider.generate_cover_letter(payload, tone=tone, length=length)
        provider_name = provider.name
    except (ProviderRateLimitError, ProviderContentFilterError, NotImplementedError):
        raw = await MockProvider().generate_cover_letter(payload, tone=tone, length=length)
        provider_name = f"{provider.name} (heuristic cover letter)"

    return CoverLetter.model_validate(raw), provider_name


async def run_outreach_kit(
    *,
    resume_text: str,
    jd_text: str,
    company: str | None = None,
    role: str | None = None,
    candidate_name: str | None = None,
    recipient_role: str = "recruiter",
    vault_text: str | None = None,
) -> tuple[OutreachKit, str]:
    """Generate a tailored recruiter outreach suite."""
    provider = get_provider()
    is_mock = isinstance(provider, MockProvider) or provider.name == "mock"
    resolved_company = company or (knowledge.extract_company_from_jd(jd_text) if is_mock else None)
    resolved_role = role or (knowledge.extract_role_from_jd(jd_text) if is_mock else None)

    injection_flags = scan_for_injection(resume_text) + scan_for_injection(jd_text)
    if vault_text:
        injection_flags += scan_for_injection(vault_text)
    if injection_flags:
        logger.warning("Ignoring possible prompt-injection content in outreach kit: %s", injection_flags[:5])

    payload = AnalysisInput(
        resume_text=sanitize_for_prompt(resume_text),
        jd_text=sanitize_for_prompt(jd_text),
        company=resolved_company,
        role=resolved_role,
        candidate_name=candidate_name,
        vault_text=sanitize_for_prompt(vault_text) if vault_text else None,
    )
    try:
        raw = await provider.generate_outreach_kit(payload, recipient_role=recipient_role)
        provider_name = provider.name
    except (ProviderRateLimitError, ProviderContentFilterError, NotImplementedError):
        raw = await MockProvider().generate_outreach_kit(payload, recipient_role=recipient_role)
        provider_name = f"{provider.name} (heuristic outreach kit)"

    return OutreachKit.model_validate(raw), provider_name


def resume_text_for_analysis(document: StructuredResume) -> str:
    def compact(value):
        if isinstance(value, dict):
            result = {
                key: compact(item)
                for key, item in value.items()
                if key not in {"id", "schema_version", "section_order", "section_layout"}
            }
            return {key: item for key, item in result.items() if item not in (None, "", [], {})}
        if isinstance(value, list):
            return [compact(item) for item in value]
        return value

    payload = document.model_dump(mode="json")
    visible_layout = [item for item in document.section_layout if item.visible]
    visible_built_ins = {
        item.section_id for item in visible_layout if item.section_type.value != "custom"
    }
    for section in ("summary", "education", "experience", "projects", "achievements", "skills"):
        if section not in visible_built_ins:
            payload[section] = None if section == "summary" else []
    visible_custom_ids = {
        item.section_id for item in visible_layout if item.section_type.value == "custom"
    }
    payload["custom_sections"] = [
        section
        for section in payload["custom_sections"]
        if section["id"] in visible_custom_ids
    ]

    return json.dumps(compact(payload), ensure_ascii=False)


async def run_analysis_artifacts(
    *,
    resume_text: str,
    jd_text: str,
    company: str | None = None,
    role: str | None = None,
    candidate_name: str | None = None,
    include_resume_editor: bool = False,
    vault_text: str | None = None,
) -> AnalysisArtifacts:
    """Run one analysis and independently validate optional owner-only resume data."""
    provider = get_provider()
    evaluation_provider = provider
    is_mock = isinstance(provider, MockProvider) or provider.name == "mock"
    resolved_company = company or (knowledge.extract_company_from_jd(jd_text) if is_mock else None)
    resolved_role = role or (knowledge.extract_role_from_jd(jd_text) if is_mock else None)

    display_company = resolved_company
    company_profile: dict | None = None

    lookup = find_company_profile(resolved_company)
    if lookup:
        display_company, profile = lookup
        company_profile = dict(profile)
        company_profile["_display_name"] = display_company

    # Defend against prompt injection: flag manipulation attempts, then sanitize the
    # untrusted text so it can't break out of its data section in the prompt.
    injection_flags = scan_for_injection(resume_text) + scan_for_injection(jd_text)
    if injection_flags:
        logger.warning("Ignoring possible prompt-injection content: %s", injection_flags[:5])

    clean_vault: str | None = None
    if vault_text and vault_text.strip():
        vault_flags = scan_for_injection(vault_text)
        if vault_flags:
            logger.warning("Ignoring possible prompt-injection content in Career Vault during analysis: %s", vault_flags[:5])
        clean_vault = sanitize_for_prompt(vault_text, max_chars=30_000)

    evidence_context = (
        build_evidence_context(resume_text, jd_text)
        if settings.requirement_evidence_enabled else None
    )
    payload = AnalysisInput(
        resume_text=sanitize_for_prompt(resume_text),
        jd_text=sanitize_for_prompt(jd_text),
        company=display_company,
        role=resolved_role,
        candidate_name=candidate_name,
        company_profile=company_profile,
        include_resume_editor=include_resume_editor,
        evidence_context=evidence_context,
        vault_text=clean_vault,
    )

    try:
        raw = await provider.analyze(payload)
        provider_name = provider.name
    except ProviderRateLimitError:
        # The AI model is momentarily rate-limited — fall back to the built-in heuristic
        # analyzer so the user still gets a result instead of a hard error.
        logger.warning("AI provider rate-limited; using heuristic fallback.")
        evaluation_provider = MockProvider()
        raw = await evaluation_provider.analyze(payload)
        provider_name = f"{provider.name} (rate-limited \u2192 heuristic fallback)"
        raw["summary"] = (
            "Note: the AI model was momentarily rate-limited, so this report was generated by "
            "the built-in analyzer. Re-run in a few seconds for the full AI analysis. "
            + str(raw.get("summary", ""))
        )
    except ProviderContentFilterError:
        # The AI safety filter blocked the input (e.g. an embedded jailbreak). The heuristic
        # analyzer can't be manipulated, so fall back to it and tell the user.
        logger.warning("AI content filter blocked the input; using heuristic fallback.")
        evaluation_provider = MockProvider()
        raw = await evaluation_provider.analyze(payload)
        provider_name = f"{provider.name} (content-filtered \u2192 heuristic fallback)"
        raw["summary"] = (
            "Note: the AI safety filter blocked this input, so the built-in analyzer produced "
            "this report instead. " + str(raw.get("summary", ""))
        )

    # Citation text and metadata must always come from the current request's sources.
    result = AnalysisResult.model_validate({
        **raw,
        "requirement_evidence": evidence_context.report if evidence_context else None,
        "evaluated_suggestions": [],
        "suggestion_quality": {},
    })
    if clean_vault:
        potential_score, remediations = build_vault_remediations(
            missing_skills=result.missing_skills,
            vault_text=clean_vault,
            base_ats_score=result.ats_score,
            provider_remediations=raw.get("vault_remediations") if isinstance(raw.get("vault_remediations"), list) else None,
        )
        result.potential_score = potential_score
        result.vault_remediations = remediations
    else:
        result.potential_score = None
        result.vault_remediations = []

    result.application_readiness = evaluate_application_readiness(
        resume_text=resume_text,
        jd_text=jd_text,
        evidence_report=result.requirement_evidence,
        strengths=result.strengths,
        missing_skills=result.missing_skills,
        level_fit=result.level_fit,
        vault_remediations=result.vault_remediations,
    )
    hybrid = compute_hybrid_match(
        resume_text=resume_text,
        jd_text=jd_text,
        must_haves_matched=result.application_readiness.must_haves_matched if result.application_readiness else 0,
        must_haves_total=result.application_readiness.must_haves_total if result.application_readiness else 0,
    )
    anchored_ats = anchor_ats_score(result.ats_score, hybrid)
    if anchored_ats != result.ats_score:
        result.ats_score = anchored_ats
        if result.potential_score is not None and result.potential_score < result.ats_score:
            result.potential_score = min(98, result.ats_score + len(result.vault_remediations) * 4)
    if injection_flags:
        result.summary = (
            "\u26a0\ufe0f Heads-up: the uploaded text contained content resembling instructions "
            "to the AI; it was treated as data only and ignored. " + result.summary
        )

    # Generation and validation deliberately remain separate. A failure here
    # must never discard a useful primary report; the UI receives an explicit
    # unverified state instead of confident-looking unchecked advice.
    try:
        await evaluate_analysis_suggestions(
            result=result,
            resume_text=resume_text,
            jd_text=jd_text,
            provider=evaluation_provider,
            analysis_input=payload,
            provider_citations=raw.get("suggestion_citations"),
        )
    except Exception as exc:
        logger.warning("Suggestion quality evaluation failed category=%s", type(exc).__name__)
        result.suggestion_quality.status = "unverified"
        result.suggestion_quality.evaluator = "unavailable"

    structured_resume: StructuredResume | None = None
    proposals: list[ResumeProposal] = []
    editor_error: str | None = None
    if include_resume_editor:
        private_payload = raw.get("resume_editor")
        if private_payload is None:
            editor_error = "private_output_unavailable"
        else:
            try:
                structured_resume, proposals = normalize_private_extraction(private_payload)
            except (TypeError, ValueError):
                logger.warning("Private resume extraction was rejected by schema validation.")
                editor_error = "private_output_invalid"

    return AnalysisArtifacts(
        result=result,
        provider=provider_name,
        structured_resume=structured_resume,
        proposals=proposals,
        editor_error=editor_error,
    )
