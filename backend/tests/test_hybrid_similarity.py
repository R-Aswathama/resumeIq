"""Unit tests for Phase 1 Hybrid Lexical Similarity Engine (BM25 + Expanded Skill Alias Graph)."""
from __future__ import annotations

from app.services import knowledge
from app.services.evidence_mapping import build_evidence_context
from app.services.hybrid_similarity import BM25Index, anchor_ats_score, compute_hybrid_match


def test_expanded_skill_alias_graph_resolves_modern_aliases_without_rival_false_positives():
    skills = knowledge.extract_skills(
        "Built FastAPI microservices deployed via Helm on k8s, automated IaC provisioning, "
        "integrated LangGraph RAG pipelines with pgvector, OAuth2/RBAC auth, and Datadog tracing."
    )
    assert "FastAPI" in skills
    assert "Kubernetes" in skills
    assert "Terraform" in skills
    assert "LLM/GenAI" in skills
    assert "Security & Auth" in skills
    assert "Observability" in skills
    assert knowledge.canonicalize_skill("k8s") == "Kubernetes"
    assert knowledge.canonicalize_skill("Postgres") == "SQL"
    assert knowledge.canonicalize_skill("IaC") == "Terraform"

    # Rival tools must never cross-match
    aws_only = knowledge.extract_skills("Deployed containers on AWS ECS and DynamoDB.")
    assert "AWS" in aws_only
    assert "GCP" not in aws_only
    assert "Azure" not in aws_only
    assert "SQL" not in aws_only


def test_bm25_weights_rare_technical_terms_above_generic_prose():
    passages = [
        "Collaborated across engineering teams to deliver scalable backend software products.",
        "Architected low-latency gRPC streaming services with protobuf contracts in Rust.",
        "Managed quarterly planning meetings and stakeholder documentation.",
    ]
    index = BM25Index(passages)
    query = "Experience building gRPC services with Rust and protobuf"
    assert index.score_text(query, passages[1]) > index.score_text(query, passages[0]) * 3


def test_hybrid_match_distinguishes_strong_vs_weak_fit_and_bounds_llm_score_drift():
    jd = (
        "Required Qualifications:\n"
        "- Strong Python and FastAPI backend experience.\n"
        "- Production Kubernetes (k8s) and Docker experience.\n"
        "- PostgreSQL database optimization and Redis caching.\n"
        "- OAuth2 and RBAC security controls.\n"
    )
    strong_resume = (
        "Senior Backend Engineer\n"
        "- Built Python FastAPI APIs backed by Postgres and Redis caching.\n"
        "- Deployed Docker containers on k8s with Helm charts.\n"
        "- Implemented OAuth2 and RBAC permissions across microservices.\n"
    )
    weak_resume = (
        "Frontend Designer\n"
        "- Created marketing brochures and Figma wireframes for retail campaigns.\n"
        "- Coordinated social media launches and brand typography.\n"
    )

    strong = compute_hybrid_match(strong_resume, jd, must_haves_matched=5, must_haves_total=5)
    weak = compute_hybrid_match(weak_resume, jd, must_haves_matched=0, must_haves_total=5)

    assert strong.has_strong_signal is True
    assert strong.hard_skill_coverage == 1.0
    assert strong.anchored_ats_score >= 80
    assert weak.hard_skill_coverage == 0.0
    assert weak.anchored_ats_score <= 30

    # Normal LLM nuance within +-18 points is preserved untouched
    assert anchor_ats_score(strong.anchored_ats_score - 6, strong) == strong.anchored_ats_score - 6
    # Extreme LLM hallucination (e.g. 95% on 0%-match resume) is pulled back cleanly toward anchor
    pulled = anchor_ats_score(95, weak)
    assert pulled < 55
    assert pulled > weak.anchored_ats_score


def test_evidence_mapping_uses_bm25_and_expanded_aliases_for_passage_ranking():
    resume = (
        "Experience\n"
        "Acme Cloud\n"
        "- Led weekly sprint planning and engineering meetings.\n"
        "- Automated cloud infrastructure as code with Helm and k8s deployments.\n"
    )
    jd = (
        "Required Qualifications:\n"
        "- Hands-on Kubernetes and Terraform experience.\n"
    )
    ctx = build_evidence_context(resume, jd)
    k8s_req = next((r for r in ctx.report.requirements if r.topic == "Kubernetes"), None)
    assert k8s_req is not None
    assert k8s_req.match_status == "potential_support"
    assert any("k8s" in ev.text.lower() for ev in k8s_req.resume_evidence)

    tf_req = next((r for r in ctx.report.requirements if r.topic == "Terraform"), None)
    assert tf_req is not None
    assert tf_req.match_status == "potential_support"
    assert any("infrastructure as code" in ev.text.lower() for ev in tf_req.resume_evidence)
