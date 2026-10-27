"""Unit tests for VaultRemediation and AnalysisResult potential score schema."""
from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.schemas.analysis import AnalysisResult, VaultRemediation


def _base_payload(**overrides) -> dict:
    payload = {
        "resume_score": 72,
        "ats_score": 68,
        "experience_match": 70,
        "overall_match": 70,
        "interview_probability": 65,
        "interview_risk": "Low",
        "referral_ready": True,
        "referral_recommendation": "Recommended",
        "referral_reason": "Solid baseline alignment.",
        "summary": "Strong engineering profile with quantifiable wins.",
    }
    payload.update(overrides)
    return payload


def test_analysis_result_defaults_without_vault():
    result = AnalysisResult.model_validate(_base_payload())
    assert result.potential_score is None
    assert result.vault_score_delta is None
    assert result.vault_remediations == []


def test_analysis_result_with_vault_remediations():
    remediation_data = {
        "id": "vault-rem-1",
        "requirement": "Distributed Caching (Redis)",
        "vault_evidence": "Implemented Redis cluster cache layer cutting p99 latency by 45%.",
        "recommended_bullet": "Architected Redis cluster caching layer handling 15k ops/sec, reducing p99 database latency by 45%.",
        "target_section": "experience",
        "target_entry": "Stripe",
        "score_delta": 8,
    }

    result = AnalysisResult.model_validate(
        _base_payload(
            potential_score=86,
            vault_score_delta=18,
            vault_remediations=[remediation_data],
        )
    )

    assert result.ats_score == 68
    assert result.potential_score == 86
    assert result.vault_score_delta == 18
    assert len(result.vault_remediations) == 1

    rem = result.vault_remediations[0]
    assert rem.id == "vault-rem-1"
    assert rem.requirement == "Distributed Caching (Redis)"
    assert rem.target_section == "experience"
    assert rem.target_entry == "Stripe"
    assert rem.score_delta == 8


def test_vault_remediation_target_section_validation():
    # Valid target sections: 'experience' or 'projects'
    valid_exp = VaultRemediation(
        id="rem-exp",
        requirement="PostgreSQL",
        vault_evidence="Optimized queries.",
        recommended_bullet="Optimized PostgreSQL queries.",
        target_section="experience",
    )
    assert valid_exp.target_section == "experience"

    valid_proj = VaultRemediation(
        id="rem-proj",
        requirement="Kubernetes",
        vault_evidence="Setup EKS cluster.",
        recommended_bullet="Deployed microservices on EKS.",
        target_section="projects",
    )
    assert valid_proj.target_section == "projects"

    with pytest.raises(ValidationError):
        VaultRemediation(
            id="rem-inv",
            requirement="Kafka",
            vault_evidence="Built kafka pipelines.",
            recommended_bullet="Built streaming pipeline.",
            target_section="invalid_section",  # type: ignore
        )


def test_vault_remediation_score_delta_range():
    with pytest.raises(ValidationError):
        VaultRemediation(
            id="rem-0",
            requirement="CI/CD",
            vault_evidence="Built GitHub Actions.",
            recommended_bullet="Automated CI/CD with GitHub Actions.",
            score_delta=0,  # below minimum of 1
        )

    with pytest.raises(ValidationError):
        VaultRemediation(
            id="rem-too-high",
            requirement="CI/CD",
            vault_evidence="Built GitHub Actions.",
            recommended_bullet="Automated CI/CD with GitHub Actions.",
            score_delta=50,  # above maximum of 25
        )
