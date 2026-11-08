"""Tests for the job parsing endpoint and jd_parser service."""
from __future__ import annotations

import json
from unittest.mock import patch
from fastapi.testclient import TestClient
import pytest

from app.main import app
from app.services import jd_parser
from app.services.jd_parser import JobDescriptionError, parse_job_url, get_jd_text

client = TestClient(app)


def test_parse_job_url_with_jsonld(monkeypatch):
    jsonld = json.dumps({
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": "Principal Distributed Systems Engineer",
        "hiringOrganization": {
            "@type": "Organization",
            "name": "Acme Cloud",
        },
        "description": "Design, build, and maintain mission-critical distributed storage systems with 99.999% availability.",
    })
    html = f"""
    <!DOCTYPE html>
    <html>
      <head>
        <script type="application/ld+json">{jsonld}</script>
      </head>
      <body>
        <div id="content">Client-side shell</div>
      </body>
    </html>
    """.encode("utf-8")

    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    resp = client.post("/api/jobs/parse-url", json={"url": "https://careers.acme.com/jobs/123"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "Principal Distributed Systems Engineer"
    assert data["company"] == "Acme Cloud"
    assert "99.999% availability" in data["description"]
    assert data["source_url"] == "https://careers.acme.com/jobs/123"


def test_parse_job_url_with_html_heuristics(monkeypatch):
    html = b"""
    <!DOCTYPE html>
    <html>
      <head>
        <title>Senior Product Manager at Linear</title>
        <meta property="og:title" content="Senior Product Manager at Linear" />
        <meta property="og:site_name" content="Linear" />
      </head>
      <body>
        <main>
          <h1>Senior Product Manager at Linear</h1>
          <p>Lead the core product team building high-performance issue tracking tools for modern software development teams.</p>
          <p>Requirements include 5+ years of PM experience, deep understanding of developer workflows, and strong product intuition.</p>
        </main>
      </body>
    </html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    resp = client.post("/api/jobs/parse-url", json={"url": "https://linear.app/careers/spm"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "Senior Product Manager"
    assert data["company"] == "Linear"
    assert "developer workflows" in data["description"]


def test_parse_job_url_blocks_internal_ip():
    resp = client.post("/api/jobs/parse-url", json={"url": "http://127.0.0.1:8000/internal-job"})
    assert resp.status_code == 400
    assert "This job link is not allowed" in resp.json()["detail"]


def test_parse_job_url_blocks_aws_metadata_ip():
    resp = client.post("/api/jobs/parse-url", json={"url": "http://169.254.169.254/latest/meta-data"})
    assert resp.status_code == 400
    assert "This job link is not allowed" in resp.json()["detail"]


def test_parse_job_url_rejects_empty_content(monkeypatch):
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: b"<html><body>Short</body></html>")

    resp = client.post("/api/jobs/parse-url", json={"url": "https://careers.example.com/empty"})
    assert resp.status_code == 400
    assert "Couldn't extract a usable job description" in resp.json()["detail"]


def test_parse_job_url_rejects_login_wall(monkeypatch):
    login_html = b"""
    <!DOCTYPE html>
    <html>
      <head><title>Sign In | Workday Careers</title></head>
      <body>
        <main>
          <h1>Sign in to your account</h1>
          <p>Enter your email address and password to view and apply for this position on our careers portal.</p>
          <form>
            <input type="email" name="username" />
            <input type="password" name="password" />
          </form>
        </main>
      </body>
    </html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: login_html)

    resp = client.post("/api/jobs/parse-url", json={"url": "https://company.myworkdayjobs.com/job/123"})
    assert resp.status_code == 400
    assert "requires a login or blocks automated access" in resp.json()["detail"]


def test_parse_job_url_rejects_bot_challenge_gate(monkeypatch):
    challenge_html = b"""
    <!DOCTYPE html>
    <html>
      <head><title>Just a moment...</title></head>
      <body>
        <main>
          <h1>Verify you are human by completing the action below.</h1>
          <p>Checking if the site connection is secure before proceeding to the careers portal.</p>
        </main>
      </body>
    </html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: challenge_html)

    resp = client.post("/api/jobs/parse-url", json={"url": "https://careers.example.com/job/456"})
    assert resp.status_code == 400
    assert "requires a login or blocks automated access" in resp.json()["detail"]


def test_parse_job_url_rejects_login_path_url(monkeypatch):
    html = b"""
    <html><body><main>
      <p>Welcome to our applicant portal.</p>
    </main></body></html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    resp = client.post("/api/jobs/parse-url", json={"url": "https://careers.example.com/authwall/view"})
    assert resp.status_code == 400
    assert "requires a login or blocks automated access" in resp.json()["detail"]


def test_get_jd_text_backward_compatibility(monkeypatch):
    html = b"""
    <html><body><main>
      <h1>Backend Engineer</h1>
      <p>Build scalable REST and GraphQL APIs serving millions of requests per day.</p>
    </main></body></html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = get_jd_text(jd_text=None, jd_url="https://careers.example.com/backend")
    assert "scalable REST and GraphQL APIs" in text
