"""Unit tests for 'Should I Apply?' Must-Have Blocker Detection & Evidence Triage (#88)."""
from __future__ import annotations

from app.api.routes_reports import _sanitize_for_shared_showcase
from app.schemas.analysis import AnalysisResult, ApplicationReadiness, VaultRemediation
from app.services.application_readiness import evaluate_application_readiness


def test_ready_to_apply_when_all_must_haves_and_most_preferred_met():
    resume = (
        "Jane Doe\n"
        "Experience\n"
        "Senior Backend Engineer, Acme Cloud (2020 - Present)\n"
        "- Built distributed Python and PostgreSQL REST APIs on Docker and Kubernetes.\n"
        "- Managed Redis caching clusters and CI/CD pipelines.\n"
    )
    jd = (
        "Required Qualifications:\n"
        "- 3+ years of experience building backend services in Python and SQL.\n"
        "- Experience deploying containerized workloads with Docker and Kubernetes.\n"
        "Preferred Qualifications:\n"
        "- Experience with Redis caching and CI/CD automation.\n"
    )
    readiness = evaluate_application_readiness(resume_text=resume, jd_text=jd)
    assert readiness.status == "ready"
    assert readiness.blockers == []
    assert readiness.must_haves_matched == readiness.must_haves_total
    assert readiness.must_haves_total >= 4
    assert readiness.preferred_total >= 2
    assert readiness.preferred_matched == readiness.preferred_total


def test_strategic_apply_when_must_haves_met_but_preferred_bonus_missing():
    resume = (
        "Jane Doe\n"
        "Experience\n"
        "Backend Engineer, Acme Cloud (2021 - Present)\n"
        "- Built Python and PostgreSQL services deployed on Docker.\n"
    )
    jd = (
        "Required Qualifications:\n"
        "- Strong Python and SQL experience.\n"
        "- Hands-on Docker experience.\n"
        "Preferred Qualifications:\n"
        "- Bonus experience with Terraform, Kafka, and GraphQL.\n"
    )
    readiness = evaluate_application_readiness(resume_text=resume, jd_text=jd)
    assert readiness.status == "strategic_apply"
    assert readiness.blockers == []
    assert readiness.must_haves_matched == readiness.must_haves_total
    assert readiness.preferred_total >= 2
    assert readiness.preferred_matched == 0
    assert any(skill in readiness.preferred_gaps for skill in ("Terraform", "Kafka", "GraphQL"))
    assert "100% of the must-have" in readiness.guidance


def test_blocked_when_missing_mandatory_skill_clearance_or_strict_yoe():
    resume = (
        "Alex Junior\n"
        "Experience\n"
        "Software Engineer, Startup Inc (2024 - 2025)\n"
        "- Built Python REST APIs.\n"
    )
    jd = (
        "Required Qualifications:\n"
        "- Active Top Secret security clearance is required.\n"
        "- Minimum of 7+ years of professional experience.\n"
        "- Production Kubernetes experience required.\n"
    )
    readiness = evaluate_application_readiness(resume_text=resume, jd_text=jd)
    assert readiness.status == "blocked"
    assert len(readiness.blockers) >= 3
    assert any("clearance" in b.lower() for b in readiness.blockers)
    assert any("7+ years" in b for b in readiness.blockers)
    assert any("Kubernetes" in b for b in readiness.blockers)


def test_preferred_clearance_and_phd_do_not_trigger_hard_blockers():
    resume = (
        "Jane Doe\n"
        "Experience\n"
        "Senior Backend Engineer, Acme Cloud (2020 - Present)\n"
        "- Built Python and PostgreSQL services.\n"
    )
    jd = (
        "Required Qualifications:\n"
        "- Strong Python and SQL experience.\n"
        "Preferred Qualifications:\n"
        "- Active Top Secret security clearance is required for federal accounts.\n"
        "- PhD degree is required for research tracks.\n"
    )
    readiness = evaluate_application_readiness(resume_text=resume, jd_text=jd)
    assert readiness.status == "ready"
    assert readiness.blockers == []


def test_blocked_notes_when_missing_must_have_exists_in_career_vault():
    resume = "Jane Doe\nExperience\n- Built Python services (2020 - Present).\n"
    jd = "Required Qualifications:\n- Production Python and Kubernetes experience.\n"
    readiness = evaluate_application_readiness(
        resume_text=resume,
        jd_text=jd,
        vault_remediations=[
            VaultRemediation(
                missing_skill="Kubernetes",
                section="experience",
                entry_title="Acme Cloud",
                bullet="Deployed microservices on Kubernetes.",
                vault_excerpt="Deployed microservices on Kubernetes.",
                estimated_ats_gain=8,
                reason="In Vault.",
            )
        ],
    )
    assert readiness.status == "blocked"
    assert any("Career Vault" in b for b in readiness.blockers)
    assert "Career Vault already covers" in readiness.guidance


def test_shared_showcase_strips_private_application_readiness():
    result = AnalysisResult(
        candidate_name="Jane Doe",
        target_role="Backend Engineer",
        resume_score=75,
        ats_score=72,
        experience_match=74,
        overall_match=73,
        interview_probability=68,
        interview_risk="Medium",
        referral_ready=False,
        referral_recommendation="Recommended",
        referral_reason="Good fit.",
        strengths=["Python"],
        missing_skills=["Kubernetes"],
        application_readiness=ApplicationReadiness(
            status="blocked",
            must_haves_total=2,
            must_haves_matched=1,
            preferred_total=1,
            preferred_matched=0,
            blockers=["Missing required skill: Kubernetes."],
            guidance="Address blocker first.",
        ),
        summary="Solid backend fit.",
    )
    sanitized = _sanitize_for_shared_showcase(result)
    assert sanitized.application_readiness is None
