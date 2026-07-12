"""A shareable report is retrievable until its TTL, then the link expires (404)."""
from fastapi.testclient import TestClient

from app.config import settings
from app.database import Base, engine
from app.main import app

Base.metadata.create_all(bind=engine)
client = TestClient(app)

_RESUME = "Jane Doe\nSoftware Engineer\nSkills: Python, Azure, Docker. 5 years experience."
_JD = "Backend Engineer. Requirements: Python, Azure, Kubernetes, distributed systems."


def _new_report_id() -> str:
    files = {"resume": ("resume.txt", _RESUME.encode(), "text/plain")}
    resp = client.post("/api/analyze", files=files, data={"jd_text": _JD})
    assert resp.status_code == 200, resp.text
    return resp.json()["id"]


def test_report_available_then_expires(monkeypatch):
    report_id = _new_report_id()

    # Fresh report is retrievable.
    assert client.get(f"/api/reports/{report_id}").status_code == 200

    # Past the TTL, the link 404s (cutoff moves into the future).
    monkeypatch.setattr(settings, "report_ttl_hours", -1)
    assert client.get(f"/api/reports/{report_id}").status_code == 404
