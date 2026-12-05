"""Legacy ownerless reports remain private throughout their retention period."""
import uuid

from fastapi.testclient import TestClient

from app.config import settings
from app.database import SessionLocal
from app.main import app
from app.models import Analysis


def test_anonymous_ownerless_report_is_private_before_and_after_expiry(monkeypatch):
    monkeypatch.setattr(settings, "auth_enforcement_mode", "observe")
    report_id = uuid.uuid4().hex
    with SessionLocal() as db:
        db.add(Analysis(id=report_id, user_id=None, result={}))
        db.commit()

    with TestClient(app) as client:
        assert client.get(f"/api/reports/{report_id}").status_code == 404
        monkeypatch.setattr(settings, "report_ttl_hours", -1)
        assert client.get(f"/api/reports/{report_id}").status_code == 404
