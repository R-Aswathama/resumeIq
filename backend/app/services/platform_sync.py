"""External coding platform sync adapters (Codeforces, LeetCode, CodeChef, GeeksforGeeks)."""
from __future__ import annotations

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
    "codechef": {
        "name": "CodeChef",
        "method": "Profile Parser + Manual Fallback",
        "badge": "Free Parser",
    },
    "gfg": {
        "name": "GeeksforGeeks",
        "method": "Profile Parser + Manual Fallback",
        "badge": "Free Parser",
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


def clear_platform_cache() -> None:
    """Clear in-memory sync cache (used in tests)."""
    _PLATFORM_CACHE.clear()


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


def compute_topic_mastery(
    platforms: dict[str, PlatformProfileStats],
    records: list[VaultRecord],
) -> dict[str, int]:
    """Merge topic counts across synced platforms and Vault records into consistent buckets."""
    totals: dict[str, int] = {bucket: 0 for bucket in TOPIC_BUCKETS}

    for profile in platforms.values():
        if not profile.connected:
            continue
        for bucket, count in (profile.topic_counts or {}).items():
            if bucket in totals and isinstance(count, int) and count > 0:
                totals[bucket] += count
        # If a platform has solved problems without granular tag breakdowns (e.g. GFG), attribute conservatively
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


def build_synced_dsa_record(platforms: dict[str, PlatformProfileStats]) -> VaultRecord | None:
    """Create or update the unified verified DSA summary Vault record from connected platforms."""
    connected = [p for p in platforms.values() if p.connected]
    if not connected:
        return None

    total_solved = sum(max(0, p.solved_count) for p in connected)
    source_names = " + ".join(p.name for p in connected)
    metric_parts: list[str] = []
    bullet_parts: list[str] = []
    tags: list[str] = ["Algorithms", "Data Structures"]

    if total_solved > 0:
        metric_parts.append(f"{total_solved}+ problems solved")

    cf = platforms.get("codeforces")
    if cf and cf.connected:
        if cf.rating:
            rank_label = f" {cf.rank}" if cf.rank and cf.rank.lower() != "unrated" else ""
            metric_parts.append(f"CF {cf.rank or 'Rated'} ({cf.rating})")
            bullet_parts.append(f"Codeforces ({cf.rating}{rank_label})")
        else:
            bullet_parts.append(f"Codeforces (@{cf.handle})")
        tags.append("Codeforces")

    lc = platforms.get("leetcode")
    if lc and lc.connected:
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

    cc = platforms.get("codechef")
    if cc and cc.connected:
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

    gfg = platforms.get("gfg")
    if gfg and gfg.connected:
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
        metric=" · ".join(metric_parts) if metric_parts else f"{len(connected)} platform connected",
        bullet=bullet,
        tags=tags[:8],
        verified=True,
        in_resume=True,
        created_at=datetime.now(timezone.utc),
    )
