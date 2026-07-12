"""SSRF-guard tests for the job-description URL fetcher."""
import httpx
import pytest

from app.services import jd_parser
from app.services.jd_parser import JobDescriptionError, _assert_safe_url, _pin_to_ip


@pytest.mark.parametrize(
    "bad_url",
    [
        "ftp://example.com/job",          # non-http(s) scheme
        "http://127.0.0.1/",              # loopback
        "http://[::1]/",                  # IPv6 loopback
        "http://169.254.169.254/latest/", # cloud metadata (link-local)
        "http://10.0.0.5/",               # private
        "http://192.168.1.10/",           # private
    ],
)
def test_assert_safe_url_blocks_dangerous_targets(bad_url):
    with pytest.raises(JobDescriptionError):
        _assert_safe_url(bad_url)


def test_public_ip_literal_is_allowed():
    # Returns the validated IP for a public address (IP literal avoids a DNS lookup in tests).
    assert _assert_safe_url("http://93.184.216.34/job") == "93.184.216.34"


def test_pin_to_ip_builds_ip_url_with_host_header():
    connect_url, host_header, hostname = _pin_to_ip("https://jobs.example.com:8443/careers?x=1", "1.2.3.4")
    assert connect_url == "https://1.2.3.4:8443/careers?x=1"
    assert host_header == "jobs.example.com:8443"
    assert hostname == "jobs.example.com"


def test_pin_to_ip_brackets_ipv6():
    connect_url, host_header, hostname = _pin_to_ip("http://example.com/x", "2606:2800:220:1:248:1893:25c8:1946")
    assert connect_url == "http://[2606:2800:220:1:248:1893:25c8:1946]/x"
    assert host_header == "example.com"


def test_redirect_to_internal_ip_is_revalidated(monkeypatch):
    """A public URL that redirects to the metadata IP must be blocked, not followed."""
    calls = {"n": 0}

    def fake_get(self, url, *args, **kwargs):
        calls["n"] += 1
        return httpx.Response(
            302,
            headers={"location": "http://169.254.169.254/latest/meta-data/"},
            request=httpx.Request("GET", url),
        )

    monkeypatch.setattr(httpx.Client, "get", fake_get)

    with pytest.raises(JobDescriptionError):
        jd_parser._fetch_bytes("http://93.184.216.34/job")

    # We stopped at the redirect and never issued a second request to the internal IP.
    assert calls["n"] == 1
