"""Controlled vectors test retrieval mechanics, not real embedding model quality."""
from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi import UploadFile
from pydantic import ValidationError
from starlette.requests import Request

from app.api import routes_analysis
from app.ai.azure_openai import AzureOpenAIProvider
from app.ai.mock import MockProvider
from app.ai.provider import AnalysisInput, EmbeddingBatch, EmbeddingProviderError, LLMProvider
from app.config import Settings, settings
from app.schemas import AnalysisResult
from app.services import analysis_service
from app.services.evidence_mapping import EvidenceContext, build_evidence_context
from app.services.hybrid_evidence import Mode, apply_hybrid_evidence, normalized_vectors
from app.services.suggestion_quality import evaluate_analysis_suggestions


RESUME = "Experience\n- Implemented heartbeat probes and automatic failover.\n- Organized a customer workshop."
JD = "Responsibilities\nImprove service reliability."


class ControlledEmbeddings(MockProvider):
    def __init__(self):
        self.inputs: list[list[str]] = []

    async def embed_texts(self, texts):
        self.inputs.append(list(texts))
        return EmbeddingBatch([
            [1.0, 0.0] if text.startswith("Topic:") or "automatic failover" in text else [0.0, 1.0]
            for text in texts
        ], input_tokens=42)


def run(context: EvidenceContext | None = None, provider: LLMProvider | None = None, mode: Mode = "active", timeout: float = 1, threshold: float = 0.65):
    return asyncio.run(apply_hybrid_evidence(
        context or build_evidence_context(RESUME, JD),
        provider or ControlledEmbeddings(),
        mode=mode, timeout_seconds=timeout, min_similarity=threshold,
    ))


def payload(**overrides):
    return {
        "resume_score": 70, "ats_score": 70, "experience_match": 65, "overall_match": 65,
        "interview_probability": 60, "interview_risk": "Medium", "referral_ready": False,
        "referral_recommendation": "Review", "referral_reason": "Review source evidence.",
        "strengths": [], "missing_skills": [], "missing_projects": [], "resume_additions": [],
        "bullet_improvements": [], "roadmap": [], "interview_questions": [],
        "summary": "", **overrides,
    }


def test_off_is_exactly_the_lexical_path_and_makes_no_embedding_call():
    provider = ControlledEmbeddings()
    context = build_evidence_context(RESUME, JD)
    result = run(context, provider, mode="off")
    assert result.context is context
    assert result.diagnostics is None
    assert provider.inputs == []


def test_shadow_compares_without_changing_prompt_candidates_or_source_references():
    context = build_evidence_context(RESUME, JD)
    prompt_before = context.prompt_data()
    requirements_before = context.report.requirements
    result = run(context, mode="shadow")
    assert result.context.prompt_data() == prompt_before
    assert result.context.report.requirements == requirements_before
    assert result.context.report.method == "lexical_alias_v1"
    assert context.report.hybrid_retrieval is None
    assert result.diagnostics is not None
    assert result.diagnostics.status == "compared"
    assert result.diagnostics.changed_requirements == 1
    assert result.diagnostics.semantic_candidates == 1


def test_active_finds_paraphrased_evidence_but_marks_it_for_review():
    provider = ControlledEmbeddings()
    context = build_evidence_context(RESUME, JD)
    assert context.report.requirements[0].resume_evidence == []
    result = run(context, provider)
    item = result.context.report.requirements[0]
    assert result.context.report.method == "hybrid_rrf_v1"
    assert item.resume_evidence[0].text == "Implemented heartbeat probes and automatic failover."
    assert item.semantic_source_ids == [item.resume_evidence[0].passage_id]
    assert item.match_status == "needs_clarification"
    assert item.resume_evidence[0] in context.passages
    assert len(provider.inputs) == 1
    assert len(provider.inputs[0]) == len(set(provider.inputs[0]))
    assert result.diagnostics is not None
    assert result.diagnostics.input_tokens == 42
    assert "vectors" not in result.context.report.model_dump_json()


@pytest.mark.parametrize("job,resume", [
    ("Kubernetes experience required.", "Used Docker to package applications."),
    ("Java experience required.", "Built JavaScript applications."),
    ("C# required.", "Developed C++ programs."),
    ("PMP certification required.", "Managed project deadlines and schedules."),
    ("CKA certification required.", "Holds PMP certification."),
])
def test_high_similarity_cannot_substitute_a_different_technical_term_or_credential(job, resume):
    provider = ControlledEmbeddings()
    provider.embed_texts = AsyncMock(side_effect=lambda texts: EmbeddingBatch([[1.0, 0.0] for _ in texts]))
    result = run(build_evidence_context(f"Experience\n- {resume}", job), provider)
    assert all(not item.resume_evidence for item in result.context.report.requirements)


def test_exact_skill_aliases_still_work_in_hybrid_mode():
    result = run(build_evidence_context("Experience\n- Operated AKS clusters.", "Kubernetes required."))
    assert result.context.report.requirements[0].resume_evidence[0].text == "Operated AKS clusters."


def test_hybrid_keeps_exact_evidence_alongside_semantic_candidates():
    context = build_evidence_context(
        RESUME + "\n- Improved service reliability checks.",
        JD,
    )
    result = run(context)
    texts = [passage.text for passage in result.context.report.requirements[0].resume_evidence]
    assert texts == ["Improved service reliability checks.", "Implemented heartbeat probes and automatic failover."]


def test_similarity_is_not_an_experience_duration_calculation():
    context = build_evidence_context("Experience\n- Software development for 2 years.", "Five years preferred.\n5 years of software development required.")
    result = run(context)
    assert all(item.match_status != "potential_support" for item in result.context.report.requirements if "5 years" in item.topic)


@pytest.mark.parametrize("vectors", [
    [], [[0.0, 0.0]], [[1.0, float("nan")]], [[float("inf"), 1.0]],
    [[True, 1.0]], [[1.0], [1.0, 0.0]], [[1.0] * 8193],
])
def test_invalid_vectors_fall_back_explicitly_to_lexical_evidence(vectors):
    provider = ControlledEmbeddings()
    provider.embed_texts = AsyncMock(return_value=EmbeddingBatch(vectors))
    context = build_evidence_context(RESUME, JD)
    result = run(context, provider)
    assert result.context.prompt_data() == context.prompt_data()
    assert result.context.report.method == "lexical_alias_v1"
    assert result.diagnostics is not None
    assert result.diagnostics.status == "unavailable"
    assert result.diagnostics.reason == "invalid_response"


def test_vectors_are_normalized_and_input_usage_is_validated():
    assert normalized_vectors(EmbeddingBatch([[3, 4]]), 1) == [(0.6, 0.8)]
    with pytest.raises(ValueError, match="usage"):
        normalized_vectors(EmbeddingBatch([[1.0, 0.0]], input_tokens=-1), 1)


def test_missing_embedding_deployment_is_an_explicit_lexical_fallback():
    context = build_evidence_context(RESUME, JD)
    result = run(context, MockProvider())
    assert result.diagnostics is not None
    assert result.diagnostics.reason == "not_configured"
    assert result.context.report.requirements == context.report.requirements


def test_embedding_failure_or_timeout_does_not_destroy_the_report(caplog):
    provider = ControlledEmbeddings()
    provider.embed_texts = AsyncMock(side_effect=EmbeddingProviderError("provider_unavailable"))
    result = run(provider=provider)
    assert result.diagnostics is not None
    assert result.diagnostics.reason == "provider_unavailable"
    assert "automatic failover" not in caplog.text

    async def slow(texts):
        await asyncio.sleep(1)
        return EmbeddingBatch([[1.0, 0.0] for _ in texts])

    provider.embed_texts = slow
    timed_out = run(provider=provider, timeout=0.001)
    assert timed_out.diagnostics is not None
    assert timed_out.diagnostics.reason == "timeout"


def test_caller_cancellation_is_not_swallowed_as_a_successful_fallback():
    provider = ControlledEmbeddings()
    provider.embed_texts = AsyncMock(side_effect=asyncio.CancelledError)
    with pytest.raises(asyncio.CancelledError):
        run(provider=provider)


def test_similarity_floor_can_abstain_instead_of_returning_the_nearest_unrelated_passage():
    provider = ControlledEmbeddings()

    async def embed(texts):
        return EmbeddingBatch([[1.0, 0.0] if text.startswith("Topic:") else [0.6, 0.8] for text in texts])

    provider.embed_texts = embed
    result = run(provider=provider, threshold=0.8)
    assert result.context.report.requirements[0].resume_evidence == []


def test_empty_context_skips_embeddings():
    provider = ControlledEmbeddings()
    result = run(build_evidence_context("", JD), provider)
    assert result.diagnostics is not None
    assert result.diagnostics.status == "skipped"
    assert result.diagnostics.reason == "no_candidates"
    assert provider.inputs == []


def test_request_vectors_are_never_reused_across_candidates_or_versions():
    provider = ControlledEmbeddings()
    first = run(build_evidence_context(RESUME, JD), provider)
    second = run(build_evidence_context("Experience\n- Organized a customer workshop.", JD), provider)
    assert len(provider.inputs) == 2
    assert first.context.report.resume_version != second.context.report.resume_version
    assert second.context.report.requirements[0].resume_evidence == []
    assert all("automatic failover" not in text for text in provider.inputs[1])


def test_semantic_candidates_can_be_cited_but_not_promoted_to_verified_claims():
    context = run().context
    requirement = context.report.requirements[0]
    source = requirement.resume_evidence[0]
    result = AnalysisResult.model_validate(payload(resume_additions=[{
        "section": "Experience", "add": "Clarify how your failover work improves service reliability.",
        "reason": "The role asks you to improve service reliability.",
    }]))
    quality = asyncio.run(evaluate_analysis_suggestions(
        result=result, resume_text=RESUME, jd_text=JD, provider=MockProvider(),
        analysis_input=AnalysisInput(resume_text=RESUME, jd_text=JD, evidence_context=context),
        provider_citations=[{"suggestion_id": "resume-addition-1", "source_ids": [source.passage_id, requirement.requirement.passage_id]}],
    ))
    item = quality.suggestions[0]
    assert item.verification_status == "needs_review", item.evaluation.flags
    assert "semantic_evidence_requires_review" in item.evaluation.flags
    assert "unrelated_source_reference" not in item.evaluation.flags
    assert item.evaluation.groundedness <= 60
    assert source.text in [evidence.excerpt for evidence in item.suggestion.evidence]


def test_semantic_matches_cannot_replace_an_original_bullet_or_authorize_an_invented_metric():
    context = run().context
    result = AnalysisResult.model_validate(payload(bullet_improvements=[{
        "original": "Implemented heartbeat probes and automatic failover.",
        "improved": "Implemented heartbeat probes and automatic failover, improving reliability by 40%.",
    }]))
    quality = asyncio.run(evaluate_analysis_suggestions(
        result=result, resume_text=RESUME, jd_text=JD, provider=MockProvider(),
        analysis_input=AnalysisInput(resume_text=RESUME, jd_text=JD, evidence_context=context),
    ))
    assert quality.suggestions[0].verification_status == "rejected"
    assert "invented_metric" in quality.suggestions[0].evaluation.flags
    assert result.bullet_improvements == []


@pytest.mark.parametrize("mode,method", [("off", "lexical_alias_v1"), ("shadow", "lexical_alias_v1"), ("active", "hybrid_rrf_v1")])
def test_pipeline_uses_the_selected_mode_before_generation(monkeypatch, mode, method):
    monkeypatch.setattr(settings, "requirement_evidence_enabled", True)
    monkeypatch.setattr(settings, "hybrid_evidence_mode", mode)
    provider = ControlledEmbeddings()
    seen = []

    async def analyze(data):
        seen.append(data.evidence_context.prompt_data())
        return payload(requirement_evidence={"fake": True})

    provider.analyze = analyze
    monkeypatch.setattr(analysis_service, "get_provider", lambda: provider)
    report = asyncio.run(analysis_service.run_analysis_artifacts(resume_text=RESUME, jd_text=JD)).result
    assert report.requirement_evidence is not None
    assert report.requirement_evidence.method == method
    baseline = build_evidence_context(RESUME, JD).prompt_data()
    assert (seen[0] == baseline) is (mode != "active")
    assert len(provider.inputs) == (0 if mode == "off" else 1)


def test_disabling_source_mapping_also_disables_embeddings(monkeypatch):
    monkeypatch.setattr(settings, "requirement_evidence_enabled", False)
    monkeypatch.setattr(settings, "hybrid_evidence_mode", "active")
    provider = ControlledEmbeddings()
    provider.analyze = AsyncMock(return_value=payload())
    monkeypatch.setattr(analysis_service, "get_provider", lambda: provider)
    report = asyncio.run(analysis_service.run_analysis_artifacts(resume_text=RESUME, jd_text=JD)).result
    assert report.requirement_evidence is None
    assert provider.inputs == []


def test_active_guest_analysis_keeps_vectors_ephemeral_and_does_not_write_a_report(monkeypatch):
    monkeypatch.setattr(settings, "requirement_evidence_enabled", True)
    monkeypatch.setattr(settings, "hybrid_evidence_mode", "active")
    provider = ControlledEmbeddings()
    monkeypatch.setattr(analysis_service, "get_provider", lambda: provider)
    upload = Mock(spec=UploadFile, filename="synthetic.txt")
    upload.read = AsyncMock(return_value=RESUME.encode())
    database = Mock()
    response = asyncio.run(routes_analysis.analyze_resume(
        request=Request({"type": "http", "method": "POST", "path": "/api/analyze", "headers": []}),
        resume=upload, jd_text=JD, jd_url=None, company=None, role=None, candidate_name=None,
        _rate_limited=None, auth_context=None, db=database,
    ))
    assert response.persisted is False and response.id is None
    assert database.mock_calls == []
    assert response.result.requirement_evidence is not None
    assert response.result.requirement_evidence.method == "hybrid_rrf_v1"
    assert len(provider.inputs) == 1
    assert '"vectors"' not in response.model_dump_json()
    assert '"resume_text"' not in response.model_dump_json()


def test_hybrid_defaults_and_config_bounds():
    assert Settings.model_fields["hybrid_evidence_mode"].default == "off"
    assert Settings.model_fields["azure_openai_embedding_deployment"].default is None
    for values in ({"hybrid_evidence_mode": "always"}, {"hybrid_evidence_timeout_seconds": 0},
                   {"hybrid_evidence_min_similarity": 1.1}, {"hybrid_evidence_timeout_seconds": 1000}):
        with pytest.raises(ValidationError):
            Settings.model_validate(values)


def azure_embeddings_provider(response, monkeypatch: pytest.MonkeyPatch):
    provider = AzureOpenAIProvider.__new__(AzureOpenAIProvider)
    create = AsyncMock(return_value=response)
    options = SimpleNamespace(embeddings=SimpleNamespace(create=create))
    configure = Mock(return_value=options)
    monkeypatch.setattr(provider, "_client", SimpleNamespace(with_options=configure), raising=False)
    return provider, create, configure


def test_azure_uses_the_embedding_deployment_and_restores_response_order(monkeypatch):
    monkeypatch.setattr(settings, "azure_openai_embedding_deployment", "evidence-embedding")
    provider, create, configure = azure_embeddings_provider(SimpleNamespace(
        data=[SimpleNamespace(index=1, embedding=[0.0, 1.0]), SimpleNamespace(index=0, embedding=[1.0, 0.0])],
        usage=SimpleNamespace(prompt_tokens=12),
    ), monkeypatch)
    batch = asyncio.run(provider.embed_texts(["resume passage", "job requirement"]))
    assert batch.vectors == [[1.0, 0.0], [0.0, 1.0]]
    assert batch.input_tokens == 12
    assert create.await_args is not None
    assert create.await_args.kwargs["model"] == "evidence-embedding"
    assert create.await_args.kwargs["encoding_format"] == "float"
    assert create.await_args.kwargs["input"] == ["resume passage", "job requirement"]
    configure.assert_called_once_with(max_retries=0)


def test_azure_missing_deployment_does_not_send_text(monkeypatch):
    monkeypatch.setattr(settings, "azure_openai_embedding_deployment", None)
    provider, create, _ = azure_embeddings_provider(None, monkeypatch)
    with pytest.raises(EmbeddingProviderError, match="not_configured"):
        asyncio.run(provider.embed_texts(["Private candidate"]))
    create.assert_not_awaited()


def test_azure_errors_are_reduced_to_a_fixed_failure_code(monkeypatch):
    from openai import APIConnectionError
    import httpx

    monkeypatch.setattr(settings, "azure_openai_embedding_deployment", "evidence-embedding")
    provider, create, _ = azure_embeddings_provider(None, monkeypatch)
    create.side_effect = APIConnectionError(
        message="private-request-marker",
        request=httpx.Request("POST", "https://embedding.example.test"),
    )
    with pytest.raises(EmbeddingProviderError) as caught:
        asyncio.run(provider.embed_texts(["Synthetic evidence"]))
    assert str(caught.value) == "provider_unavailable"
    assert "private-request-marker" not in str(caught.value)


@pytest.mark.parametrize("texts", [[], [""], ["x" * 1201], ["x"] * 105, ["x" * 1000] * 61])
def test_azure_input_limits_prevent_an_oversized_request(monkeypatch, texts):
    monkeypatch.setattr(settings, "azure_openai_embedding_deployment", "evidence-embedding")
    provider, create, _ = azure_embeddings_provider(None, monkeypatch)
    with pytest.raises(EmbeddingProviderError, match="invalid_response"):
        asyncio.run(provider.embed_texts(texts))
    create.assert_not_awaited()


@pytest.mark.parametrize("indexes", [[0, 0], [0], [0, 2], [True, 0]])
def test_azure_rejects_missing_duplicate_or_invalid_embedding_indexes(monkeypatch, indexes):
    monkeypatch.setattr(settings, "azure_openai_embedding_deployment", "evidence-embedding")
    provider, _, _ = azure_embeddings_provider(SimpleNamespace(
        data=[SimpleNamespace(index=index, embedding=[1.0, 0.0]) for index in indexes],
        usage=SimpleNamespace(prompt_tokens=1),
    ), monkeypatch)
    with pytest.raises(EmbeddingProviderError, match="invalid_response"):
        asyncio.run(provider.embed_texts(["one", "two"]))
