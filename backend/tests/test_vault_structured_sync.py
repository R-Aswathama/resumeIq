"""Integration and unit tests for structured Career Vault records and coding platform sync."""
from __future__ import annotations

from collections.abc import Generator
from unittest.mock import AsyncMock

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app import models  # noqa: F401
from app.config import settings
from app.database import Base, get_db
from app.main import app
from app.services import platform_sync, ratelimit
from app.services.auth_sessions import HostedIdentity, get_or_create_user, issue_session
from app.services.ratelimit import SlidingWindowRateLimiter
from app.services.vault_service import compose_vault_context, get_user_vault


@pytest.fixture(autouse=True)
def reset_state(monkeypatch):
    platform_sync.clear_platform_cache()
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
    engine = create_engine(f"sqlite:///{tmp_path / 'vault-structured.db'}")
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


def _auth_user(session_factory, subject: str):
    with session_factory() as db:
        user = get_or_create_user(
            db,
            HostedIdentity(
                issuer="https://issuer.example.test",
                subject=subject,
                email=f"{subject}@example.test",
            ),
        )
        issued = issue_session(db, user.id)
        db.commit()
        return user.id, issued.session_token, issued.csrf_token


def _csrf_headers(token: str) -> dict[str, str]:
    return {"Origin": "http://localhost:5173", "X-CSRF-Token": token}


def test_vault_record_crud_and_context_composition(client, session_factory):
    user_id, session_token, csrf_token = _auth_user(session_factory, "vault-records-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    # Initial GET returns default disconnected platforms and empty records
    init_resp = client.get("/api/vault")
    assert init_resp.status_code == 200
    init_data = init_resp.json()
    assert init_data["records"] == []
    assert set(init_data["platforms"].keys()) == {
        "codeforces",
        "leetcode",
        "atcoder",
        "codechef",
        "hackerrank",
        "hackerearth",
        "gfg",
        "github",
    }
    assert init_data["platforms"]["codeforces"]["connected"] is False

    # Create a hackathon record
    create_resp = client.post(
        "/api/vault/records",
        headers=_csrf_headers(csrf_token),
        json={
            "category": "Hackathons",
            "title": "Smart India Hackathon - Fraud Graph",
            "source": "Hackathon Finalist",
            "metric": "Top 5 / 240 teams",
            "bullet": "Built a real-time transaction anomaly detector using Graph BFS and FastAPI, placing Top 5 out of 240 teams.",
            "tags": ["FastAPI", "Graphs", "PostgreSQL"],
            "in_resume": True,
        },
    )
    assert create_resp.status_code == 201
    created = create_resp.json()
    record_id = created["id"]
    assert created["category"] == "Hackathons"
    assert created["in_resume"] is True

    # Toggle in_resume off via PATCH
    patch_resp = client.patch(
        f"/api/vault/records/{record_id}",
        headers=_csrf_headers(csrf_token),
        json={"in_resume": False, "metric": "Top 5 / 240 teams (36h build)"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["in_resume"] is False
    assert patch_resp.json()["metric"] == "Top 5 / 240 teams (36h build)"

    # Verify compose_vault_context includes structured bullet for AI prompts
    with session_factory() as db:
        vault = get_user_vault(db, user_id)
        composed = compose_vault_context(vault)
        assert created["bullet"] not in compose_vault_context(vault, resume_selected_only=True)
        assert "Smart India Hackathon - Fraud Graph" in composed
        assert "Graph BFS and FastAPI" in composed

    # The builder must honor the selection even when invoked directly.
    generate = client.post(
        "/api/vault/generate-resume",
        headers=_csrf_headers(csrf_token),
        json={"target_role": "Platform Engineer", "job_description": "Build reliable services with Python."},
    )
    assert generate.status_code == 400
    assert "select an achievement" in generate.json()["detail"]

    # Verify Topic Mastery updated from Graph tag
    get_resp = client.get("/api/vault")
    assert get_resp.status_code == 200
    assert get_resp.json()["topic_mastery"]["Graphs & BFS/DFS"] >= 2

    # Delete record
    del_resp = client.delete(f"/api/vault/records/{record_id}", headers=_csrf_headers(csrf_token))
    assert del_resp.status_code == 204

    final_resp = client.get("/api/vault")
    assert final_resp.json()["records"] == []


def test_codeforces_and_leetcode_sync_routes(client, session_factory, monkeypatch):
    _, session_token, csrf_token = _auth_user(session_factory, "vault-sync-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    async def fake_cf(handle: str, **_kwargs):
        return platform_sync.PlatformProfileStats(
            platform="codeforces",
            name="Codeforces",
            handle=handle,
            connected=True,
            status="Synced via Official REST API",
            method="Official Public REST API",
            badge="Free Official API",
            rating=1542,
            max_rating=1618,
            rank="Specialist",
            solved_count=248,
            topic_counts={"Dynamic Programming": 42, "Graphs & BFS/DFS": 36},
        )

    async def fake_lc(handle: str, **_kwargs):
        return platform_sync.PlatformProfileStats(
            platform="leetcode",
            name="LeetCode",
            handle=handle,
            connected=True,
            status="Synced via GraphQL Proxy",
            method="Keyless GraphQL Proxy",
            badge="Free GraphQL Proxy",
            solved_count=372,
            easy=142,
            medium=186,
            hard=44,
            contest_rating=1784,
            topic_counts={"Arrays & Hashing": 148, "Dynamic Programming": 34},
        )

    monkeypatch.setattr("app.services.vault_service.sync_codeforces", fake_cf)
    monkeypatch.setattr("app.services.vault_service.sync_leetcode", fake_lc)

    cf_resp = client.post(
        "/api/vault/platforms/codeforces/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun_cf"},
    )
    assert cf_resp.status_code == 200
    cf_data = cf_resp.json()
    assert cf_data["profile"]["rating"] == 1542
    assert cf_data["dsa_record"]["id"] == "v-dsa-synced"
    assert "Codeforces (1542 Specialist)" in cf_data["dsa_record"]["bullet"]

    lc_resp = client.post(
        "/api/vault/platforms/leetcode/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun_lc"},
    )
    assert lc_resp.status_code == 200
    lc_data = lc_resp.json()
    assert lc_data["topic_mastery"]["Dynamic Programming"] == 76
    assert lc_data["topic_mastery"]["Arrays & Hashing"] == 148
    assert "620+ algorithmic problems" in lc_data["dsa_record"]["bullet"]
    assert "LeetCode (1784 rating, 186 Medium / 44 Hard)" in lc_data["dsa_record"]["bullet"]

    # Disconnect Codeforces keeps LeetCode synced
    disc_resp = client.delete(
        "/api/vault/platforms/codeforces",
        headers=_csrf_headers(csrf_token),
    )
    assert disc_resp.status_code == 200
    disc_data = disc_resp.json()
    assert disc_data["platforms"]["codeforces"]["connected"] is False
    assert disc_data["platforms"]["leetcode"]["connected"] is True
    assert len(disc_data["records"]) == 1
    assert "372+ algorithmic problems" in disc_data["records"][0]["bullet"]


def test_gfg_manual_fallback_and_invalid_handle_rejected(client, session_factory, monkeypatch):
    _, session_token, csrf_token = _auth_user(session_factory, "vault-gfg-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    bad_handle_resp = client.post(
        "/api/vault/platforms/codeforces/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "../evil/path"},
    )
    assert bad_handle_resp.status_code == 400

    # Simulate GFG HTML parse fallback using manual snapshot values
    async def mock_gfg_get(*_args, **_kwargs):
        return httpx.Response(403, text="Forbidden")

    monkeypatch.setattr(httpx.AsyncClient, "get", AsyncMock(side_effect=mock_gfg_get))

    gfg_resp = client.post(
        "/api/vault/platforms/gfg/sync",
        headers=_csrf_headers(csrf_token),
        json={
            "handle": "arjun_codes",
            "manual_solved_count": 215,
            "manual_coding_score": 685,
            "manual_institute_rank": 14,
        },
    )
    assert gfg_resp.status_code == 200
    data = gfg_resp.json()
    assert data["synced_live"] is False
    assert data["profile"]["coding_score"] == 685
    assert data["profile"]["institute_rank"] == 14
    assert data["profile"]["solved_count"] == 215
    assert "Institute Rank #14" in data["dsa_record"]["bullet"]


def test_codechef_live_html_parse_and_manual_fallback(client, session_factory, monkeypatch):
    _, session_token, csrf_token = _auth_user(session_factory, "vault-cc-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    sample_html = """
    <html>
      <body>
        <div class="user-details">
          <span class="rating">5★</span>
          <div class="rating-number">2045</div>
          <small>Highest Rating 2110</small>
        </div>
        <section class="rating-data-section problems-solved">
          <h3>Total Problems Solved: 318</h3>
        </section>
      </body>
    </html>
    """

    async def mock_cc_get(url, **_kwargs):
        return httpx.Response(200, text=sample_html, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx.AsyncClient, "get", AsyncMock(side_effect=mock_cc_get))

    cc_resp = client.post(
        "/api/vault/platforms/codechef/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun_cc"},
    )
    assert cc_resp.status_code == 200
    cc_data = cc_resp.json()
    assert cc_data["synced_live"] is True
    assert cc_data["profile"]["rating"] == 2045
    assert cc_data["profile"]["max_rating"] == 2110
    assert cc_data["profile"]["rank"] == "5★"
    assert cc_data["profile"]["solved_count"] == 318
    assert "CodeChef (5★, 2045 rating)" in cc_data["dsa_record"]["bullet"]


def test_atcoder_hackerrank_and_github_sync_routes(client, session_factory, monkeypatch):
    _, session_token, csrf_token = _auth_user(session_factory, "vault-multi-sync-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    async def mock_multi_get(url, **_kwargs):
        url_str = str(url)
        req = httpx.Request("GET", url_str)
        if "atcoder.jp" in url_str and "history/json" in url_str:
            return httpx.Response(200, json=[{"NewRating": 1450}, {"NewRating": 1820}], request=req)
        if "kenkoooo.com" in url_str:
            return httpx.Response(200, json={"count": 412, "rank": 9200}, request=req)
        if "hackerrank.com/rest/contests/master/hackers/" in url_str:
            return httpx.Response(200, json={"model": {"username": "arjun_hr"}}, request=req)
        if "hackerrank.com/rest/hackers/" in url_str and "/badges" in url_str:
            return httpx.Response(
                200,
                json={
                    "status": True,
                    "models": [
                        {"badge_name": "Python", "stars": 5, "solved": 45},
                        {"badge_name": "Problem Solving", "stars": 6, "solved": 88},
                    ],
                },
                request=req,
            )
        if "hackerearth.com/users/pagelets/arjun_he/coding-data/" in url_str:
            return httpx.Response(
                200,
                text='<div class="coding-data">Competitive Coding HackerEarth Rating 1725 Problems Solved 140</div>',
                request=req,
            )
        if url_str.endswith("api.github.com/users/arjun-gh"):
            return httpx.Response(
                200,
                json={"public_repos": 14, "followers": 32, "html_url": "https://github.com/arjun-gh"},
                request=req,
            )
        if "api.github.com/users/arjun-gh/repos" in url_str:
            return httpx.Response(
                200,
                json=[
                    {
                        "name": "distributed-limiter",
                        "fork": False,
                        "stargazers_count": 48,
                        "forks_count": 9,
                        "language": "Go",
                        "description": "High-throughput Redis sliding-window rate limiter",
                    },
                    {
                        "name": "forked-lib",
                        "fork": True,
                        "stargazers_count": 999,
                        "language": "Rust",
                    },
                ],
                request=req,
            )
        return httpx.Response(404, request=req)

    monkeypatch.setattr(httpx.AsyncClient, "get", AsyncMock(side_effect=mock_multi_get))

    # 1. AtCoder
    ac_resp = client.post(
        "/api/vault/platforms/atcoder/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun_ac"},
    )
    assert ac_resp.status_code == 200
    ac_data = ac_resp.json()
    assert ac_data["profile"]["rating"] == 1820
    assert ac_data["profile"]["rank"] == "Blue"
    assert ac_data["profile"]["solved_count"] == 412
    assert "AtCoder (1820 Blue)" in ac_data["dsa_record"]["bullet"]

    # 2. HackerRank
    hr_resp = client.post(
        "/api/vault/platforms/hackerrank/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun_hr"},
    )
    assert hr_resp.status_code == 200
    hr_data = hr_resp.json()
    assert hr_data["profile"]["rank"] == "6★ Problem Solving"
    assert hr_data["profile"]["solved_count"] == 133
    assert "HackerRank (6★ Problem Solving)" in hr_data["dsa_record"]["bullet"]

    # 2b. HackerEarth (accepts @handle and parses coding-data pagelet)
    he_resp = client.post(
        "/api/vault/platforms/hackerearth/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "@arjun_he"},
    )
    assert he_resp.status_code == 200
    he_data = he_resp.json()
    assert he_data["profile"]["handle"] == "arjun_he"
    assert he_data["profile"]["rating"] == 1725
    assert he_data["profile"]["solved_count"] == 140
    assert "HackerEarth (1725 rating)" in he_data["dsa_record"]["bullet"]

    # 3. GitHub (creates verified portfolio + top non-fork repo Project cards without polluting DSA count)
    gh_resp = client.post(
        "/api/vault/platforms/github/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun-gh"},
    )
    assert gh_resp.status_code == 200
    gh_data = gh_resp.json()
    assert gh_data["profile"]["public_repos"] == 14
    assert gh_data["profile"]["total_stars"] == 48
    assert gh_data["profile"]["top_language"] == "Go"
    synced_titles = [r["title"] for r in gh_data["synced_records"]]
    assert "GitHub Open-Source Portfolio (@arjun-gh)" in synced_titles
    assert "distributed-limiter" in synced_titles
    assert "forked-lib" not in synced_titles

    # Disconnecting GitHub removes v-gh-* project cards while keeping DSA record intact
    disc_gh = client.delete("/api/vault/platforms/github", headers=_csrf_headers(csrf_token))
    assert disc_gh.status_code == 200
    remaining_ids = [r["id"] for r in disc_gh.json()["records"]]
    assert "v-dsa-synced" in remaining_ids
    assert not any(rid.startswith("v-gh-") for rid in remaining_ids)


def test_multi_account_sync_duplicate_guard_and_legacy_migration(client, session_factory, monkeypatch):
    user_id, session_token, csrf_token = _auth_user(session_factory, "vault-multi-accounts-user")
    client.cookies.set(settings.auth_session_cookie_name, session_token)

    # Seed legacy single-account dict format directly in DB to verify seamless migration
    with session_factory() as db:
        vault = models.CareerVault(
            id="legacy-vault-id",
            user_id=user_id,
            raw_content="",
            records_json=[],
            platforms_json={
                "codeforces": {
                    "platform": "codeforces",
                    "name": "Codeforces",
                    "handle": "Aswathama.",
                    "connected": True,
                    "status": "Synced via Official REST API",
                    "method": "Official Public REST API",
                    "badge": "Free Official API",
                    "rating": 1277,
                    "rank": "Pupil",
                    "solved_count": 440,
                }
            },
            topic_mastery_json={},
        )
        db.add(vault)
        db.commit()

    get_legacy = client.get("/api/vault")
    assert get_legacy.status_code == 200
    migrated_accounts = get_legacy.json()["accounts"]
    assert len(migrated_accounts) == 1
    assert migrated_accounts[0]["account_id"] == "codeforces:aswathama."
    assert migrated_accounts[0]["handle"] == "Aswathama."

    async def fake_cf(handle: str, **_kwargs):
        is_alt = handle.lower() == "arjun_alt"
        return platform_sync.PlatformProfileStats(
            platform="codeforces",
            name="Codeforces",
            handle=handle,
            connected=True,
            status="Synced",
            method="Official Public REST API",
            badge="Free Official API",
            rating=1680 if is_alt else 1310,
            rank="Expert" if is_alt else "Pupil",
            solved_count=200 if is_alt else 455,
        )

    async def fake_gh(handle: str, **_kwargs):
        slug = platform_sync._slugify_repo(handle)
        return (
            platform_sync.PlatformProfileStats(
                platform="github",
                name="GitHub",
                handle=handle,
                connected=True,
                status="Synced",
                method="Official GitHub REST API",
                badge="Free Official API",
                solved_count=0,
                public_repos=6,
                total_stars=25,
                top_language="TypeScript",
            ),
            [
                platform_sync.VaultRecord(
                    id=f"v-gh-{slug}-repo-core",
                    category="Projects",
                    title=f"{handle}-core",
                    source=f"GitHub (@{handle})",
                    metric="25★ · TypeScript",
                    bullet=f"Built {handle}-core on GitHub.",
                    tags=["TypeScript", "GitHub"],
                    verified=True,
                    in_resume=False,
                )
            ],
        )

    monkeypatch.setattr("app.services.vault_service.sync_codeforces", fake_cf)
    monkeypatch.setattr("app.services.vault_service.sync_github", fake_gh)

    # Duplicate connect with allow_resync=False returns 409 Conflict
    dup_resp = client.post(
        "/api/vault/platforms/codeforces/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "aswathama.", "allow_resync": False},
    )
    assert dup_resp.status_code == 409

    # Connect a second Codeforces account (same platform, different handle)
    cf2_resp = client.post(
        "/api/vault/platforms/codeforces/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun_alt", "allow_resync": False},
    )
    assert cf2_resp.status_code == 200
    cf2_data = cf2_resp.json()
    assert len(cf2_data["accounts"]) == 2
    # Aggregated DSA record uses max rating (1680 Expert) and summed solved count (440 + 200 = 640)
    assert "640+ algorithmic problems" in cf2_data["dsa_record"]["bullet"]
    assert "Codeforces (1680 Expert)" in cf2_data["dsa_record"]["bullet"]

    # Re-sync first Codeforces account with allow_resync=True updates in place without duplicating
    resync_resp = client.post(
        "/api/vault/platforms/codeforces/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "Aswathama.", "allow_resync": True},
    )
    assert resync_resp.status_code == 200
    assert len(resync_resp.json()["accounts"]) == 2
    assert "655+ algorithmic problems" in resync_resp.json()["dsa_record"]["bullet"]

    # Connect two separate GitHub accounts and verify handle-scoped disconnect
    gh1 = client.post(
        "/api/vault/platforms/github/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun-personal", "allow_resync": False},
    )
    assert gh1.status_code == 200
    gh2 = client.post(
        "/api/vault/platforms/github/sync",
        headers=_csrf_headers(csrf_token),
        json={"handle": "arjun-lab", "allow_resync": False},
    )
    assert gh2.status_code == 200
    assert len(gh2.json()["accounts"]) == 4

    disc_one_gh = client.delete(
        "/api/vault/platforms/github",
        params={"handle": "arjun-personal"},
        headers=_csrf_headers(csrf_token),
    )
    assert disc_one_gh.status_code == 200
    disc_payload = disc_one_gh.json()
    remaining_handles = [a["handle"] for a in disc_payload["accounts"]]
    assert "arjun-personal" not in remaining_handles
    assert "arjun-lab" in remaining_handles
    remaining_record_ids = [r["id"] for r in disc_payload["records"]]
    assert "v-gh-arjun-personal-repo-core" not in remaining_record_ids
    assert "v-gh-arjun-lab-repo-core" in remaining_record_ids



