"""Integration tests for Career Vault storage and AI Resume Upgrade routes."""
from __future__ import annotations

from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from threading import Barrier

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.models.career_vault import CareerVault
from app.models.user import User
from app.schemas.resume import StructuredResume
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.ratelimit import SlidingWindowRateLimiter
import app.services.ratelimit as ratelimit


@pytest.fixture(autouse=True)
def enable_resume_editor_and_reset_rate_limiter(monkeypatch):
    monkeypatch.setattr(settings, "resume_editor_enabled", True)
    monkeypatch.setattr(
        ratelimit,
        "_analyze_limiter",
        SlidingWindowRateLimiter(
            settings.rate_limit_max,
            settings.rate_limit_window_seconds,
        ),
    )


@pytest.fixture
def session_factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'vault-routes.db'}")
    Base.metadata.create_all(bind=engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
    try:
        yield factory
    finally:
        engine.dispose()


@pytest.fixture
def client(session_factory) -> Generator[TestClient, None, None]:
    def override_get_db() -> Generator[Session, None, None]:
        db = session_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)



def _create_user_with_session(session_factory, subject: str, email: str | None = None):
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(
                issuer="https://issuer.example.test",
                subject=subject,
                email=email or f"{subject}@example.test",
            ),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return user.id, issued.session_token, issued.csrf_token


def _csrf_headers(token: str) -> dict[str, str]:
    return {"Origin": "http://localhost:5173", "X-CSRF-Token": token}


def _sample_resume() -> dict:
    return {
        "contact": {
            "full_name": "Jane Developer",
            "email": "jane@example.test",
        },
        "summary": "Experienced backend engineer specializing in distributed systems.",
        "experience": [
            {
                "id": "exp-1",
                "organization": "Acme Cloud",
                "title": "Senior Software Engineer",
                "bullets": [
                    {
                        "id": "exp-1-bullet-1",
                        "text": "Optimized database performance and query execution.",
                    }
                ],
            }
        ],
        "education": [],
        "skills": [],
        "projects": [],
    }


def test_vault_get_requires_sign_in(client):
    response = client.get("/api/vault")
    assert response.status_code == 401
    assert response.json()["detail"] == "Sign in is required."


def test_vault_get_empty_default(client, session_factory):
    _, session_token, _ = _create_user_with_session(session_factory, "vault-new-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.get("/api/vault")
    assert response.status_code == 200
    data = response.json()
    assert data["raw_content"] == ""
    assert data["updated_at"] is None


def test_vault_put_requires_csrf(client, session_factory):
    _, session_token, _ = _create_user_with_session(session_factory, "vault-csrf-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.put("/api/vault", json={"raw_content": "My raw notes without CSRF"})
    assert response.status_code == 403


def test_vault_put_and_get_persistence(client, session_factory):
    user_id, session_token, csrf_token = _create_user_with_session(session_factory, "vault-save-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Microsoft Software Engineer (2.5 years):\n"
        "- Scaled distributed query pipeline to 2M daily queries, cutting p99 latency by 45%.\n"
        "- Migrated 15 legacy microservices to Kubernetes, reducing cloud spend by $120k annually."
    )

    put_response = client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )
    assert put_response.status_code == 200
    put_data = put_response.json()
    assert put_data["raw_content"] == vault_notes
    assert put_data["updated_at"] is not None

    get_response = client.get("/api/vault")
    assert get_response.status_code == 200
    get_data = get_response.json()
    assert get_data["raw_content"] == vault_notes
    assert get_data["updated_at"] == put_data["updated_at"]


def test_stale_replacement_preserves_saved_notes_and_returns_current_revision(client, session_factory):
    _, session, csrf = _create_user_with_session(session_factory, "two-editors")
    client.cookies.set(settings.auth_session_cookie_name, session)
    headers = _csrf_headers(csrf)
    original = client.put("/api/vault", json={"raw_content": "Original notes"}, headers=headers).json()
    first = client.put("/api/vault", json={
        "raw_content": "First tab edit", "expected_revision": original["revision"],
    }, headers=headers).json()
    stale = client.put("/api/vault", json={
        "raw_content": "Second tab draft", "expected_revision": original["revision"],
    }, headers=headers)
    assert stale.status_code == 409
    assert stale.json()["detail"]["raw_content"] == first["raw_content"]
    assert stale.json()["detail"]["revision"] == first["revision"]
    assert client.put("/api/vault", json={"raw_content": "Legacy editor"}, headers=headers).status_code == 409
    assert client.get("/api/vault").json()["raw_content"] == "First tab edit"
    merged = client.put("/api/vault", json={
        "raw_content": "First tab edit and second tab draft", "expected_revision": first["revision"],
    }, headers=headers)
    assert merged.status_code == 200


def test_document_append_preserves_notes_and_deduplicates_per_owner(client, session_factory):
    _, session, csrf = _create_user_with_session(session_factory, "document-owner")
    client.cookies.set(settings.auth_session_cookie_name, session)
    headers = _csrf_headers(csrf)
    original = "Existing notes including trailing spaces  "
    doc = "Imported achievements from the user's prior job."
    files = {"file": ("resume.txt", doc.encode(), "text/plain")}
    url = "/api/vault/import-document/append"
    initial = client.put("/api/vault", json={"raw_content": original}, headers=headers).json()
    assert client.post(url, files=files).status_code == 403
    first = client.post(url, files=files, headers=headers)
    assert first.status_code == 200
    assert first.json()["already_imported"] is False
    assert first.json()["raw_content"] == f"{original}\n\n---\n\n## Imported from resume.txt\n\n{doc}"
    assert client.put("/api/vault", json={
        "expected_revision": initial["revision"], "raw_content": "Stale edit",
    }, headers=headers).status_code == 409
    latest = client.get("/api/vault").json()
    edited = latest["raw_content"].replace("Imported achievements", "Revised achievements")
    client.put("/api/vault", json={"expected_revision": latest["revision"], "raw_content": edited}, headers=headers)
    retry = client.post(url, files=files, headers=headers).json()
    assert retry["already_imported"] is True
    assert retry["raw_content"] == edited

    _, other_session, other_csrf = _create_user_with_session(session_factory, "other-document-owner")
    client.cookies.set(settings.auth_session_cookie_name, other_session)
    other = client.post(url, files=files, headers=_csrf_headers(other_csrf)).json()
    assert other["raw_content"] == doc
    assert other["already_imported"] is False


def test_oversized_append_can_be_retried_after_making_space(client, session_factory):
    _, session, csrf = _create_user_with_session(session_factory, "full-vault")
    client.cookies.set(settings.auth_session_cookie_name, session)
    headers = _csrf_headers(csrf)
    full = client.put("/api/vault", json={"raw_content": "a" * 200_000}, headers=headers).json()
    files = {"file": ("notes.txt", b"Another achievement from a previous role.", "text/plain")}
    url = "/api/vault/import-document/append"
    assert client.post(url, files=files, headers=headers).status_code == 422
    assert client.get("/api/vault").json()["revision"] == full["revision"]
    client.put("/api/vault", json={"raw_content": "", "expected_revision": full["revision"]}, headers=headers)
    retry = client.post(url, files=files, headers=headers)
    assert retry.status_code == 200
    assert retry.json()["already_imported"] is False


def test_concurrent_first_imports_preserve_each_document_once(session_factory):
    from app.services.vault_service import append_vault_document, get_user_vault, import_vault_document

    user, _, _ = _create_user_with_session(session_factory, "parallel-imports")
    start = Barrier(3)

    def append(text):
        raw = text.encode()
        document = import_vault_document(filename="notes.txt", file_bytes=raw)
        with session_factory() as db:
            start.wait(timeout=10)
            return append_vault_document(db, user, document, sha256(raw).hexdigest()).already_imported

    first = "Improved release automation for the client team."
    second = "Built reporting dashboards for the operations team."
    with ThreadPoolExecutor(max_workers=3) as pool:
        assert sorted(pool.map(append, [first, second, first])) == [False, False, True]
    with session_factory() as db:
        notes = get_user_vault(db, user).raw_content
        assert notes.count(first) == notes.count(second) == 1


def test_vault_user_isolation(client, session_factory):
    _, user_a_session, user_a_csrf = _create_user_with_session(session_factory, "user-a")
    _, user_b_session, _ = _create_user_with_session(session_factory, "user-b")

    # User A saves confidential career notes
    client.cookies.set(settings.auth_session_cookie_name, user_a_session)
    client.put(
        "/api/vault",
        json={"raw_content": "User A secret brag sheet"},
        headers=_csrf_headers(user_a_csrf),
    )

    # User B fetches vault
    client.cookies.set(settings.auth_session_cookie_name, user_b_session)
    response_b = client.get("/api/vault")
    assert response_b.status_code == 200
    assert response_b.json()["raw_content"] == ""


def test_vault_upgrade_resume_empty_vault(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "empty-vault-upgrade")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.post(
        "/api/vault/upgrade-resume",
        json={
            "resume": _sample_resume(),
            "target_role": "Staff Backend Engineer",
            "job_description": "We need distributed systems expertise.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["upgrades"] == []
    assert data["vault_word_count"] == 0
    assert len(data["metric_prompts"]) > 0
    assert "empty" in data["metric_prompts"][0]["question"].lower()


def test_vault_upgrade_resume_with_vault_notes(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "active-vault-upgrade")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Acme Cloud contributions:\n"
        "- Scaled database indexing to support 2M daily queries, cutting p99 latency by 45%.\n"
        "- Mentored 4 junior engineers on distributed consensus."
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    response = client.post(
        "/api/vault/upgrade-resume",
        json={
            "resume": _sample_resume(),
            "target_role": "Senior Distributed Systems Engineer",
            "job_description": "Seeking engineers who optimize databases at scale and reduce latency.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["vault_word_count"] > 0
    assert len(data["upgrades"]) > 0
    upgrade = data["upgrades"][0]
    assert upgrade["section"] == "experience"
    assert "Optimized database performance" in upgrade["original"]
    assert "45%" in upgrade["improved"] or "2M" in upgrade["improved"]
    assert len(upgrade["metrics_added"]) > 0
    assert len(upgrade["vault_source_excerpt"]) > 0


def test_vault_polish_requires_auth(client):
    response = client.post("/api/vault/polish", json={"raw_content": "some notes"})
    assert response.status_code == 401


def test_vault_polish_requires_csrf(client, session_factory):
    _, session_token, _ = _create_user_with_session(session_factory, "polish-csrf-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.post("/api/vault/polish", json={"raw_content": "some notes"})
    assert response.status_code == 403


def test_vault_polish_strips_code_blocks_and_structures_markdown(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "polish-active-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    raw_messy_vault = (
        "Project: Search query optimization at Microsoft.\n"
        "```python\n"
        "def run_query(query: str):\n"
        "    cursor.execute('SELECT * FROM large_index WHERE id = 123')\n"
        "    return cursor.fetchall()\n"
        "```\n"
        "Traceback (most recent call last):\n"
        "  File \"server.py\", line 42, in handle_request\n"
        "ZeroDivisionError: division by zero\n"
        "Rewrote indexing pipeline in Go, dropping search p99 latency from 850ms to 90ms across 2.4M queries.\n"
        "$ kubectl get pods -n prod\n"
        "Migrated 14 microservices to Kubernetes, saving $120k annually in cloud infrastructure."
    )

    response = client.post(
        "/api/vault/polish",
        json={"raw_content": raw_messy_vault},
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["removed_code_blocks_count"] >= 2
    assert data["polished_word_count"] > 0
    assert data["polished_word_count"] < data["original_word_count"]
    assert data["reduction_percentage"] > 0
    assert "850ms to 90ms" in data["polished_content"]
    assert "$120k" in data["polished_content"]
    assert "def run_query" not in data["polished_content"]
    assert "Traceback" not in data["polished_content"]
    assert "## " in data["polished_content"]


def test_vault_import_document_txt(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "import-doc-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    doc_text = (
        "Career Accomplishments and Brag Sheet\n"
        "- Scaled distributed messaging bus handling 15M messages/sec.\n"
        "- Reduced latency from 120ms to 18ms across all core endpoints."
    )
    files = {"file": ("brag_sheet.txt", doc_text.encode("utf-8"), "text/plain")}

    response = client.post(
        "/api/vault/import-document",
        files=files,
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert data["filename"] == "brag_sheet.txt"
    assert "15M messages/sec" in data["extracted_text"]
    assert data["character_count"] == len(doc_text)
    assert data["word_count"] == len(doc_text.split())


def test_vault_import_document_unsupported_type(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "import-bad-type-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    files = {"file": ("archive.zip", b"fake zip content", "application/zip")}
    response = client.post(
        "/api/vault/import-document",
        files=files,
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 400
    assert "Unsupported file type" in response.json()["detail"]


def test_vault_generate_resume_requires_auth(client):
    response = client.post(
        "/api/vault/generate-resume",
        json={"target_role": "Staff Engineer"},
    )
    assert response.status_code == 401


def test_vault_generate_resume_empty_vault_error(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "empty-vault-gen")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    response = client.post(
        "/api/vault/generate-resume",
        json={
            "target_role": "Platform Engineer",
            "job_description": "We need someone with experience in Kubernetes, distributed systems, and Go.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 400
    assert "Your Career Vault is empty" in response.json()["detail"]


def test_vault_generate_resume_with_stored_vault_success(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "active-vault-gen")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "# Career Vault\n"
        "Alex Rivera | alex@example.com | 555-0199 | San Francisco, CA\n\n"
        "## Experience at Acme Cloud (Senior Software Engineer, 2021-Present)\n"
        "- Scaled distributed microservices architecture using Go and Kubernetes, serving 25M daily requests.\n"
        "- Reduced p99 API latency by 45% through Redis caching and PostgreSQL indexing.\n"
        "- Led a team of 5 backend engineers delivering high-availability cloud services.\n\n"
        "## Education\n"
        "B.S. in Computer Science, University of California, Berkeley (2017-2021)\n\n"
        "## Skills\n"
        "Go, Python, TypeScript, Kubernetes, Docker, PostgreSQL, Redis, AWS"
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    response = client.post(
        "/api/vault/generate-resume",
        json={
            "target_role": "Senior Cloud Platform Engineer",
            "job_description": "Looking for an engineer proficient in Kubernetes, Go, and high scale distributed architectures.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert "resume" in data
    assert data["resume"]["contact"]["full_name"] != ""
    assert len(data["resume"]["experience"]) > 0
    assert data["vault_bullets_used"] > 0
    assert isinstance(data["missing_fields"], list)
    assert isinstance(data["matched_competencies"], list)


def test_vault_generate_resume_with_vault_text_override(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "override-vault-gen")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    raw_notes = (
        "Candidate: Morgan Lee (morgan@example.com, Seattle, WA)\n"
        "Senior Backend Developer at Beta Systems (2020-2024)\n"
        "- Designed event-driven Kafka pipeline processing 100k events/sec.\n"
        "- Reduced cloud spend by 30% through automated resource rightsizing."
    )

    response = client.post(
        "/api/vault/generate-resume",
        json={
            "vault_text": raw_notes,
            "target_role": "Backend Staff Engineer",
            "job_description": "Seeking expert in event streaming, Kafka, and cost optimization.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert len(data["resume"]["experience"]) > 0
    assert data["vault_bullets_used"] > 0


def test_vault_generate_resume_with_job_url(client, session_factory, monkeypatch):
    from app.services.jd_parser import ParsedJobDetails

    def mock_parse_job_url(url: str):
        return ParsedJobDetails(
            title="Lead Site Reliability Engineer",
            company="Tech Corp",
            description="We are seeking a Lead SRE to maintain 99.99% uptime with Terraform, Prometheus, and Kubernetes.",
            source_url=url,
        )

    monkeypatch.setattr("app.services.jd_parser.parse_job_url", mock_parse_job_url)

    _, session_token, csrf_token = _create_user_with_session(session_factory, "url-vault-gen")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "DevOps Engineer at InfraTech (2020-2024)\n"
        "- Deployed multi-region Kubernetes clusters with Terraform.\n"
        "- Configured Prometheus and Grafana alerts reducing MTTR by 50%."
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    response = client.post(
        "/api/vault/generate-resume",
        json={
            "job_url": "https://careers.example.com/jobs/sre-123",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    assert len(data["resume"]["experience"]) > 0
    assert data["vault_bullets_used"] > 0


def test_vault_generate_resume_with_invalid_job_url(client, session_factory, monkeypatch):
    from app.services.jd_parser import JobDescriptionError

    def mock_parse_job_url_error(url: str):
        raise JobDescriptionError("The job link took too long to load; paste the text instead.")

    monkeypatch.setattr("app.services.jd_parser.parse_job_url", mock_parse_job_url_error)

    _, session_token, csrf_token = _create_user_with_session(session_factory, "url-err-vault-gen")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    client.put(
        "/api/vault",
        json={"raw_content": "Some experience notes here."},
        headers=_csrf_headers(csrf_token),
    )

    response = client.post(
        "/api/vault/generate-resume",
        json={
            "job_url": "https://careers.example.com/slow-job",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 400
    assert "took too long to load" in response.json()["detail"]


def test_vault_generate_resume_preserves_contact_info_and_clears_missing_fields(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "contact-backfill-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Candidate: Rahul Sharma\n"
        "Email: rahul.sharma@example.com\n"
        "Phone: +91 98993 85414\n"
        "Location: Hyderabad, India\n"
        "LinkedIn: https://linkedin.com/in/rahul-sharma-dev\n"
        "GitHub: https://github.com/rahulsharma\n\n"
        "Software Engineer at TechCorp (2021-2024)\n"
        "- Scaled event-driven microservices to 5M events/sec."
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    response = client.post(
        "/api/vault/generate-resume",
        json={
            "target_role": "Staff Software Engineer",
            "job_description": "Looking for engineers with experience in microservices and high throughput.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert response.status_code == 200
    data = response.json()
    contact = data["resume"]["contact"]
    assert contact["full_name"] == "Rahul Sharma"
    assert contact["email"] == "rahul.sharma@example.com"
    assert contact["phone"] == "+91 98993 85414"
    assert contact["location"] == "Hyderabad, India"
    assert any("linkedin.com" in l["url"] for l in contact["links"])
    assert any("github.com" in l["url"] for l in contact["links"])

    # Phone, email, location, and linkedin must not be in missing_fields since they are present
    assert "phone" not in data["missing_fields"]
    assert "email" not in data["missing_fields"]
    assert "location" not in data["missing_fields"]
    assert "linkedin" not in data["missing_fields"]


def test_inline_bullet_rewrite_requires_auth_and_csrf(client, session_factory):
    unauth = client.post(
        "/api/vault/rewrite-bullet",
        json={"bullet_text": "Worked on backend APIs.", "action": "sharpen"},
    )
    assert unauth.status_code == 401

    _, session_token, _ = _create_user_with_session(session_factory, "inline-csrf-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)
    no_csrf = client.post(
        "/api/vault/rewrite-bullet",
        json={"bullet_text": "Worked on backend APIs.", "action": "sharpen"},
    )
    assert no_csrf.status_code == 403


def test_inline_bullet_rewrite_uses_vault_metrics_and_handles_all_actions(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "inline-bullet-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Acme Cloud:\n"
        "- Optimized PostgreSQL database indexing and Redis caching, cutting p99 latency by 45% across 2M daily queries.\n"
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    vault_resp = client.post(
        "/api/vault/rewrite-bullet",
        json={
            "bullet_text": "Worked on database performance and query execution.",
            "action": "vault_metric",
            "section": "experience",
            "entry_title": "Acme Cloud",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert vault_resp.status_code == 200
    vault_data = vault_resp.json()
    assert vault_data["used_vault"] is True
    assert "45%" in vault_data["improved"] or "2M" in vault_data["improved"]
    assert vault_data["vault_excerpt"] != ""
    assert len(vault_data["metrics_added"]) >= 1

    shorten_resp = client.post(
        "/api/vault/rewrite-bullet",
        json={
            "bullet_text": (
                "Worked on effectively building multiple different microservices in order to "
                "successfully handle checkout traffic across regions and monitor every deployment."
            ),
            "action": "shorten",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert shorten_resp.status_code == 200
    short_data = shorten_resp.json()
    assert len(short_data["improved"].split()) <= 18
    assert not short_data["improved"].lower().startswith("worked on")

    tailor_resp = client.post(
        "/api/vault/rewrite-bullet",
        json={
            "bullet_text": "Worked on database query execution.",
            "action": "tailor",
            "target_role": "Backend Engineer",
            "job_description": "Need strong Redis and PostgreSQL caching experience.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert tailor_resp.status_code == 200
    assert "Redis" in tailor_resp.json()["improved"] or tailor_resp.json()["used_vault"] is True


def test_inline_summary_draft_uses_resume_and_vault(client, session_factory):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "inline-summary-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    client.put(
        "/api/vault",
        json={"raw_content": "Scaled event streaming pipeline to 3M events/sec, cutting p99 latency by 52%."},
        headers=_csrf_headers(csrf_token),
    )

    resp = client.post(
        "/api/vault/draft-summary",
        json={
            "resume": _sample_resume(),
            "target_role": "Senior Backend Engineer",
            "tone": "technical",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["used_vault"] is True
    assert "Senior Backend Engineer" in data["summary"]
    assert "3M" in data["summary"] or "52%" in data["summary"]
    assert len(data["highlights_used"]) >= 1


def test_trim_bullets_targets_only_long_bullets_and_preserves_every_metric(client, session_factory):
    unauth = client.post("/api/vault/trim-bullets", json={"resume": _sample_resume()})
    assert unauth.status_code == 401

    _, session_token, csrf_token = _create_user_with_session(session_factory, "trim-bullets-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    long_bullet = (
        "Worked closely with multiple different backend teams in order to successfully design and implement "
        "a comprehensive distributed caching architecture utilizing Redis and PostgreSQL, effectively cutting "
        "p99 query latency by 45% across 2M daily requests and saving $120k annually."
    )
    short_bullet = "Built CI/CD deployment checks in GitHub Actions."
    resume = _sample_resume()
    resume["experience"][0]["bullets"] = [
        {"id": "long-b-1", "text": long_bullet},
        {"id": "short-b-2", "text": short_bullet},
    ]

    resp = client.post(
        "/api/vault/trim-bullets",
        json={"resume": resume},
        headers=_csrf_headers(csrf_token),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["proposals"]) == 1
    proposal = data["proposals"][0]
    assert proposal["bullet_id"] == "long-b-1"
    assert len(proposal["trimmed"]) < len(long_bullet)
    assert "45%" in proposal["trimmed"]
    assert "2M" in proposal["trimmed"]
    assert "$120k" in proposal["trimmed"]
    assert data["total_chars_saved"] > 0
    assert data["estimated_lines_saved"] > 0

    # Short-only resume returns empty proposals cleanly without error
    short_only = _sample_resume()
    short_only["experience"][0]["bullets"] = [{"id": "short-only-1", "text": short_bullet}]
    empty_resp = client.post(
        "/api/vault/trim-bullets",
        json={"resume": short_only},
        headers=_csrf_headers(csrf_token),
    )
    assert empty_resp.status_code == 200
    assert empty_resp.json()["proposals"] == []
    assert "No long" in empty_resp.json()["summary"]


def test_trim_bullets_detects_exact_and_near_duplicates_before_calling_llm(client, session_factory, monkeypatch):
    _, session_token, csrf_token = _create_user_with_session(session_factory, "trim-dup-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    repeated = (
        "Owned end-to-end engineering of Pay-As-You-Go and Free Trial experiences across "
        "subscription eligibility, RBAC, feature configuration, backend APIs, frontend workflows, and telemetry."
    )
    near_copy = (
        "Owned end-to-end engineering of Pay-As-You-Go and Free Trial experiences across "
        "subscription eligibility, RBAC, feature configuration, backend APIs, and telemetry."
    )
    distinct_metric_a = "Optimized distributed Redis caching pipelines, reducing p99 API latency by 45% across billing traffic."
    distinct_metric_b = "Optimized distributed Redis caching pipelines, reducing p99 API latency by 25% across billing traffic."

    resume = _sample_resume()
    resume["experience"][0]["bullets"] = [
        {"id": "dup-keep", "text": repeated},
        {"id": "dup-exact", "text": f"**{repeated}**"},
        {"id": "dup-near", "text": near_copy},
        {"id": "metric-a", "text": distinct_metric_a},
        {"id": "metric-b", "text": distinct_metric_b},
    ]

    llm_called = {"count": 0}
    from app.services import vault_service

    orig_get_provider = vault_service.get_provider

    class _SpyProvider:
        async def trim_long_bullets(self, **kwargs):
            llm_called["count"] += 1
            return await orig_get_provider().trim_long_bullets(**kwargs)

    monkeypatch.setattr(vault_service, "get_provider", lambda: _SpyProvider())

    # Stage 1: default call short-circuits on duplicates with ZERO LLM call
    resp = client.post(
        "/api/vault/trim-bullets",
        json={"resume": resume},
        headers=_csrf_headers(csrf_token),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert llm_called["count"] == 0
    assert data["skipped_llm_for_duplicates"] is True
    assert data["proposals"] == []
    dup_ids = {d["bullet_id"] for d in data["duplicates"]}
    assert dup_ids == {"dup-exact", "dup-near"}
    # Distinct metrics (45% vs 25%) MUST NOT be flagged as duplicates
    assert "metric-a" not in dup_ids
    assert "metric-b" not in dup_ids
    assert data["duplicate_lines_saved"] >= 4.0

    # Stage 2: opting in with include_llm_when_duplicates=True runs LLM ONLY on non-duplicate long bullets
    resp_both = client.post(
        "/api/vault/trim-bullets",
        json={"resume": resume, "include_llm_when_duplicates": True},
        headers=_csrf_headers(csrf_token),
    )
    assert resp_both.status_code == 200
    both = resp_both.json()
    assert llm_called["count"] == 1
    assert both["skipped_llm_for_duplicates"] is False
    assert {d["bullet_id"] for d in both["duplicates"]} == {"dup-exact", "dup-near"}
    # Duplicate copies must be excluded from LLM trim proposals
    proposal_ids = {p["bullet_id"] for p in both["proposals"]}
    assert "dup-exact" not in proposal_ids
    assert "dup-near" not in proposal_ids


def test_job_guidance_and_analyze_use_career_vault_for_verified_skills_and_metrics(client, session_factory):
    from app.ai.prompts import build_user_prompt
    from app.ai.provider import AnalysisInput

    _, session_token, csrf_token = _create_user_with_session(session_factory, "tailor-vault-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    vault_notes = (
        "Acme Cloud:\n"
        "- Built Redis caching layer and PostgreSQL indexing that cut p99 latency by 45% across 2M daily queries.\n"
        "- Deployed multi-region microservices on Kubernetes, saving $110k annually."
    )
    client.put(
        "/api/vault",
        json={"raw_content": vault_notes},
        headers=_csrf_headers(csrf_token),
    )

    # Verify prompt includes Career Vault section
    prompt = build_user_prompt(
        AnalysisInput(
            resume_text="Jane Developer\nExperience\n- Optimized database performance and query execution.",
            jd_text="Seeking Backend Engineer with Redis and Kubernetes experience.",
            vault_text=vault_notes,
        )
    )
    assert "<<<CAREER_VAULT_START>>>" in prompt
    assert "45%" in prompt

    # Create a standalone resume and invoke Tailor to a job (/resumes/{id}/job-guidance)
    create_resp = client.post(
        "/api/resumes",
        json={"full_name": "Jane Developer"},
        headers=_csrf_headers(csrf_token),
    )
    assert create_resp.status_code == 201
    resume_id = create_resp.json()["resume_id"]

    guidance_resp = client.post(
        f"/api/resumes/{resume_id}/job-guidance",
        json={
            "document": _sample_resume(),
            "jd_text": (
                "Backend Software Engineer required to build distributed services using Python, "
                "Redis caching, and Kubernetes deployments at high scale."
            ),
        },
        headers=_csrf_headers(csrf_token),
    )
    assert guidance_resp.status_code == 200
    data = guidance_resp.json()
    assert any("45%" in b["improved"] or "2M" in b["improved"] for b in data["bullet_improvements"])
    assert any("Career Vault" in a["add"] and ("Redis" in a["add"] or "Kubernetes" in a["add"]) for a in data["resume_additions"])
    assert "Career Vault" in data["summary"]

    # Also verify POST /api/analyze passes the signed-in user's Career Vault end-to-end
    analyze_resp = client.post(
        "/api/analyze",
        files={
            "resume": (
                "jane.txt",
                (
                    "Jane Developer\nExperience\nAcme Cloud | Software Engineer\n"
                    "- Optimized database performance and query execution.\n"
                    "- Built backend microservices in Python.\n"
                ).encode("utf-8"),
                "text/plain",
            )
        },
        data={
            "jd_text": (
                "Backend Software Engineer required to build distributed services using Python, "
                "Redis caching, and Kubernetes deployments at high scale."
            )
        },
        headers=_csrf_headers(csrf_token),
    )
    assert analyze_resp.status_code == 200
    analyze_result = analyze_resp.json()["result"]
    assert any("45%" in b["improved"] or "2M" in b["improved"] for b in analyze_result["bullet_improvements"])
    assert any(
        "Career Vault" in a["add"] and ("Redis" in a["add"] or "Kubernetes" in a["add"])
        for a in analyze_result["resume_additions"]
    )
    assert analyze_result["potential_score"] is None
    remediated_skills = {r["missing_skill"] for r in analyze_result["vault_remediations"]}
    assert remediated_skills & {"Redis", "Kubernetes"}
    assert all(r["estimated_ats_gain"] is None for r in analyze_result["vault_remediations"])


def test_vault_append_adds_dated_bullets_and_deduplicates(client, session_factory):
    unauth = client.post(
        "/api/vault/append",
        json={"items": [{"bullet": "Reduced latency by 40% across 1M requests.", "section": "experience", "entry_title": "Acme Cloud"}]},
    )
    assert unauth.status_code == 401

    _, session_token, csrf_token = _create_user_with_session(session_factory, "vault-append-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    no_csrf = client.post(
        "/api/vault/append",
        json={"items": [{"bullet": "Reduced latency by 40% across 1M requests.", "section": "experience", "entry_title": "Acme Cloud"}]},
    )
    assert no_csrf.status_code == 403

    # Seed existing Vault with Acme Cloud section
    client.put(
        "/api/vault",
        json={"raw_content": "## Acme Cloud (2023-2026)\n- Built core APIs.\n"},
        headers=_csrf_headers(csrf_token),
    )

    resp = client.post(
        "/api/vault/append",
        json={
            "items": [
                {"bullet": "Cut p99 latency by 45% across 2M daily queries.", "section": "experience", "entry_title": "Acme Cloud"},
                {"bullet": "Built core APIs.", "section": "experience", "entry_title": "Acme Cloud"},
                {"bullet": "Shipped distributed latency simulator used by 500+ engineers.", "section": "projects", "entry_title": "System Design Simulator"},
            ]
        },
        headers=_csrf_headers(csrf_token),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["added_count"] == 2
    assert data["skipped_duplicates"] == 1
    assert "Cut p99 latency by 45% across 2M daily queries." in data["raw_content"]
    assert "## System Design Simulator [Added:" in data["raw_content"]
    assert "Built core APIs." in data["raw_content"]

    # Re-sending identical items skips all duplicates cleanly
    dup_resp = client.post(
        "/api/vault/append",
        json={
            "items": [
                {"bullet": "Cut p99 latency by 45% across 2M daily queries.", "section": "experience", "entry_title": "Acme Cloud"},
            ]
        },
        headers=_csrf_headers(csrf_token),
    )
    assert dup_resp.status_code == 200
    assert dup_resp.json()["added_count"] == 0
    assert dup_resp.json()["skipped_duplicates"] == 1


def test_inline_skills_suggest_organizes_existing_and_surfaces_verified_vault_skills(client, session_factory):
    unauth = client.post("/api/vault/suggest-skills", json={"resume": _sample_resume()})
    assert unauth.status_code == 401

    _, session_token, csrf_token = _create_user_with_session(session_factory, "skills-suggest-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    client.put(
        "/api/vault",
        json={
            "raw_content": (
                "## Acme Cloud\n"
                "- Built Redis caching layer and deployed microservices on Kubernetes and Terraform.\n"
            )
        },
        headers=_csrf_headers(csrf_token),
    )

    resume = _sample_resume()
    resume["skills"] = [
        {"id": "s-1", "label": "Misc", "skills": ["Python", "Docker", "PostgreSQL", "React"]},
    ]

    resp = client.post(
        "/api/vault/suggest-skills",
        json={
            "resume": resume,
            "target_role": "Backend Engineer",
            "job_description": "Seeking Backend Engineer with Python, Redis, Kubernetes, and Rust.",
        },
        headers=_csrf_headers(csrf_token),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["used_vault"] is True
    group_labels = [g["label"] for g in data["suggested_groups"]]
    assert "Languages" in group_labels
    assert "Cloud & DevOps" in group_labels

    suggested_names = {item["skill"] for item in data["vault_skills"]}
    assert "Redis" in suggested_names
    assert "Kubernetes" in suggested_names
    # Rust is only in the JD, not in Resume or Career Vault, so it MUST NOT be fabricated
    assert "Rust" not in suggested_names
    # Python is already listed in resume skills so it MUST NOT be suggested again
    assert "Python" not in suggested_names
    redis_item = next(item for item in data["vault_skills"] if item["skill"] == "Redis")
    assert redis_item["source"] == "vault"
    assert redis_item["jd_match"] is True


def test_vault_metric_scan_and_enrich_routes(client, session_factory):
    unauth_scan = client.post("/api/vault/metric-scan", json={"raw_content": "- Improved database query speed."})
    assert unauth_scan.status_code == 401

    _, session_token, csrf_token = _create_user_with_session(session_factory, "metric-prompter-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    no_csrf = client.post("/api/vault/metric-scan", json={"raw_content": "- Improved database query speed."})
    assert no_csrf.status_code == 403

    vault_notes = (
        "## Acme Cloud (2023-2025)\n"
        "- Improved database query speed across core billing endpoints.\n"
        "- Refactored internal microservices for deployment stability.\n"
        "- Cut p99 search latency by 45% across 2M daily queries.\n"
    )
    client.put("/api/vault", json={"raw_content": vault_notes}, headers=_csrf_headers(csrf_token))

    # Scanning with raw_content=None falls back to the authenticated user's saved Career Vault
    scan_resp = client.post("/api/vault/metric-scan", json={}, headers=_csrf_headers(csrf_token))
    assert scan_resp.status_code == 200
    scan_data = scan_resp.json()
    assert scan_data["total_bullets_scanned"] == 3
    assert scan_data["quantified_count"] == 1
    assert len(scan_data["weak_bullets"]) == 2
    first_weak = scan_data["weak_bullets"][0]
    assert "Improved database query speed" in first_weak["original"]
    assert first_weak["section_title"] == "Acme Cloud (2023-2025)"
    assert len(first_weak["questions"]) == 3
    assert any("latency" in q["question"].lower() or "speed" in q["question"].lower() for q in first_weak["questions"])

    # Enrich the weak bullet with candidate-verified metric answers
    enrich_resp = client.post(
        "/api/vault/metric-enrich",
        json={
            "original_bullet": first_weak["original"],
            "section_title": first_weak["section_title"],
            "answers": [
                {"question": first_weak["questions"][0]["question"], "answer": "42% faster p99 latency"},
                {"question": first_weak["questions"][1]["question"], "answer": "3M daily billing requests"},
            ],
        },
        headers=_csrf_headers(csrf_token),
    )
    assert enrich_resp.status_code == 200
    enrich_data = enrich_resp.json()
    assert "42% faster p99 latency" in enrich_data["enriched"]
    assert "3M daily billing requests" in enrich_data["enriched"]
    assert enrich_data["metrics_incorporated"]
    assert "XYZ" in enrich_data["reason"]









