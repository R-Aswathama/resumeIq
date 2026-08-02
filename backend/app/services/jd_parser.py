"""Resolve job-description text from raw input or a URL.

Fetching a user-supplied URL server-side is an SSRF risk, so we validate the scheme
and block requests — including every redirect hop — that resolve to private /
loopback / link-local / reserved IP ranges. To defeat DNS-rebinding (TOCTOU) we then
connect to the exact IP we validated, verifying TLS certs against the real hostname.
"""
from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urljoin, urlparse, urlunparse

import httpx
from bs4 import BeautifulSoup

_TIMEOUT = httpx.Timeout(10.0)
_MAX_BYTES = 2_000_000  # 2 MB cap on fetched pages
_MAX_REDIRECTS = 5


class JobDescriptionError(ValueError):
    pass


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
    parsed = urlparse(url)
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


def _fetch_url_text(url: str) -> str:
    raw = _fetch_bytes(url)
    soup = BeautifulSoup(raw, "html.parser")
    for tag in soup(["script", "style", "noscript", "header", "footer", "nav"]):
        tag.decompose()
    text = " ".join(soup.get_text(separator=" ").split())
    if len(text) < 30:
        raise JobDescriptionError("Couldn't extract a usable job description from that link; paste the text instead.")
    return text


def _fetch_bytes(url: str) -> bytes:
    """Fetch a URL safely: SSRF-checked, redirect-revalidated, pinned to the validated IP.

    Redirects are not auto-followed — a public URL could 3xx-redirect to an internal
    address (e.g. the cloud metadata IP 169.254.169.254), so each hop is re-validated.
    We then connect to the exact validated IP (Host header + TLS SNI preserved against
    the real hostname) to defeat DNS-rebinding.
    """
    current = url
    try:
        with httpx.Client(timeout=_TIMEOUT, follow_redirects=False) as client:
            for _ in range(_MAX_REDIRECTS + 1):
                ip = _assert_safe_url(current)
                connect_url, host_header, hostname = _pin_to_ip(current, ip)
                headers = {"User-Agent": "TryResumeIQ/0.1", "Host": host_header}
                extensions = {"sni_hostname": hostname} if urlparse(connect_url).scheme == "https" else {}
                resp = client.get(connect_url, headers=headers, extensions=extensions)
                if resp.is_redirect:
                    location = resp.headers.get("location")
                    if not location:
                        raise JobDescriptionError("The job link redirect was malformed.")
                    current = urljoin(current, location)
                    continue
                resp.raise_for_status()
                return resp.content[:_MAX_BYTES]
    except httpx.HTTPError as exc:
        raise JobDescriptionError(f"Could not fetch the job link: {exc}") from exc
    raise JobDescriptionError("The job link has too many redirects.")
