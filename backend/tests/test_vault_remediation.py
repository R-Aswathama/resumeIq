"""Unit and integration tests for Potential ATS Score & Vault Gap Remediation (#162)."""
from __future__ import annotations

from app.schemas.showcase import ShowcaseResult
from app.schemas.analysis import AnalysisResult, VaultRemediation
from app.services.vault_remediation import build_vault_remediations


def test_build_vault_remediations_accepts_only_grounded_llm_items_by_default():
    vault_notes = (
        "## Acme Cloud (2022-2025)\n"
        "- Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.\n"
        "- Deployed multi-region microservices on Kubernetes, saving $110k annually.\n"
    )
    # Without provider_remediations, default strict mode does NOT regex-scrape raw Vault lines.
    potential_empty, remediations_empty = build_vault_remediations(
        missing_skills=["Redis", "Kubernetes"],
        vault_text=vault_notes,
    )
    assert potential_empty is None
    assert remediations_empty == []

    # With provider_remediations: accepts grounded items, rejects hallucinated skills/metrics/placeholders.
    potential, remediations = build_vault_remediations(
        missing_skills=["Redis", "Kubernetes", "Rust"],
        vault_text=vault_notes,
        provider_remediations=[
            {
                "missing_skill": "Redis",
                "section": "experience",
                "entry_title": "Acme Cloud (2022-2025)",
                "bullet": "Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.",
                "reason": "Directly matches the Redis caching requirement using Vault evidence.",
            },
            {
                # Hallucinated metric (99% not in Vault) -> must be rejected
                "missing_skill": "Kubernetes",
                "section": "experience",
                "entry_title": "Acme Cloud (2022-2025)",
                "bullet": "Deployed Kubernetes clusters improving uptime by 99%.",
                "reason": "Bad metric.",
            },
            {
                # Skill absent from Vault -> must be rejected
                "missing_skill": "Rust",
                "section": "experience",
                "entry_title": "Acme Cloud (2022-2025)",
                "bullet": "Built Rust services.",
                "reason": "Fabricated.",
            },
        ],
    )
    assert potential is None
    assert len(remediations) == 1
    assert remediations[0].missing_skill == "Redis"
    assert remediations[0].estimated_ats_gain is None
    assert "45%" in remediations[0].bullet


def test_build_vault_remediations_local_mock_mode_matches_missing_skills_and_prefers_quantified_bullets():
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
        allow_local_regex_fallback=True,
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
    sanitized = ShowcaseResult.from_analysis(result)
    assert sanitized.ats_score == 68
    assert "potential_score" not in sanitized.model_dump()
    assert "vault_remediations" not in sanitized.model_dump()
