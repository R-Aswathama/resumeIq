"""Tests for the production www-to-apex canonical-host redirect."""
from fastapi.testclient import TestClient

from app import main


def test_www_redirects_to_apex_and_keeps_path_and_query(monkeypatch):
    monkeypatch.setattr(main, "_is_prod", True)

    with TestClient(main.app) as client:
        response = client.get(
            "/report/example?source=linkedin",
            headers={"host": "www.tryresumeiq.com"},
            follow_redirects=False,
        )

    assert response.status_code == 308
    assert response.headers["location"] == "https://tryresumeiq.com/report/example?source=linkedin"


def test_canonical_host_is_not_redirected(monkeypatch):
    monkeypatch.setattr(main, "_is_prod", True)

    with TestClient(main.app) as client:
        response = client.get("/", headers={"host": "tryresumeiq.com"}, follow_redirects=False)

    assert response.status_code == 200