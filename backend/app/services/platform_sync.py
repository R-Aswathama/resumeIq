"""External coding & engineering platform sync adapters (CF, LC, AtCoder, CC, HackerRank, GFG, GitHub)."""
from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta, timezone
import json
import logging
import re
from typing import Any

from bs4 import BeautifulSoup
import httpx

from app.schemas.vault import PlatformKey, PlatformProfileStats, VaultRecord

logger = logging.getLogger("resumeiq.vault.platforms")

_HANDLE_RE = re.compile(r"^[A-Za-z0-9_.\-]{1,64}$")
_CACHE_TTL = timedelta(hours=6)
_PLATFORM_CACHE: dict[tuple[str, str], tuple[datetime, PlatformProfileStats]] = {}
_GITHUB_REPOS_CACHE: dict[str, tuple[datetime, list[VaultRecord]]] = {}

TOPIC_BUCKETS: tuple[str, ...] = (
    "Arrays & Hashing",
    "Dynamic Programming",
    "Graphs & BFS/DFS",
    "Trees & Tries",
    "Binary Search",
    "System Design",
)

PLATFORM_DEFAULTS: dict[PlatformKey, dict[str, str]] = {
    "codeforces": {
        "name": "Codeforces",
        "method": "Official Public REST API",
        "badge": "Free Official API",
    },
    "leetcode": {
        "name": "LeetCode",
        "method": "Keyless GraphQL Proxy",
        "badge": "Free GraphQL Proxy",
    },
    "atcoder": {
        "name": "AtCoder",
        "method": "Official JSON + Kenkoooo AC API",
        "badge": "Free Public JSON",
    },
    "codechef": {
        "name": "CodeChef",
        "method": "Profile Parser + Manual Fallback",
        "badge": "Free Parser",
    },
    "hackerrank": {
        "name": "HackerRank",
        "method": "Public Badges JSON + Manual Fallback",
        "badge": "Free REST JSON",
    },
    "hackerearth": {
        "name": "HackerEarth",
        "method": "Pagelet Parser + Manual Fallback",
        "badge": "Free Pagelet",
    },
    "gfg": {
        "name": "GeeksforGeeks",
        "method": "Profile Parser + Manual Fallback",
        "badge": "Free Parser",
    },
    "github": {
        "name": "GitHub",
        "method": "Official GitHub REST API",
        "badge": "Free Official API",
    },
}


class PlatformSyncError(Exception):
    """Raised when an external coding platform handle is invalid or unreachable."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.status_code = status_code


def default_platform_profiles() -> dict[str, PlatformProfileStats]:
    """Return baseline disconnected metadata for all supported coding platforms."""
    return {
        key: PlatformProfileStats(
            platform=key,
            name=meta["name"],
            method=meta["method"],
            badge=meta["badge"],
        )
        for key, meta in PLATFORM_DEFAULTS.items()
    }


def validate_platform_handle(handle: str) -> str:
    """Validate handle syntax to prevent URL injection or path traversal."""
    cleaned = handle.strip()
    if not cleaned or not _HANDLE_RE.match(cleaned):
        raise PlatformSyncError(
            "Enter a valid handle using only letters, numbers, underscores, dots, or hyphens.",
            status_code=400,
        )
    return cleaned


def make_account_id(platform: PlatformKey, handle: str) -> str:
    """Build a canonical case-insensitive identifier for a (platform, handle) pair."""
    normalized = handle.strip().lstrip("@") if platform == "hackerearth" else handle.strip()
    return f"{platform}:{normalized.lower()}"


def clear_platform_cache() -> None:
    """Clear in-memory sync cache (used in tests)."""
    _PLATFORM_CACHE.clear()
    _GITHUB_REPOS_CACHE.clear()


def _get_cached(platform: PlatformKey, handle: str) -> PlatformProfileStats | None:
    key = (platform, handle.lower())
    entry = _PLATFORM_CACHE.get(key)
    if not entry:
        return None
    fetched_at, stats = entry
    if datetime.now(timezone.utc) - fetched_at > _CACHE_TTL:
        _PLATFORM_CACHE.pop(key, None)
        return None
    return stats.model_copy(deep=True)


def _set_cached(platform: PlatformKey, handle: str, stats: PlatformProfileStats) -> None:
    _PLATFORM_CACHE[(platform, handle.lower())] = (datetime.now(timezone.utc), stats.model_copy(deep=True))


def _map_tag_to_bucket(tag: str) -> str | None:
    t = tag.strip().lower()
    if any(k in t for k in ("dp", "dynamic programming", "memoization")):
        return "Dynamic Programming"
    if any(k in t for k in ("graph", "dfs", "bfs", "shortest path", "dsu", "union find", "topological", "flow", "dijkstra")):
        return "Graphs & BFS/DFS"
    if any(k in t for k in ("tree", "trie", "bst", "segment", "fenwick", "binary indexed", "heap")):
        return "Trees & Tries"
    if any(k in t for k in ("binary search", "two pointers", "sliding window", "divide and conquer")):
        return "Binary Search"
    if any(k in t for k in ("system design", "design", "concurrency", "database", "distributed", "cache")):
        return "System Design"
    if any(k in t for k in ("array", "hash", "string", "implementation", "greedy", "sorting", "prefix", "matrix", "stack", "queue")):
        return "Arrays & Hashing"
    return None


def _title_rank(rank: str | None) -> str | None:
    if not rank:
        return None
    return " ".join(part.capitalize() for part in str(rank).strip().split())


async def sync_codeforces(handle: str, *, client: httpx.AsyncClient | None = None) -> PlatformProfileStats:
    """Fetch public profile and accepted submission stats from the official Codeforces API."""
    cleaned = validate_platform_handle(handle)
    cached = _get_cached("codeforces", cleaned)
    if cached is not None:
        return cached

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=False)
    try:
        info_resp = await http.get(
            "https://codeforces.com/api/user.info",
            params={"handles": cleaned},
            headers={"Accept": "application/json"},
        )
        if info_resp.status_code == 400:
            raise PlatformSyncError(f"Codeforces handle '{cleaned}' was not found.", status_code=404)
        if info_resp.status_code >= 400:
            raise PlatformSyncError("Codeforces API is temporarily unavailable. Try again shortly.", status_code=502)
        info_payload = info_resp.json()
        if info_payload.get("status") != "OK" or not info_payload.get("result"):
            comment = str(info_payload.get("comment") or "Handle not found on Codeforces.")
            raise PlatformSyncError(comment, status_code=404)

        user = info_payload["result"][0]
        solved_problems: set[tuple[Any, Any]] = set()
        topic_counts: dict[str, int] = {bucket: 0 for bucket in TOPIC_BUCKETS}

        try:
            status_resp = await http.get(
                "https://codeforces.com/api/user.status",
                params={"handle": cleaned, "from": 1, "count": 1000},
                headers={"Accept": "application/json"},
            )
            if status_resp.status_code == 200:
                status_payload = status_resp.json()
                if status_payload.get("status") == "OK":
                    for sub in status_payload.get("result", []):
                        if sub.get("verdict") != "OK":
                            continue
                        prob = sub.get("problem") or {}
                        prob_key = (prob.get("contestId"), prob.get("index"), prob.get("name"))
                        if prob_key in solved_problems:
                            continue
                        solved_problems.add(prob_key)
                        seen_buckets: set[str] = set()
                        for tag in prob.get("tags") or []:
                            bucket = _map_tag_to_bucket(str(tag))
                            if bucket and bucket not in seen_buckets:
                                topic_counts[bucket] += 1
                                seen_buckets.add(bucket)
        except httpx.HTTPError:
            logger.info("Codeforces submission history fetch skipped for rate limit or timeout")

        now = datetime.now(timezone.utc)
        rating_val = int(user["rating"]) if isinstance(user.get("rating"), (int, float)) else None
        max_rating_val = int(user["maxRating"]) if isinstance(user.get("maxRating"), (int, float)) else rating_val

        stats = PlatformProfileStats(
            platform="codeforces",
            name=PLATFORM_DEFAULTS["codeforces"]["name"],
            handle=cleaned,
            connected=True,
            status="Synced via Official REST API",
            method=PLATFORM_DEFAULTS["codeforces"]["method"],
            badge=PLATFORM_DEFAULTS["codeforces"]["badge"],
            last_synced_at=now,
            rating=rating_val,
            max_rating=max_rating_val,
            rank=_title_rank(user.get("rank")) or ("Unrated" if rating_val is None else "Rated"),
            solved_count=len(solved_problems),
            profile_url=f"https://codeforces.com/profile/{cleaned}",
            topic_counts={k: v for k, v in topic_counts.items() if v > 0},
        )
        _set_cached("codeforces", cleaned, stats)
        return stats
    except PlatformSyncError:
        raise
    except httpx.TimeoutException as exc:
        raise PlatformSyncError("Codeforces took too long to respond. Try syncing again shortly.", status_code=504) from exc
    except httpx.HTTPError as exc:
        raise PlatformSyncError("Could not reach Codeforces right now.", status_code=502) from exc
    finally:
        if owns_client:
            await http.aclose()


_LEETCODE_QUERY = """
query userVaultProfile($username: String!) {
  matchedUser(username: $username) {
    username
    submitStatsGlobal {
      acSubmissionNum {
        difficulty
        count
      }
    }
    tagProblemCounts {
      advanced { tagName problemsSolved }
      intermediate { tagName problemsSolved }
      fundamental { tagName problemsSolved }
    }
  }
  userContestRanking(username: $username) {
    rating
  }
}
"""


async def sync_leetcode(handle: str, *, client: httpx.AsyncClient | None = None) -> PlatformProfileStats:
    """Fetch public LeetCode problem counts, contest rating, and topic breakdown via GraphQL."""
    cleaned = validate_platform_handle(handle)
    cached = _get_cached("leetcode", cleaned)
    if cached is not None:
        return cached

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=False)
    try:
        resp = await http.post(
            "https://leetcode.com/graphql/",
            json={"query": _LEETCODE_QUERY, "variables": {"username": cleaned}},
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "Referer": f"https://leetcode.com/u/{cleaned}/",
                "User-Agent": "TryResumeIQ-VaultSync/1.0",
            },
        )
        if resp.status_code >= 400:
            raise PlatformSyncError("LeetCode GraphQL endpoint is temporarily unavailable.", status_code=502)
        payload = resp.json()
        data = payload.get("data") or {}
        matched = data.get("matchedUser")
        if not matched:
            raise PlatformSyncError(f"LeetCode username '{cleaned}' was not found.", status_code=404)

        ac_list = (matched.get("submitStatsGlobal") or {}).get("acSubmissionNum") or []
        counts: dict[str, int] = {}
        for item in ac_list:
            diff = str(item.get("difficulty") or "").lower()
            try:
                counts[diff] = int(item.get("count") or 0)
            except (TypeError, ValueError):
                continue

        easy = counts.get("easy", 0)
        medium = counts.get("medium", 0)
        hard = counts.get("hard", 0)
        total = counts.get("all", easy + medium + hard)

        contest_raw = (data.get("userContestRanking") or {}).get("rating")
        contest_rating = int(round(float(contest_raw))) if isinstance(contest_raw, (int, float)) else None

        topic_counts: dict[str, int] = {bucket: 0 for bucket in TOPIC_BUCKETS}
        tag_groups = matched.get("tagProblemCounts") or {}
        for group_name in ("fundamental", "intermediate", "advanced"):
            for tag_entry in tag_groups.get(group_name) or []:
                bucket = _map_tag_to_bucket(str(tag_entry.get("tagName") or ""))
                if not bucket:
                    continue
                try:
                    solved = int(tag_entry.get("problemsSolved") or 0)
                except (TypeError, ValueError):
                    solved = 0
                topic_counts[bucket] = max(topic_counts[bucket], solved)

        now = datetime.now(timezone.utc)
        stats = PlatformProfileStats(
            platform="leetcode",
            name=PLATFORM_DEFAULTS["leetcode"]["name"],
            handle=cleaned,
            connected=True,
            status="Synced via GraphQL Proxy",
            method=PLATFORM_DEFAULTS["leetcode"]["method"],
            badge=PLATFORM_DEFAULTS["leetcode"]["badge"],
            last_synced_at=now,
            solved_count=total,
            easy=easy,
            medium=medium,
            hard=hard,
            contest_rating=contest_rating,
            profile_url=f"https://leetcode.com/u/{cleaned}/",
            topic_counts={k: v for k, v in topic_counts.items() if v > 0},
        )
        _set_cached("leetcode", cleaned, stats)
        return stats
    except PlatformSyncError:
        raise
    except httpx.TimeoutException as exc:
        raise PlatformSyncError("LeetCode took too long to respond. Try syncing again shortly.", status_code=504) from exc
    except httpx.HTTPError as exc:
        raise PlatformSyncError("Could not reach LeetCode right now.", status_code=502) from exc
    finally:
        if owns_client:
            await http.aclose()


def _atcoder_color_from_rating(rating: int | None) -> str:
    if rating is None or rating <= 0:
        return "Unrated"
    if rating < 400:
        return "Gray"
    if rating < 800:
        return "Brown"
    if rating < 1200:
        return "Green"
    if rating < 1600:
        return "Cyan"
    if rating < 2000:
        return "Blue"
    if rating < 2400:
        return "Yellow"
    if rating < 2800:
        return "Orange"
    return "Red"


async def sync_atcoder(handle: str, *, client: httpx.AsyncClient | None = None) -> PlatformProfileStats:
    """Fetch public AtCoder contest rating history and Kenkoooo accepted problem count."""
    cleaned = validate_platform_handle(handle)
    cached = _get_cached("atcoder", cleaned)
    if cached is not None:
        return cached

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
    headers = {
        "Accept": "application/json",
        "User-Agent": "TryResumeIQ-VaultSync/1.0",
    }
    try:
        hist_resp = await http.get(
            f"https://atcoder.jp/users/{cleaned}/history/json",
            headers=headers,
        )
        if hist_resp.status_code == 404:
            raise PlatformSyncError(f"AtCoder username '{cleaned}' was not found.", status_code=404)
        if hist_resp.status_code >= 400:
            raise PlatformSyncError("AtCoder is temporarily unavailable. Try syncing again shortly.", status_code=502)

        history = hist_resp.json() if hist_resp.text.strip() else []
        if not isinstance(history, list):
            history = []

        if not history:
            profile_check = await http.get(
                f"https://atcoder.jp/users/{cleaned}",
                headers={"User-Agent": "Mozilla/5.0 Chrome/124.0.0.0"},
            )
            if profile_check.status_code == 404:
                raise PlatformSyncError(f"AtCoder username '{cleaned}' was not found.", status_code=404)

        ratings = [
            int(entry["NewRating"])
            for entry in history
            if isinstance(entry, dict) and isinstance(entry.get("NewRating"), (int, float))
        ]
        current_rating = ratings[-1] if ratings else None
        max_rating = max(ratings) if ratings else None

        solved_count = 0
        try:
            ac_resp = await http.get(
                "https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_rank",
                params={"user": cleaned},
                headers={"Accept-Encoding": "gzip", **headers},
            )
            if ac_resp.status_code == 200:
                ac_data = ac_resp.json()
                if isinstance(ac_data, dict) and isinstance(ac_data.get("count"), (int, float)):
                    solved_count = int(ac_data["count"])
        except httpx.HTTPError:
            logger.info("Kenkoooo AtCoder AC count skipped due to timeout or network error")

        now = datetime.now(timezone.utc)
        stats = PlatformProfileStats(
            platform="atcoder",
            name=PLATFORM_DEFAULTS["atcoder"]["name"],
            handle=cleaned,
            connected=True,
            status="Synced via AtCoder + Kenkoooo JSON",
            method=PLATFORM_DEFAULTS["atcoder"]["method"],
            badge=PLATFORM_DEFAULTS["atcoder"]["badge"],
            last_synced_at=now,
            rating=current_rating,
            max_rating=max_rating,
            rank=_atcoder_color_from_rating(current_rating),
            solved_count=solved_count,
            profile_url=f"https://atcoder.jp/users/{cleaned}",
        )
        _set_cached("atcoder", cleaned, stats)
        return stats
    except PlatformSyncError:
        raise
    except httpx.TimeoutException as exc:
        raise PlatformSyncError("AtCoder took too long to respond. Try syncing again shortly.", status_code=504) from exc
    except httpx.HTTPError as exc:
        raise PlatformSyncError("Could not reach AtCoder right now.", status_code=502) from exc
    finally:
        if owns_client:
            await http.aclose()


async def sync_hackerrank(
    handle: str,
    *,
    manual_solved_count: int | None = None,
    manual_stars: str | None = None,
    client: httpx.AsyncClient | None = None,
) -> tuple[PlatformProfileStats, bool, str | None]:
    """Fetch public HackerRank badges and solved challenges with manual snapshot fallback."""
    cleaned = validate_platform_handle(handle)
    clean_manual_stars = manual_stars.strip() if manual_stars and manual_stars.strip() else None
    has_manual = manual_solved_count is not None or clean_manual_stars is not None

    if not has_manual:
        cached = _get_cached("hackerrank", cleaned)
        if cached is not None:
            return cached, True, None

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
    headers = {
        "Accept": "application/json",
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        ),
    }

    live_found = False
    scrape_warning: str | None = None
    best_rank_label: str | None = None
    badges_summary: str | None = None
    live_solved = 0

    try:
        prof_resp = await http.get(
            f"https://www.hackerrank.com/rest/contests/master/hackers/{cleaned}/profile",
            headers=headers,
        )
        if prof_resp.status_code == 404:
            if not has_manual:
                raise PlatformSyncError(f"HackerRank username '{cleaned}' was not found.", status_code=404)
            scrape_warning = "HackerRank profile was not found live; saved your manual snapshot instead."
        elif prof_resp.status_code >= 400:
            scrape_warning = "HackerRank blocked automated fetch; enter your badge and solved count manually."
        else:
            live_found = True
            badges_resp = await http.get(
                f"https://www.hackerrank.com/rest/hackers/{cleaned}/badges",
                headers=headers,
            )
            if badges_resp.status_code == 200:
                models = (badges_resp.json() or {}).get("models") or []
                valid_badges: list[tuple[int, int, str, int]] = []
                for b in models:
                    if not isinstance(b, dict):
                        continue
                    stars = int(b.get("stars") or 0)
                    solved = int(b.get("solved") or 0)
                    name = str(b.get("badge_name") or "").strip()
                    live_solved += max(0, solved)
                    if stars > 0 and name:
                        priority = 1 if name.lower() in {"problem solving", "algorithms", "data structures"} else 0
                        valid_badges.append((priority, stars, name, solved))

                valid_badges.sort(key=lambda item: (item[0], item[1], item[3]), reverse=True)
                if valid_badges:
                    _, top_stars, top_name, _ = valid_badges[0]
                    best_rank_label = f"{top_stars}★ {top_name}"
                    badges_summary = " · ".join(f"{s}★ {n}" for _, s, n, _ in valid_badges[:3])
                else:
                    best_rank_label = "Verified"
                    badges_summary = "0 badges earned"
    except PlatformSyncError:
        raise
    except httpx.HTTPError:
        scrape_warning = "Could not reach HackerRank live; enter your stats manually to save them."
    finally:
        if owns_client:
            await http.aclose()

    if not live_found and not has_manual:
        raise PlatformSyncError(
            scrape_warning
            or "Could not fetch HackerRank badges right now. Use Manual entry to save your badge stars and solved count.",
            status_code=502,
        )

    now = datetime.now(timezone.utc)
    final_solved = manual_solved_count if manual_solved_count is not None else live_solved
    final_rank = clean_manual_stars or best_rank_label or "Verified"
    synced_live = live_found and not has_manual

    stats = PlatformProfileStats(
        platform="hackerrank",
        name=PLATFORM_DEFAULTS["hackerrank"]["name"],
        handle=cleaned,
        connected=True,
        status="Synced via Public REST JSON" if synced_live else "Synced (Manual Snapshot)",
        method=PLATFORM_DEFAULTS["hackerrank"]["method"],
        badge=PLATFORM_DEFAULTS["hackerrank"]["badge"],
        last_synced_at=now,
        rank=final_rank,
        solved_count=final_solved,
        badges_summary=badges_summary or (final_rank if has_manual else None),
        profile_url=f"https://www.hackerrank.com/profile/{cleaned}",
    )
    if synced_live:
        _set_cached("hackerrank", cleaned, stats)
    return stats, synced_live, scrape_warning if not synced_live else None


def _extract_hackerearth_stats_from_html(html: str) -> dict[str, Any]:
    """Parse HackerEarth problems solved, contest rating, and points from the coding-data pagelet."""
    soup = BeautifulSoup(html, "html.parser")
    text = " ".join(soup.get_text(" ").split())
    result: dict[str, Any] = {
        "rating": None,
        "solved_count": None,
        "points": None,
    }

    solved_match = re.search(r"Problems?\s+Solved\s*[:\-]?\s*(\d{1,6})", text, re.IGNORECASE)
    if solved_match:
        result["solved_count"] = int(solved_match.group(1))

    rating_match = re.search(r"(?:Contest\s+)?Rating\s*[:\-]?\s*(\d{3,5})", text, re.IGNORECASE)
    if rating_match:
        result["rating"] = int(rating_match.group(1))

    points_match = re.search(r"Points?\s*[:\-]?\s*(\d{1,7})", text, re.IGNORECASE)
    if points_match:
        result["points"] = int(points_match.group(1))

    return result


async def sync_hackerearth(
    handle: str,
    *,
    manual_rating: int | None = None,
    manual_solved_count: int | None = None,
    manual_stars: str | None = None,
    client: httpx.AsyncClient | None = None,
) -> tuple[PlatformProfileStats, bool, str | None]:
    """Fetch public HackerEarth coding-data pagelet stats with manual snapshot fallback."""
    normalized = handle.strip().lstrip("@")
    cleaned = validate_platform_handle(normalized)
    clean_manual_rank = manual_stars.strip() if manual_stars and manual_stars.strip() else None
    has_manual = any(v is not None for v in (manual_rating, manual_solved_count, clean_manual_rank))

    if not has_manual:
        cached = _get_cached("hackerearth", cleaned)
        if cached is not None:
            return cached, True, None

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
    parsed: dict[str, Any] = {}
    scrape_warning: str | None = None
    live_found = False

    try:
        resp = await http.get(
            f"https://www.hackerearth.com/users/pagelets/{cleaned}/coding-data/",
            headers={
                "Accept": "text/html,application/xhtml+xml",
                "User-Agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                ),
            },
        )
        if resp.status_code == 404:
            if not has_manual:
                raise PlatformSyncError(f"HackerEarth handle '@{cleaned}' was not found.", status_code=404)
            scrape_warning = "HackerEarth profile was not found live; saved your manual snapshot instead."
        elif resp.status_code >= 400:
            scrape_warning = "HackerEarth blocked automated fetch; enter your stats manually to save them."
        else:
            parsed = _extract_hackerearth_stats_from_html(resp.text)
            live_found = (
                parsed.get("solved_count") is not None
                or parsed.get("rating") is not None
                or "competitive coding" in resp.text.lower()
            )
    except PlatformSyncError:
        raise
    except httpx.HTTPError:
        scrape_warning = "Could not reach HackerEarth live; enter your stats manually to save them."
    finally:
        if owns_client:
            await http.aclose()

    if not live_found and not has_manual:
        raise PlatformSyncError(
            scrape_warning
            or "Could not parse HackerEarth coding stats. Use Manual entry to save your rating and solved count.",
            status_code=502,
        )

    now = datetime.now(timezone.utc)
    rating_val = manual_rating if manual_rating is not None else parsed.get("rating")
    solved_val = manual_solved_count if manual_solved_count is not None else (parsed.get("solved_count") or 0)
    rank_val = clean_manual_rank or ("Rated" if rating_val else "Active")
    synced_live = live_found and not has_manual

    stats = PlatformProfileStats(
        platform="hackerearth",
        name=PLATFORM_DEFAULTS["hackerearth"]["name"],
        handle=cleaned,
        connected=True,
        status="Synced via Coding Pagelet" if synced_live else "Synced (Manual Snapshot)",
        method=PLATFORM_DEFAULTS["hackerearth"]["method"],
        badge=PLATFORM_DEFAULTS["hackerearth"]["badge"],
        last_synced_at=now,
        rating=rating_val,
        max_rating=rating_val,
        rank=rank_val,
        solved_count=solved_val,
        coding_score=parsed.get("points"),
        profile_url=f"https://www.hackerearth.com/@{cleaned}",
    )
    if synced_live:
        _set_cached("hackerearth", cleaned, stats)
    return stats, synced_live, scrape_warning if not synced_live else None


def _slugify_repo(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug[:36] or "repo"


async def sync_github(
    handle: str,
    *,
    client: httpx.AsyncClient | None = None,
) -> tuple[PlatformProfileStats, list[VaultRecord]]:
    """Fetch public GitHub profile and top original repositories via the official REST API."""
    cleaned = validate_platform_handle(handle)
    cached_profile = _get_cached("github", cleaned)
    cached_repos_entry = _GITHUB_REPOS_CACHE.get(cleaned.lower())
    if cached_profile is not None and cached_repos_entry is not None:
        fetched_at, cached_records = cached_repos_entry
        if datetime.now(timezone.utc) - fetched_at <= _CACHE_TTL:
            return cached_profile, [r.model_copy(deep=True) for r in cached_records]

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "TryResumeIQ-VaultSync/1.0",
    }
    try:
        user_resp = await http.get(f"https://api.github.com/users/{cleaned}", headers=headers)
        if user_resp.status_code == 404:
            raise PlatformSyncError(f"GitHub username '{cleaned}' was not found.", status_code=404)
        if user_resp.status_code == 403:
            raise PlatformSyncError("GitHub API rate limit reached. Try syncing again in a few minutes.", status_code=429)
        if user_resp.status_code >= 400:
            raise PlatformSyncError("GitHub API is temporarily unavailable.", status_code=502)

        user_data = user_resp.json()
        public_repos = int(user_data.get("public_repos") or 0)
        followers = int(user_data.get("followers") or 0)

        repos_resp = await http.get(
            f"https://api.github.com/users/{cleaned}/repos",
            params={"per_page": 30, "sort": "updated", "type": "owner"},
            headers=headers,
        )
        raw_repos = repos_resp.json() if repos_resp.status_code == 200 and isinstance(repos_resp.json(), list) else []
        original_repos = [r for r in raw_repos if isinstance(r, dict) and not r.get("fork")]

        total_stars = sum(int(r.get("stargazers_count") or 0) for r in original_repos)
        lang_counts = Counter(
            str(r["language"]).strip()
            for r in original_repos
            if r.get("language") and str(r["language"]).strip()
        )
        top_languages = [lang for lang, _ in lang_counts.most_common(4)]
        top_language = top_languages[0] if top_languages else None

        now = datetime.now(timezone.utc)
        handle_slug = _slugify_repo(cleaned)
        stats = PlatformProfileStats(
            account_id=make_account_id("github", cleaned),
            platform="github",
            name=PLATFORM_DEFAULTS["github"]["name"],
            handle=cleaned,
            connected=True,
            status="Synced",
            method=PLATFORM_DEFAULTS["github"]["method"],
            badge=PLATFORM_DEFAULTS["github"]["badge"],
            last_synced_at=now,
            public_repos=public_repos,
            total_stars=total_stars,
            followers=followers,
            top_language=top_language,
            profile_url=str(user_data.get("html_url") or f"https://github.com/{cleaned}"),
        )

        records: list[VaultRecord] = []
        if public_repos > 0:
            lang_clause = f" using {', '.join(top_languages[:3])}" if top_languages else ""
            star_clause = f" earning {total_stars} GitHub stars" if total_stars > 0 else ""
            portfolio_metrics = [f"{public_repos} public repos"]
            if total_stars > 0:
                portfolio_metrics.append(f"{total_stars}★ total")
            if top_language:
                portfolio_metrics.append(top_language)
            records.append(
                VaultRecord(
                    id=f"v-gh-{handle_slug}-portfolio",
                    category="Projects",
                    title=f"GitHub Open-Source Portfolio (@{cleaned})",
                    source=f"GitHub (@{cleaned})",
                    metric=" · ".join(portfolio_metrics),
                    bullet=(
                        f"Built and maintained {public_repos} public software repositories on GitHub (@{cleaned})"
                        f"{lang_clause}{star_clause}."
                    ),
                    tags=(top_languages[:3] + ["GitHub", "Open Source"])[:6],
                    verified=True,
                    in_resume=True,
                    created_at=now,
                )
            )

        ranked_repos = sorted(
            original_repos,
            key=lambda r: (
                int(r.get("stargazers_count") or 0),
                1 if (r.get("description") or "").strip() else 0,
            ),
            reverse=True,
        )
        for repo in ranked_repos[:2]:
            repo_name = str(repo.get("name") or "").strip()
            if not repo_name:
                continue
            desc = str(repo.get("description") or "").strip().rstrip(".")
            lang = str(repo.get("language") or "").strip()
            stars = int(repo.get("stargazers_count") or 0)
            forks = int(repo.get("forks_count") or 0)
            metric_bits: list[str] = []
            if stars > 0:
                metric_bits.append(f"{stars}★")
            if forks > 0:
                metric_bits.append(f"{forks} forks")
            if lang:
                metric_bits.append(lang)
            bullet_body = desc if desc else f"Developed {repo_name} open-source repository"
            lang_suffix = f" ({lang})" if lang and lang.lower() not in bullet_body.lower() else ""
            star_suffix = f", earning {stars} stars on GitHub" if stars > 0 else " on GitHub"
            records.append(
                VaultRecord(
                    id=f"v-gh-{handle_slug}-repo-{_slugify_repo(repo_name)}",
                    category="Projects",
                    title=repo_name,
                    source=f"GitHub (@{cleaned})",
                    metric=" · ".join(metric_bits) if metric_bits else "Public Repo",
                    bullet=f"{bullet_body}{lang_suffix}{star_suffix}.",
                    tags=[t for t in [lang, "GitHub", "Projects"] if t][:5],
                    verified=True,
                    in_resume=False,
                    created_at=now,
                )
            )

        _set_cached("github", cleaned, stats)
        _GITHUB_REPOS_CACHE[cleaned.lower()] = (now, [r.model_copy(deep=True) for r in records])
        return stats, records
    except PlatformSyncError:
        raise
    except httpx.TimeoutException as exc:
        raise PlatformSyncError("GitHub took too long to respond. Try syncing again shortly.", status_code=504) from exc
    except httpx.HTTPError as exc:
        raise PlatformSyncError("Could not reach GitHub right now.", status_code=502) from exc
    finally:
        if owns_client:
            await http.aclose()


def _codechef_stars_from_rating(rating: int | None) -> str | None:
    if rating is None or rating <= 0:
        return None
    if rating < 1400:
        return "1★"
    if rating < 1600:
        return "2★"
    if rating < 1800:
        return "3★"
    if rating < 2000:
        return "4★"
    if rating < 2200:
        return "5★"
    if rating < 2500:
        return "6★"
    return "7★"


def _extract_codechef_stats_from_html(html: str) -> dict[str, Any]:
    """Parse CodeChef rating, highest rating, star tier, and total problems solved from HTML."""
    soup = BeautifulSoup(html, "html.parser")
    result: dict[str, Any] = {
        "rating": None,
        "max_rating": None,
        "stars": None,
        "solved_count": None,
    }

    for node in soup.select(".rating-number"):
        raw_text = node.get_text(" ", strip=True)
        digits = re.match(r"(\d{3,5})", raw_text)
        if digits:
            result["rating"] = int(digits.group(1))
            break

    for node in soup.select(".rating, .rating-star"):
        star_match = re.search(r"([1-7])\s*★", node.get_text(" ", strip=True))
        if star_match:
            result["stars"] = f"{star_match.group(1)}★"
            break

    text = " ".join(soup.get_text(" ").split())
    if result["stars"] is None:
        star_match = re.search(r"([1-7])\s*★", text)
        if star_match:
            result["stars"] = f"{star_match.group(1)}★"

    max_match = re.search(r"Highest Rating\s*[:\-]?\s*(\d{3,5})", text, re.IGNORECASE)
    if max_match:
        max_val = int(max_match.group(1))
        if max_val > 0:
            result["max_rating"] = max_val

    solved_match = re.search(r"Total Problems? Solved\s*:\s*(\d{1,6})", text, re.IGNORECASE)
    if not solved_match:
        solved_match = re.search(r"Fully Solved\s*\((\d{1,6})\)", text, re.IGNORECASE)
    if solved_match:
        result["solved_count"] = int(solved_match.group(1))

    if result["stars"] is None and isinstance(result["rating"], int):
        result["stars"] = _codechef_stars_from_rating(result["rating"])

    return result


async def sync_codechef(
    handle: str,
    *,
    manual_rating: int | None = None,
    manual_solved_count: int | None = None,
    manual_stars: str | None = None,
    client: httpx.AsyncClient | None = None,
) -> tuple[PlatformProfileStats, bool, str | None]:
    """Fetch public CodeChef profile stats with clean manual fallback support."""
    cleaned = validate_platform_handle(handle)
    clean_manual_stars = manual_stars.strip() if manual_stars and manual_stars.strip() else None
    has_manual = any(v is not None for v in (manual_rating, manual_solved_count, clean_manual_stars))

    if not has_manual:
        cached = _get_cached("codechef", cleaned)
        if cached is not None:
            return cached, True, None

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
    parsed: dict[str, Any] = {}
    scrape_warning: str | None = None

    try:
        resp = await http.get(
            f"https://www.codechef.com/users/{cleaned}",
            headers={
                "Accept": "text/html,application/xhtml+xml",
                "User-Agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
                ),
            },
        )
        final_path = str(resp.url.path or "").rstrip("/").lower()
        redirected_away = final_path and not final_path.endswith(f"/users/{cleaned.lower()}")
        if resp.status_code == 404 or redirected_away:
            if not has_manual:
                raise PlatformSyncError(f"CodeChef handle '{cleaned}' was not found.", status_code=404)
            scrape_warning = "CodeChef profile was not found live; saved your manual snapshot instead."
        elif resp.status_code >= 400:
            scrape_warning = "CodeChef blocked automated parsing; enter your stats manually to save them."
        else:
            parsed = _extract_codechef_stats_from_html(resp.text)
    except PlatformSyncError:
        raise
    except httpx.HTTPError:
        scrape_warning = "Could not reach CodeChef live; enter your stats manually to save them."
    finally:
        if owns_client:
            await http.aclose()

    live_found = parsed.get("rating") is not None or parsed.get("solved_count") is not None
    if not live_found and not has_manual:
        raise PlatformSyncError(
            scrape_warning
            or "CodeChef hid or changed its profile layout. Use Manual entry to save your rating and solved count.",
            status_code=502,
        )

    now = datetime.now(timezone.utc)
    rating_val = manual_rating if manual_rating is not None else parsed.get("rating")
    solved_val = manual_solved_count if manual_solved_count is not None else (parsed.get("solved_count") or 0)
    stars_val = (
        clean_manual_stars
        or parsed.get("stars")
        or _codechef_stars_from_rating(rating_val)
        or ("Rated" if rating_val else "Unrated")
    )
    if isinstance(stars_val, str) and stars_val.isdigit():
        stars_val = f"{stars_val}★"

    synced_live = live_found and not has_manual
    stats = PlatformProfileStats(
        platform="codechef",
        name=PLATFORM_DEFAULTS["codechef"]["name"],
        handle=cleaned,
        connected=True,
        status="Synced via HTML Parser" if synced_live else "Synced (Manual Snapshot)",
        method=PLATFORM_DEFAULTS["codechef"]["method"],
        badge=PLATFORM_DEFAULTS["codechef"]["badge"],
        last_synced_at=now,
        rating=rating_val,
        max_rating=parsed.get("max_rating") or rating_val,
        rank=stars_val,
        solved_count=solved_val,
        profile_url=f"https://www.codechef.com/users/{cleaned}",
    )
    if synced_live:
        _set_cached("codechef", cleaned, stats)
    return stats, synced_live, scrape_warning if not synced_live else None


def _extract_gfg_stats_from_html(html: str) -> dict[str, int | None]:
    """Parse GeeksforGeeks profile metrics from Next.js JSON payload or rendered HTML."""
    soup = BeautifulSoup(html, "html.parser")
    result: dict[str, int | None] = {
        "coding_score": None,
        "solved_count": None,
        "institute_rank": None,
        "streak_days": None,
    }

    next_data_script = soup.find("script", id="__NEXT_DATA__")
    if next_data_script and next_data_script.string:
        try:
            next_data = json.loads(next_data_script.string)
            props = (next_data.get("props") or {}).get("pageProps") or {}
            user_info = props.get("userInfo") or props.get("userData") or {}
            if isinstance(user_info, dict):
                score = user_info.get("score") or user_info.get("coding_score")
                solved = user_info.get("total_problems_solved") or user_info.get("problemsSolved")
                rank = user_info.get("institute_rank") or user_info.get("instituteRank")
                streak = user_info.get("pod_solved_current_streak") or user_info.get("currentStreak")
                if score is not None:
                    result["coding_score"] = int(score)
                if solved is not None:
                    result["solved_count"] = int(solved)
                if rank is not None and str(rank).isdigit():
                    result["institute_rank"] = int(rank)
                if streak is not None and str(streak).isdigit():
                    result["streak_days"] = int(streak)
        except (ValueError, TypeError):
            pass

    if result["coding_score"] is None or result["solved_count"] is None:
        text = " ".join(soup.get_text(" ").split())
        score_match = re.search(r"Coding Score\s*[:\-]?\s*(\d{1,6})", text, re.IGNORECASE)
        solved_match = re.search(r"Problems? Solved\s*[:\-]?\s*(\d{1,6})", text, re.IGNORECASE)
        rank_match = re.search(r"Institute Rank\s*[:\-]?\s*#?(\d{1,6})", text, re.IGNORECASE)
        if score_match and result["coding_score"] is None:
            result["coding_score"] = int(score_match.group(1))
        if solved_match and result["solved_count"] is None:
            result["solved_count"] = int(solved_match.group(1))
        if rank_match and result["institute_rank"] is None:
            result["institute_rank"] = int(rank_match.group(1))

    return result


async def sync_gfg(
    handle: str,
    *,
    manual_solved_count: int | None = None,
    manual_coding_score: int | None = None,
    manual_institute_rank: int | None = None,
    client: httpx.AsyncClient | None = None,
) -> tuple[PlatformProfileStats, bool, str | None]:
    """Fetch public GeeksforGeeks profile stats with clean manual fallback support."""
    cleaned = validate_platform_handle(handle)
    has_manual = any(v is not None for v in (manual_solved_count, manual_coding_score, manual_institute_rank))

    if not has_manual:
        cached = _get_cached("gfg", cleaned)
        if cached is not None:
            return cached, True, None

    owns_client = client is None
    http = client or httpx.AsyncClient(timeout=8.0, follow_redirects=True)
    parsed: dict[str, int | None] = {}
    scrape_warning: str | None = None

    try:
        resp = await http.get(
            f"https://www.geeksforgeeks.org/user/{cleaned}/",
            headers={
                "Accept": "text/html,application/xhtml+xml",
                "User-Agent": "Mozilla/5.0 (compatible; TryResumeIQ-VaultSync/1.0)",
            },
        )
        if resp.status_code == 404:
            if not has_manual:
                raise PlatformSyncError(f"GeeksforGeeks username '{cleaned}' was not found.", status_code=404)
            scrape_warning = "GeeksforGeeks profile was not found live; saved your manual snapshot instead."
        elif resp.status_code >= 400:
            scrape_warning = "GeeksforGeeks blocked automated parsing; enter your stats manually to save them."
        else:
            parsed = _extract_gfg_stats_from_html(resp.text)
    except PlatformSyncError:
        raise
    except httpx.HTTPError:
        scrape_warning = "Could not reach GeeksforGeeks live; enter your stats manually to save them."
    finally:
        if owns_client:
            await http.aclose()

    live_found = parsed.get("solved_count") is not None or parsed.get("coding_score") is not None
    if not live_found and not has_manual:
        raise PlatformSyncError(
            scrape_warning
            or "GeeksforGeeks changed its profile markup or hid stats. Use Manual Snapshot to enter your solved count and coding score.",
            status_code=502,
        )

    now = datetime.now(timezone.utc)
    solved_count = manual_solved_count if manual_solved_count is not None else (parsed.get("solved_count") or 0)
    coding_score = manual_coding_score if manual_coding_score is not None else parsed.get("coding_score")
    institute_rank = manual_institute_rank if manual_institute_rank is not None else parsed.get("institute_rank")

    synced_live = live_found and not has_manual
    stats = PlatformProfileStats(
        platform="gfg",
        name=PLATFORM_DEFAULTS["gfg"]["name"],
        handle=cleaned,
        connected=True,
        status="Synced via HTML Parser" if synced_live else "Synced (Manual Snapshot)",
        method=PLATFORM_DEFAULTS["gfg"]["method"],
        badge=PLATFORM_DEFAULTS["gfg"]["badge"],
        last_synced_at=now,
        solved_count=solved_count,
        coding_score=coding_score,
        institute_rank=institute_rank,
        streak_days=parsed.get("streak_days"),
        profile_url=f"https://www.geeksforgeeks.org/user/{cleaned}/",
    )
    if synced_live:
        _set_cached("gfg", cleaned, stats)
    return stats, synced_live, scrape_warning if not synced_live else None


def _iter_profiles(
    platforms_or_accounts: dict[str, PlatformProfileStats] | list[PlatformProfileStats],
) -> list[PlatformProfileStats]:
    if isinstance(platforms_or_accounts, dict):
        return list(platforms_or_accounts.values())
    return list(platforms_or_accounts)


def compute_topic_mastery(
    platforms: dict[str, PlatformProfileStats] | list[PlatformProfileStats],
    records: list[VaultRecord],
) -> dict[str, int]:
    """Merge topic counts across all synced accounts and Vault records into consistent buckets."""
    totals: dict[str, int] = {bucket: 0 for bucket in TOPIC_BUCKETS}

    for profile in _iter_profiles(platforms):
        if not profile.connected or profile.platform == "github":
            continue
        for bucket, count in (profile.topic_counts or {}).items():
            if bucket in totals and isinstance(count, int) and count > 0:
                totals[bucket] += count
        if profile.solved_count > 0 and not profile.topic_counts:
            totals["Arrays & Hashing"] += max(1, int(profile.solved_count * 0.35))
            totals["Trees & Tries"] += max(0, int(profile.solved_count * 0.2))
            totals["Dynamic Programming"] += max(0, int(profile.solved_count * 0.15))
            totals["Graphs & BFS/DFS"] += max(0, int(profile.solved_count * 0.15))
            totals["Binary Search"] += max(0, int(profile.solved_count * 0.15))

    for record in records:
        if record.category == "System Design":
            totals["System Design"] += 5
        for tag in record.tags:
            bucket = _map_tag_to_bucket(tag)
            if bucket:
                totals[bucket] += 2

    return totals


def _aggregate_platform_group(group: list[PlatformProfileStats]) -> PlatformProfileStats:
    """Combine multiple accounts on the same coding platform safely (max rating, summed solved)."""
    if len(group) == 1:
        return group[0]

    best = max(
        group,
        key=lambda p: (
            p.rating or p.contest_rating or 0,
            p.coding_score or 0,
            p.solved_count or 0,
        ),
    )
    ratings = [p.rating for p in group if isinstance(p.rating, int)]
    max_ratings = [p.max_rating for p in group if isinstance(p.max_rating, int)]
    contest_ratings = [p.contest_rating for p in group if isinstance(p.contest_rating, int)]
    inst_ranks = [p.institute_rank for p in group if isinstance(p.institute_rank, int) and p.institute_rank > 0]
    coding_scores = [p.coding_score for p in group if isinstance(p.coding_score, int)]

    return best.model_copy(
        update={
            "rating": max(ratings) if ratings else None,
            "max_rating": max(max_ratings) if max_ratings else None,
            "contest_rating": max(contest_ratings) if contest_ratings else None,
            "institute_rank": min(inst_ranks) if inst_ranks else None,
            "coding_score": sum(coding_scores) if coding_scores else None,
            "solved_count": sum(max(0, p.solved_count) for p in group),
            "easy": sum(p.easy or 0 for p in group) if any(p.easy for p in group) else None,
            "medium": sum(p.medium or 0 for p in group) if any(p.medium for p in group) else None,
            "hard": sum(p.hard or 0 for p in group) if any(p.hard for p in group) else None,
        }
    )


def build_synced_dsa_record(
    platforms: dict[str, PlatformProfileStats] | list[PlatformProfileStats],
) -> VaultRecord | None:
    """Create or update the unified verified DSA summary Vault record across all connected coding accounts."""
    connected = [p for p in _iter_profiles(platforms) if p.connected and p.platform != "github"]
    if not connected:
        return None

    grouped: dict[str, list[PlatformProfileStats]] = {}
    for p in connected:
        grouped.setdefault(p.platform, []).append(p)

    merged_by_platform = {k: _aggregate_platform_group(v) for k, v in grouped.items()}
    ordered_keys: tuple[PlatformKey, ...] = (
        "codeforces",
        "leetcode",
        "atcoder",
        "codechef",
        "hackerrank",
        "hackerearth",
        "gfg",
    )

    total_solved = sum(max(0, p.solved_count) for p in connected)
    source_names = " + ".join(
        f"{merged_by_platform[k].name} ({len(grouped[k])})" if len(grouped[k]) > 1 else merged_by_platform[k].name
        for k in ordered_keys
        if k in merged_by_platform
    )
    metric_parts: list[str] = []
    bullet_parts: list[str] = []
    tags: list[str] = ["Algorithms", "Data Structures"]

    if total_solved > 0:
        metric_parts.append(f"{total_solved}+ problems solved")

    cf = merged_by_platform.get("codeforces")
    if cf:
        if cf.rating:
            rank_label = f" {cf.rank}" if cf.rank and cf.rank.lower() != "unrated" else ""
            metric_parts.append(f"CF {cf.rank or 'Rated'} ({cf.rating})")
            bullet_parts.append(f"Codeforces ({cf.rating}{rank_label})")
        else:
            bullet_parts.append(f"Codeforces (@{cf.handle})")
        tags.append("Codeforces")

    lc = merged_by_platform.get("leetcode")
    if lc:
        lc_details: list[str] = []
        if lc.contest_rating:
            metric_parts.append(f"LC {lc.contest_rating}")
            lc_details.append(f"{lc.contest_rating} rating")
        if lc.medium or lc.hard:
            lc_details.append(f"{lc.medium or 0} Medium / {lc.hard or 0} Hard")
        elif lc.solved_count:
            lc_details.append(f"{lc.solved_count} solved")
        suffix = f" ({', '.join(lc_details)})" if lc_details else ""
        bullet_parts.append(f"LeetCode{suffix}")
        tags.append("LeetCode")

    ac = merged_by_platform.get("atcoder")
    if ac:
        ac_details: list[str] = []
        color_label = ac.rank if ac.rank and ac.rank.lower() != "unrated" else None
        if ac.rating:
            metric_parts.append(f"AC {color_label or 'Rated'} ({ac.rating})")
            ac_details.append(f"{ac.rating}{' ' + color_label if color_label else ''}")
        elif ac.solved_count:
            ac_details.append(f"{ac.solved_count} AC")
        suffix = f" ({', '.join(ac_details)})" if ac_details else ""
        bullet_parts.append(f"AtCoder{suffix}")
        tags.append("AtCoder")

    cc = merged_by_platform.get("codechef")
    if cc:
        cc_details: list[str] = []
        star_label = cc.rank if cc.rank and cc.rank.lower() not in {"unrated", "rated"} else None
        if star_label and cc.rating:
            metric_parts.append(f"CC {star_label} ({cc.rating})")
            cc_details.append(f"{star_label}, {cc.rating} rating")
        elif cc.rating:
            metric_parts.append(f"CC {cc.rating}")
            cc_details.append(f"{cc.rating} rating")
        elif star_label:
            cc_details.append(star_label)
        if cc.solved_count and not cc_details:
            cc_details.append(f"{cc.solved_count} solved")
        suffix = f" ({', '.join(cc_details)})" if cc_details else ""
        bullet_parts.append(f"CodeChef{suffix}")
        tags.append("CodeChef")

    hr = merged_by_platform.get("hackerrank")
    if hr:
        hr_label = hr.rank if hr.rank and hr.rank.lower() != "verified" else None
        if hr_label:
            metric_parts.append(f"HR {hr_label}")
            bullet_parts.append(f"HackerRank ({hr_label})")
        elif hr.solved_count:
            bullet_parts.append(f"HackerRank ({hr.solved_count} solved)")
        else:
            bullet_parts.append(f"HackerRank (@{hr.handle})")
        tags.append("HackerRank")

    he = merged_by_platform.get("hackerearth")
    if he:
        he_details: list[str] = []
        if he.rating:
            metric_parts.append(f"HE {he.rating}")
            he_details.append(f"{he.rating} rating")
        if he.rank and he.rank.lower() not in {"rated", "active", "unrated"}:
            he_details.append(he.rank)
        elif he.solved_count and not he_details:
            he_details.append(f"{he.solved_count} solved")
        suffix = f" ({', '.join(he_details)})" if he_details else ""
        bullet_parts.append(f"HackerEarth{suffix}")
        tags.append("HackerEarth")

    gfg = merged_by_platform.get("gfg")
    if gfg:
        gfg_details: list[str] = []
        if gfg.institute_rank:
            gfg_details.append(f"Institute Rank #{gfg.institute_rank}")
        if gfg.coding_score:
            gfg_details.append(f"Coding Score {gfg.coding_score}")
        elif gfg.solved_count:
            gfg_details.append(f"{gfg.solved_count} solved")
        suffix = f" ({', '.join(gfg_details)})" if gfg_details else ""
        bullet_parts.append(f"GeeksforGeeks{suffix}")
        tags.append("GeeksforGeeks")

    if len(bullet_parts) == 1:
        platforms_clause = bullet_parts[0]
    elif len(bullet_parts) == 2:
        platforms_clause = f"{bullet_parts[0]} and {bullet_parts[1]}"
    else:
        platforms_clause = ", ".join(bullet_parts[:-1]) + f", and {bullet_parts[-1]}"

    if total_solved > 0:
        bullet = f"Solved {total_solved}+ algorithmic problems across {platforms_clause}."
    else:
        bullet = f"Active competitive programming and DSA profile across {platforms_clause}."

    return VaultRecord(
        id="v-dsa-synced",
        category="DSA & Coding",
        title="Competitive Programming & DSA Mastery",
        source=source_names,
        metric=" · ".join(metric_parts) if metric_parts else f"{len(connected)} profile connected",
        bullet=bullet,
        tags=tags[:8],
        verified=True,
        in_resume=True,
        created_at=datetime.now(timezone.utc),
    )
