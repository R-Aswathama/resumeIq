"""Unit and integration tests for Potential ATS Score & Vault Gap Remediation (#162)."""
from __future__ import annotations

from app.api.routes_reports import _sanitize_for_shared_showcase
from app.schemas.analysis import AnalysisResult, VaultRemediation
from app.services.vault_remediation import build_vault_remediations


def test_build_vault_remediations_matches_missing_skills_and_prefers_quantified_bullets():
    vault_notes = (
        "## Acme Cloud (2022-2025)\n"
        "- Worked with Redis caching in staging.\n"
        "- Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.\n"
        "- Deployed multi-region microservices on Kubernetes, saving $110k annually.\n"
        "\n"
        "### Side Project: Telemetry Engine\n"
        "- Built distributed tracing pipeline in Go processing 50k spans/sec.\n"
    )
    potential, remediations = build_vault_remediations(
        missing_skills=["Redis", "Kubernetes", "Rust", "Go"],
        vault_text=vault_notes,
        base_ats_score=66,
    )
    # Never fabricate a synthetic potential_score or per-skill estimated_ats_gain
    assert potential is None

    by_skill = {item.missing_skill: item for item in remediations}
    assert set(by_skill.keys()) == {"Redis", "Kubernetes", "Go"}
    assert all(item.estimated_ats_gain is None for item in remediations)
    # Rust is NOT in the Career Vault -> MUST NOT be fabricated
    assert "Rust" not in by_skill
    # Quantified Redis bullet is preferred over unquantified staging bullet
    assert "45%" in by_skill["Redis"].bullet
    assert by_skill["Redis"].entry_title == "Acme Cloud (2022-2025)"
    assert by_skill["Redis"].section == "experience"
    assert by_skill["Go"].section == "projects"
    assert "Telemetry Engine" in by_skill["Go"].entry_title


def test_build_vault_remediations_returns_none_when_no_gaps_covered():
    potential, remediations = build_vault_remediations(
        missing_skills=["Rust", "Elixir"],
        vault_text="## Acme\n- Built Python web apps for 50k users.",
        base_ats_score=70,
    )
    assert potential is None
    assert remediations == []


def test_shared_showcase_strips_private_vault_remediations_and_potential_score():
    result = AnalysisResult(
        candidate_name="Jane Doe",
        target_role="Backend Engineer",
        resume_score=74,
        ats_score=68,
        potential_score=84,
        experience_match=72,
        overall_match=70,
        interview_probability=65,
        interview_risk="Medium",
        referral_ready=False,
        referral_recommendation="Recommended",
        referral_reason="Strong core stack.",
        strengths=["Python"],
        missing_skills=["Redis"],
        vault_remediations=[
            VaultRemediation(
                missing_skill="Redis",
                section="experience",
                entry_title="Acme Cloud",
                bullet="Built Redis caching layer cutting p99 latency by 45%.",
                vault_excerpt="Built Redis caching layer cutting p99 latency by 45%.",
                estimated_ats_gain=8,
                reason="Verified Redis experience in Career Vault.",
            )
        ],
        summary="Solid backend fit.",
    )
    sanitized = _sanitize_for_shared_showcase(result)
    assert sanitized.ats_score == 68
    assert sanitized.potential_score is None
    assert sanitized.vault_remediations == []
