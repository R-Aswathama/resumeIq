"""A shareable report is retrievable until its TTL, then the link expires (404)."""
import uuid

from fastapi.testclient import TestClient

from app.config import settings
from app.database import SessionLocal
from app.main import app
from app.models import Analysis
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session

client = TestClient(app)

_RESUME = "Jane Doe\nSoftware Engineer\nSkills: Python, Azure, Docker. 5 years experience."
_JD = "Backend Engineer. Requirements: Python, Azure, Kubernetes, distributed systems."


def _new_report_id() -> str:
    with SessionLocal() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(issuer="https://issuer.example.test", subject="expiry-test-user"),
        )
        issued = issue_session(db, user.id)
        db.commit()

    with TestClient(app) as authed_client:
        authed_client.cookies.set(settings.auth_session_cookie_name, issued.session_token)
        files = {"resume": ("resume.txt", _RESUME.encode(), "text/plain")}
        resp = authed_client.post(
            "/api/analyze",
            files=files,
            data={"jd_text": _JD},
            headers={"Origin": "http://testserver", "X-CSRF-Token": issued.csrf_token},
        )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["persisted"] is True

    report_id = uuid.uuid4().hex
    with SessionLocal() as db:
        db.add(
            Analysis(
                id=report_id,
                candidate_name=body["result"]["candidate_name"],
                target_company=body["result"]["target_company"],
                target_role=body["result"]["target_role"],
                overall_match=body["result"]["overall_match"],
                provider=body["provider"],
                result=body["result"],
            )
        )
        db.commit()
    return report_id


def test_report_available_then_expires(monkeypatch):
    report_id = _new_report_id()

    # Fresh report is retrievable.
    assert client.get(f"/api/reports/{report_id}").status_code == 200

    # Past the TTL, the link 404s (cutoff moves into the future).
    monkeypatch.setattr(settings, "report_ttl_hours", -1)
    assert client.get(f"/api/reports/{report_id}").status_code == 404
