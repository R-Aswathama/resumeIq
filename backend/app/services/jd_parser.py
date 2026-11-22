"""Resolve job-description text from raw input or a URL.

Fetching a user-supplied URL server-side is an SSRF risk, so we validate the scheme
and block requests — including every redirect hop — that resolve to private /
loopback / link-local / reserved IP ranges. To defeat DNS-rebinding (TOCTOU) we then
connect to the exact IP we validated, verifying TLS certs against the real hostname.
"""
from __future__ import annotations

from dataclasses import dataclass
import ipaddress
import json
import logging
import re
import socket
import time
from collections.abc import Iterator
from html import unescape
from urllib.parse import quote, unquote, urljoin, urlparse, urlunparse

from fastapi import HTTPException
import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger("resumeiq.jd-parser")

_TIMEOUT = httpx.Timeout(10.0)


@dataclass(frozen=True)
class ParsedJobDetails:
    description: str
    title: str | None = None
    company: str | None = None
    source_url: str | None = None
_MAX_BYTES = 2_000_000  # 2 MB cap on fetched pages
_MAX_REDIRECTS = 5
_MAX_FETCH_SECONDS = 20.0
_PAGE_CONFIGURATION_MARKERS = (
    "themeoptions",
    "customtheme",
    "check-box-checked-background-color",
    "button-secondary-hover-color",
)
_BLOCK_TAGS = (
    "address", "article", "aside", "blockquote", "br", "dd", "div", "dl", "dt",
    "fieldset", "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6",
    "hr", "li", "main", "ol", "p", "pre", "section", "table", "td", "th", "tr", "ul",
)
_LOGIN_OR_GATE_TITLE_MARKERS = (
    "sign in",
    "log in",
    "login",
    "authwall",
    "just a moment",
    "verify you are human",
    "attention required",
    "access denied",
    "security check",
)
_LOGIN_OR_GATE_BODY_MARKERS = (
    "forgot password",
    "enter your password",
    "sign in to continue",
    "log in to continue",
    "verify you are human",
    "enable javascript and cookies to continue",
    "checking if the site connection is secure",
)


def _detect_login_or_bot_wall(soup: BeautifulSoup, url: str | None = None) -> bool:
    """Return True when an HTML page without JobPosting JSON-LD is a login wall or bot gate."""
    if url:
        parsed_path = urlparse(url).path.casefold()
        if any(seg in parsed_path for seg in ("/login", "/signin", "/authwall", "/checkpoint", "/uas/login")):
            return True

    for input_tag in soup.find_all("input"):
        input_type = str(input_tag.get("type") or "").strip().casefold()
        if input_type == "password":
            return True

    title_text = (soup.title.get_text(" ", strip=True) if soup.title else "").casefold()
    h1_tag = soup.find("h1")
    h1_text = (h1_tag.get_text(" ", strip=True) if h1_tag else "").casefold()
    heading_blob = f"{title_text} {h1_text}".strip()
    if any(marker in heading_blob for marker in _LOGIN_OR_GATE_TITLE_MARKERS):
        return True

    body_text = soup.get_text(" ", strip=True).casefold()
    if len(body_text) < 1200 and any(marker in body_text for marker in _LOGIN_OR_GATE_BODY_MARKERS):
        return True

    return False


_KNOWN_JOB_BOARDS: tuple[tuple[str, str], ...] = (
    ("linkedin.com", "LinkedIn"),
    ("myworkdayjobs.com", "Workday"),
    ("myworkdaysite.com", "Workday"),
    ("greenhouse.io", "Greenhouse"),
    ("lever.co", "Lever"),
    ("ashbyhq.com", "Ashby"),
    ("indeed.com", "Indeed"),
    ("glassdoor.com", "Glassdoor"),
    ("smartrecruiters.com", "SmartRecruiters"),
    ("icims.com", "iCIMS"),
    ("bamboohr.com", "BambooHR"),
    ("wellfound.com", "Wellfound"),
    ("angel.co", "Wellfound"),
    ("taleo.net", "Taleo"),
    ("jobvite.com", "Jobvite"),
    ("workable.com", "Workable"),
)
_GENERIC_URL_SEGMENTS = frozenset({
    "job", "jobs", "career", "careers", "apply", "view", "detail", "details",
    "posting", "postings", "position", "positions", "opening", "openings",
    "opportunity", "opportunities", "role", "roles", "requisition", "search",
    "en", "en-us", "en-gb", "us", "uk", "ca", "in", "de", "fr", "global",
    "external", "internal", "boards", "board", "public", "portal", "authwall",
    "login", "signin", "signup", "checkpoint", "uas", "wday", "cxs", "d", "j",
})
_TECH_ACRONYMS: dict[str, str] = {
    "ai": "AI", "ml": "ML", "nlp": "NLP", "llm": "LLM", "api": "API",
    "qa": "QA", "sre": "SRE", "ui": "UI", "ux": "UX", "ios": "iOS",
    "devops": "DevOps", "devsecops": "DevSecOps", "mlops": "MLOps",
    "sql": "SQL", "aws": "AWS", "gcp": "GCP", "php": "PHP", "swe": "SWE",
    "sde": "SDE", "pm": "PM", "tpm": "TPM", "vp": "VP", "cto": "CTO",
    "ceo": "CEO", "hr": "HR", "it": "IT", "bi": "BI", "etl": "ETL",
    "ii": "II", "iii": "III", "iv": "IV",
}
_UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.IGNORECASE)
_HEX_OR_NUM_ID_RE = re.compile(r"^(?:[0-9]+|[0-9a-f]{12,}|[a-z]{0,3}[0-9]{4,})$", re.IGNORECASE)
_TRAILING_REQ_ID_RE = re.compile(r"(?:[_-]+(?:r|jr|req|job|id)?[0-9]{3,}|[_-]+[0-9a-f]{8,})+$", re.IGNORECASE)


def _format_slug_phrase(raw: str) -> str | None:
    cleaned = unquote(raw).strip()
    if not cleaned:
        return None
    cleaned = re.sub(r"\.[a-z0-9]{2,5}$", "", cleaned, flags=re.IGNORECASE)
    if _UUID_RE.match(cleaned) or _HEX_OR_NUM_ID_RE.match(cleaned):
        return None
    cleaned = _TRAILING_REQ_ID_RE.sub("", cleaned).strip("-_ ")
    if not cleaned or _UUID_RE.match(cleaned) or _HEX_OR_NUM_ID_RE.match(cleaned):
        return None
    tokens = [tok for tok in re.split(r"[-_+\s]+", cleaned) if tok]
    if not tokens:
        return None
    # Strip trailing standalone numeric tokens (e.g. LinkedIn job IDs)
    while tokens and _HEX_OR_NUM_ID_RE.match(tokens[-1]):
        tokens.pop()
    if not tokens:
        return None
    formatted: list[str] = []
    for idx, tok in enumerate(tokens[:12]):
        low = tok.casefold()
        if low in _TECH_ACRONYMS:
            formatted.append(_TECH_ACRONYMS[low])
        elif idx > 0 and low in {"of", "and", "in", "for", "at", "to", "the", "a", "an"}:
            formatted.append(low)
        else:
            formatted.append(tok[0].upper() + tok[1:].lower() if tok.islower() or tok.isupper() else tok)
    phrase = " ".join(formatted).strip()
    if len(phrase) < 2 or phrase.casefold() in _GENERIC_URL_SEGMENTS:
        return None
    return phrase


def extract_metadata_from_job_url(url: str) -> tuple[str | None, str | None, str | None]:
    """Best-effort extraction of (company, role, board_name) from a job posting URL."""
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return (None, None, None)

    host = (parsed.hostname or "").casefold()
    if not host:
        return (None, None, None)

    board: str | None = None
    for domain, label in _KNOWN_JOB_BOARDS:
        if host == domain or host.endswith(f".{domain}"):
            board = label
            break

    segments = [seg for seg in parsed.path.split("/") if seg]
    company: str | None = None
    role: str | None = None

    if host.endswith("linkedin.com"):
        # e.g. /jobs/view/senior-backend-engineer-at-stripe-3891234567/
        for idx, seg in enumerate(segments):
            if seg.casefold() == "view" and idx + 1 < len(segments):
                slug = unquote(segments[idx + 1])
                slug = re.sub(r"-\d{5,}$", "", slug)
                match = re.match(r"^(.+?)-at-([a-z0-9-]+)$", slug, flags=re.IGNORECASE)
                if match:
                    role = _format_slug_phrase(match.group(1))
                    company = _format_slug_phrase(match.group(2))
                else:
                    role = _format_slug_phrase(slug)
                break
        return (company, role, board)

    if host.endswith("myworkdayjobs.com") or host.endswith("myworkdaysite.com"):
        # e.g. stripe.wd1.myworkdayjobs.com/en-US/External/job/San-Francisco/Staff-Software-Engineer_JR12345
        sub = host.split(".")[0]
        if sub and sub not in {"www", "wd1", "wd2", "wd3", "wd5"}:
            company = _format_slug_phrase(sub)
        for idx, seg in enumerate(segments):
            if seg.casefold() == "job":
                tail = segments[idx + 1 :]
                if len(tail) >= 2:
                    role = _format_slug_phrase(tail[-1])
                elif len(tail) == 1:
                    role = _format_slug_phrase(tail[0])
                break
        return (company, role, board)

    if host in {"jobs.lever.co", "jobs.ashbyhq.com", "boards.greenhouse.io", "job-boards.greenhouse.io", "apply.workable.com"}:
        # e.g. jobs.lever.co/stripe/software-engineer-infrastructure
        if segments:
            company = _format_slug_phrase(segments[0])
        for seg in segments[1:]:
            if seg.casefold() in _GENERIC_URL_SEGMENTS:
                continue
            candidate = _format_slug_phrase(seg)
            if candidate:
                role = candidate
                break
        return (company, role, board)

    if host.endswith("smartrecruiters.com") and segments:
        company = _format_slug_phrase(segments[0])
        for seg in segments[1:]:
            candidate = _format_slug_phrase(re.sub(r"^\d+-", "", seg))
            if candidate:
                role = candidate
                break
        return (company, role, board)

    if host.endswith("bamboohr.com") or host.endswith("icims.com"):
        sub = host.split(".")[0]
        if sub and sub not in {"www", "careers", "jobs"}:
            company = _format_slug_phrase(sub)

    if not company and not board:
        parts = [p for p in host.split(".") if p]
        if len(parts) >= 3 and parts[0] in {"careers", "jobs", "apply", "hire", "work", "www"}:
            company = _format_slug_phrase(parts[1])
        elif len(parts) >= 2 and parts[0] not in {"www"}:
            company = _format_slug_phrase(parts[0])

    # Extract descriptive role slug from remaining path segments
    for seg in reversed(segments):
        if seg.casefold() in _GENERIC_URL_SEGMENTS:
            continue
        candidate = _format_slug_phrase(seg)
        if candidate and (not company or candidate.casefold() != company.casefold()):
            if " " in candidate or len(candidate) >= 4:
                role = candidate
                break

    return (company, role, board)


class JobDescriptionError(ValueError):
    def __init__(
        self,
        message: str,
        *,
        requires_manual_text: bool = False,
        company: str | None = None,
        role: str | None = None,
        board: str | None = None,
        source_url: str | None = None,
    ) -> None:
        super().__init__(message)
        self.requires_manual_text = requires_manual_text
        self.company = company
        self.role = role
        self.board = board
        self.source_url = source_url

    def to_response_headers(self) -> dict[str, str] | None:
        if not self.requires_manual_text:
            return None
        headers: dict[str, str] = {"X-JD-Fallback": "true"}
        if self.company:
            headers["X-JD-Company"] = quote(self.company[:120], safe=" ")
        if self.role:
            headers["X-JD-Role"] = quote(self.role[:120], safe=" ")
        if self.board:
            headers["X-JD-Board"] = quote(self.board[:60], safe=" ")
        return headers


def job_description_http_exception(exc: JobDescriptionError) -> HTTPException:
    return HTTPException(
        status_code=400,
        detail=str(exc),
        headers=exc.to_response_headers(),
    )


def get_jd_text(jd_text: str | None, jd_url: str | None) -> str:
    if jd_text and jd_text.strip():
        cleaned = jd_text.strip()
        if len(cleaned) < 30:
            raise JobDescriptionError("The job description looks too short to analyze.")
        return cleaned
    if jd_url and jd_url.strip():
        return _fetch_url_text(jd_url.strip())
    raise JobDescriptionError("Provide a job description (paste text or a job link).")


def _assert_safe_url(url: str) -> str:
    """Validate a URL against the SSRF policy and return the validated IP to connect to.

    Every resolved address must be public; if any resolves to an internal range we
    reject the whole host.
    """
    try:
        parsed = urlparse(url)
        parsed.port
    except ValueError as exc:
        raise JobDescriptionError("Invalid job link.") from exc
    if parsed.scheme not in ("http", "https"):
        raise JobDescriptionError("Only http(s) job links are supported.")
    host = parsed.hostname
    if not host:
        raise JobDescriptionError("Invalid job link.")
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise JobDescriptionError("Could not resolve the job link host.") from exc
    chosen: str | None = None
    for info in infos:
        addr = info[4][0]
        ip = ipaddress.ip_address(addr)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise JobDescriptionError("This job link is not allowed.")
        if chosen is None:
            chosen = addr
    if chosen is None:
        raise JobDescriptionError("Could not resolve the job link host.")
    return chosen


def _pin_to_ip(url: str, ip: str) -> tuple[str, str, str]:
    """Return (connect_url_using_ip, host_header, hostname) for a validated URL + IP.

    Putting the IP directly in the URL means httpx connects to exactly that address with
    no second DNS lookup, so it can't be rebound to an internal IP between check and use.
    """
    parsed = urlparse(url)
    hostname = parsed.hostname or ""
    port = parsed.port
    ip_netloc = f"[{ip}]" if ":" in ip else ip
    if port:
        ip_netloc += f":{port}"
    host_header = hostname + (f":{port}" if port else "")
    connect_url = urlunparse((parsed.scheme, ip_netloc, parsed.path or "/", parsed.params, parsed.query, ""))
    return connect_url, host_header, hostname


def parse_job_url(url: str) -> ParsedJobDetails:
    slug_company, slug_role, slug_board = extract_metadata_from_job_url(url)
    try:
        raw = _fetch_bytes(url)
    except JobDescriptionError as exc:
        if exc.requires_manual_text and not (exc.company or exc.role or exc.board):
            raise JobDescriptionError(
                str(exc),
                requires_manual_text=True,
                company=slug_company,
                role=slug_role,
                board=slug_board,
                source_url=url,
            ) from exc
        raise
    soup = BeautifulSoup(raw, "html.parser")
    # Client-rendered job pages can expose their description only in JSON-LD.
    # Read it before removing scripts, without accepting arbitrary hydration data.
    jl_title, jl_company, jl_desc = _extract_job_posting_jsonld_details(soup)
    if jl_desc is not None:
        html_title, html_company = _extract_html_title_and_company(soup)
        return ParsedJobDetails(
            description=jl_desc,
            title=jl_title or html_title or slug_role,
            company=jl_company or html_company or slug_company,
            source_url=url,
        )
    if _detect_login_or_bot_wall(soup, url):
        raise JobDescriptionError(
            "This job page requires a login or blocks automated access. Paste the job description text instead.",
            requires_manual_text=True,
            company=slug_company,
            role=slug_role,
            board=slug_board,
            source_url=url,
        )
    text = _readable_text(soup)
    if len(text) < 30:
        raise JobDescriptionError(
            "Couldn't extract a usable job description from that link; paste the text instead.",
            requires_manual_text=True,
            company=slug_company,
            role=slug_role,
            board=slug_board,
            source_url=url,
        )
    html_title, html_company = _extract_html_title_and_company(soup)
    return ParsedJobDetails(
        description=text,
        title=html_title or slug_role,
        company=html_company or slug_company,
        source_url=url,
    )


def _fetch_url_text(url: str) -> str:
    return parse_job_url(url).description


def _readable_text(soup: BeautifulSoup) -> str:
    for tag in soup(["script", "style", "noscript", "header", "footer", "nav"]):
        tag.decompose()
    root = soup.find("main") or soup.find("article") or soup.body or soup
    # Keep inline phrases together while separating blocks and configuration.
    for node in list(root.strings):
        node.replace_with(" ".join(str(node).split()))
    for tag in root.find_all(_BLOCK_TAGS):
        tag.insert_before("\n")
        tag.insert_after("\n")
    fragments: list[str] = []
    seen: set[str] = set()
    for raw_fragment in root.get_text(" ").splitlines():
        fragment = _clean_page_fragment(raw_fragment)
        if not fragment:
            continue
        key = fragment.casefold()
        if key not in seen:
            seen.add(key)
            fragments.append(fragment)
    return "\n".join(fragments)


def _extract_job_posting_jsonld(soup: BeautifulSoup) -> str | None:
    _, _, desc = _extract_job_posting_jsonld_details(soup)
    return desc


def _extract_job_posting_jsonld_details(soup: BeautifulSoup) -> tuple[str | None, str | None, str | None]:
    """Read a single job's structured text, title, and company from JSON-LD schema."""
    postings: list[tuple[str | None, str | None, str]] = []
    script_type = re.compile(r"^\s*application/ld\+json\s*(?:;.*)?$", re.IGNORECASE)
    for script in soup.find_all("script", type=script_type):
        raw_json = script.string or script.get_text()
        if not raw_json or not raw_json.strip():
            continue
        try:
            data = json.loads(raw_json)
        except (ValueError, RecursionError) as exc:
            # Invalid optional metadata may fall back to readable HTML.
            logger.warning("Skipping invalid job structured data (category=%s).", type(exc).__name__)
            continue
        for node in _iter_jsonld_nodes(data):
            node_types = node.get("@type")
            node_types = node_types if isinstance(node_types, list) else [node_types]
            if any(
                isinstance(value, str) and value.casefold() in {
                    "jobposting", "https://schema.org/jobposting", "http://schema.org/jobposting",
                }
                for value in node_types
            ):
                desc = _job_posting_text(node)
                if desc:
                    raw_title = node.get("title") or node.get("name")
                    title = _readable_job_field(str(raw_title)) if raw_title else None

                    company = None
                    hiring_org = node.get("hiringOrganization")
                    if isinstance(hiring_org, dict):
                        org_name = hiring_org.get("name")
                        company = _readable_job_field(str(org_name)) if org_name else None
                    elif isinstance(hiring_org, str):
                        company = _readable_job_field(hiring_org)

                    postings.append((title, company, desc))

    if len(postings) > 1:
        unique_descs = {p[2] for p in postings}
        if len(unique_descs) > 1:
            raise JobDescriptionError(
                "This page contains multiple job postings; use a direct job link or paste one job description."
            )
    if postings:
        return postings[0]
    return (None, None, None)


def _extract_html_title_and_company(soup: BeautifulSoup) -> tuple[str | None, str | None]:
    """Heuristic extraction of job title and company from HTML head / metadata."""
    og_title = soup.find("meta", property="og:title") or soup.find("meta", attrs={"name": "og:title"})
    twitter_title = soup.find("meta", attrs={"name": "twitter:title"})
    page_title = soup.find("title")
    h1 = soup.find("h1")

    raw_title = ""
    if og_title and og_title.get("content"):
        raw_title = str(og_title["content"]).strip()
    elif twitter_title and twitter_title.get("content"):
        raw_title = str(twitter_title["content"]).strip()
    elif h1 and h1.get_text():
        raw_title = h1.get_text().strip()
    elif page_title and page_title.get_text():
        raw_title = page_title.get_text().strip()

    company: str | None = None
    og_site = soup.find("meta", property="og:site_name") or soup.find("meta", attrs={"name": "og:site_name"})
    if og_site and og_site.get("content"):
        company = str(og_site["content"]).strip()

    title: str | None = None
    if raw_title:
        title = raw_title
        if company:
            for sep in (f" at {company}", f" - {company}", f" | {company}"):
                idx = raw_title.casefold().find(sep.casefold())
                if idx != -1:
                    title = raw_title[:idx].strip()
                    break
        else:
            for delimiter in (" at ", " - ", " | "):
                if delimiter in raw_title:
                    parts = raw_title.split(delimiter, 1)
                    title = parts[0].strip()
                    company = parts[1].strip()
                    break

    return (title or None, company or None)


def _job_posting_text(node: dict[str, object]) -> str | None:
    description = node.get("description")
    if not isinstance(description, str):
        return None
    text = _readable_job_field(description)
    if len(text) < 30:
        return None
    title = node.get("title")
    if isinstance(title, str):
        title = _readable_job_field(title)
        if title and title.casefold() != text.splitlines()[0].casefold():
            text = f"{title}\n{text}"
    return text


def _readable_job_field(value: str) -> str:
    decoded = unescape(value)
    if "<" not in decoded:
        return _clean_page_fragment(decoded)
    return _readable_text(BeautifulSoup(decoded, "html.parser"))


def _iter_jsonld_nodes(data: object) -> Iterator[dict[str, object]]:
    """Unwrap JSON-LD arrays and graphs without recursive traversal."""
    pending = [data]
    while pending:
        item = pending.pop()
        if isinstance(item, list):
            pending.extend(reversed(item))
        elif isinstance(item, dict):
            yield item
            graph = item.get("@graph")
            if isinstance(graph, (dict, list)):
                pending.append(graph)


def _clean_page_fragment(fragment: str) -> str:
    """Remove non-reader-facing page configuration from extracted HTML text."""
    text = " ".join(fragment.split())
    if not text or (text.startswith(("{", "[")) and text.count(":") >= 2):
        return ""
    lower = text.casefold()
    if any(marker in lower for marker in _PAGE_CONFIGURATION_MARKERS):
        # A useful title can precede the configuration object.  Keep it only
        # when the page clearly separated the two with an object delimiter.
        text = re.split(r"\s+\{\s*[\"']?(?:themeOptions|customTheme)\b", text, maxsplit=1, flags=re.IGNORECASE)[0].strip()
        lower = text.casefold()
    if not text:
        return ""
    # A remaining compact object is page data, not a job requirement.
    if text.count(":") >= 4 and ("{" in text or "}" in text):
        return ""
    return text


def _fetch_bytes(url: str) -> bytes:
    """Fetch a URL safely: SSRF-checked, redirect-revalidated, pinned to the validated IP.

    Redirects are not auto-followed — a public URL could 3xx-redirect to an internal
    address (e.g. the cloud metadata IP 169.254.169.254), so each hop is re-validated.
    We then connect to the exact validated IP (Host header + TLS SNI preserved against
    the real hostname) to defeat DNS-rebinding.
    """
    current = url
    deadline = time.monotonic() + _MAX_FETCH_SECONDS
    try:
        with httpx.Client(timeout=_TIMEOUT, follow_redirects=False, trust_env=False) as client:
            for _ in range(_MAX_REDIRECTS + 1):
                if time.monotonic() >= deadline:
                    raise JobDescriptionError(
                        "The job link took too long to load; paste the text instead.",
                        requires_manual_text=True,
                    )
                ip = _assert_safe_url(current)
                connect_url, host_header, hostname = _pin_to_ip(current, ip)
                headers = {"User-Agent": "TryResumeIQ/0.1", "Host": host_header, "Accept-Encoding": "identity"}
                extensions = {"sni_hostname": hostname} if urlparse(connect_url).scheme == "https" else {}
                with client.stream("GET", connect_url, headers=headers, extensions=extensions) as resp:
                    if resp.is_redirect:
                        location = resp.headers.get("location")
                        if not location:
                            raise JobDescriptionError(
                                "The job link redirect was malformed.",
                                requires_manual_text=True,
                            )
                        current = urljoin(current, location)
                        continue
                    resp.raise_for_status()
                    if resp.headers.get("content-encoding", "identity").strip().lower() != "identity":
                        raise JobDescriptionError(
                            "The job link returned compressed content; paste the text instead.",
                            requires_manual_text=True,
                        )
                    content_length = resp.headers.get("content-length")
                    if content_length and content_length.isascii() and content_length.isdigit():
                        if len(content_length) > 20 or int(content_length) > _MAX_BYTES:
                            raise JobDescriptionError(
                                "The job page is too large; paste the text instead.",
                                requires_manual_text=True,
                            )
                    body = bytearray()
                    for chunk in resp.iter_raw():
                        if time.monotonic() >= deadline:
                            raise JobDescriptionError(
                                "The job link took too long to load; paste the text instead.",
                                requires_manual_text=True,
                            )
                        if len(body) + len(chunk) > _MAX_BYTES:
                            raise JobDescriptionError(
                                "The job page is too large; paste the text instead.",
                                requires_manual_text=True,
                            )
                        body.extend(chunk)
                    return bytes(body)
    except httpx.HTTPError as exc:
        raise JobDescriptionError(
            "Could not fetch the job link; paste the text instead.",
            requires_manual_text=True,
        ) from exc
    raise JobDescriptionError("The job link has too many redirects.", requires_manual_text=True)
