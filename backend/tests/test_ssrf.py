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


def test_fetch_url_text_omits_embedded_page_configuration(monkeypatch):
    html = b"""
    <html><body><main>
      <h1>Construction Project Manager</h1>
      <p>Manage project schedules, budgets, and contractor coordination.</p>
      <div>Microsoft Careers {\"themeOptions\": {\"customTheme\": {\"button-secondary-hover-color\": \"#EBE7F3\"}}}</div>
    </main></body></html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert "Manage project schedules" in text
    assert "themeOptions" not in text
    assert "button-secondary-hover-color" not in text


@pytest.mark.parametrize("requirement", [
    "<strong>distributed</strong> systems",
    "distributed <em>systems</em>",
    "<span>distributed <strong>systems</strong></span>",
    "<a href='/skills'>distributed</a>\n<span>systems</span>",
])
def test_fetch_url_text_preserves_inline_requirements(monkeypatch, requirement):
    from app.ai.mock import analyze as mock_analyze
    from app.ai.provider import AnalysisInput
    from app.services.knowledge import extract_skills

    html = f"<main><p>Build reliable {requirement} with Python services.</p></main>".encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")
    result = mock_analyze(AnalysisInput(
        resume_text="Alex Student built a small Python course notes application.",
        jd_text=text,
    ))

    assert "distributed systems" in text
    assert "Distributed Systems" in extract_skills(text)
    assert "Distributed Systems" in result["missing_skills"]


def test_fetch_url_text_preserves_block_boundaries_and_repeated_inline_words(monkeypatch):
    html = b"""
    <main>
      <p>Develop distributed <strong>systems</strong> at scale.</p>
      <p>Maintain operating <strong>systems</strong> platforms.</p>
      <div>Careers <span>{"themeOptions": {"customTheme": {"color": "blue"}}}</span></div>
      <div>{"themeOptions": {"customTheme": {"color": "blue"}}}</div>
      <!-- Private page configuration is not job-description text. -->
    </main>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert "Develop distributed systems at scale." in text.splitlines()
    assert "Maintain operating systems platforms." in text.splitlines()
    assert "themeOptions" not in text
    assert "Private page configuration" not in text


def test_redirect_to_internal_ip_is_revalidated(monkeypatch):
    """A public URL that redirects to the metadata IP must be blocked, not followed."""
    calls = {"n": 0}

    def respond(request):
        calls["n"] += 1
        return httpx.Response(
            302,
            headers={"location": "http://169.254.169.254/latest/meta-data/"},
            request=request,
        )

    client = httpx.Client(transport=httpx.MockTransport(respond))
    monkeypatch.setattr(jd_parser.httpx, "Client", lambda **kwargs: client)

    with pytest.raises(JobDescriptionError):
        jd_parser._fetch_bytes("http://93.184.216.34/job")

    # We stopped at the redirect and never issued a second request to the internal IP.
    assert calls["n"] == 1


class CountedStream(httpx.SyncByteStream):
    def __init__(self, chunks):
        self.chunks = chunks
        self.read_count = 0
        self.closed = False

    def __iter__(self):
        for chunk in self.chunks:
            self.read_count += 1
            yield chunk

    def close(self):
        self.closed = True


@pytest.mark.parametrize("headers", [{}, {"content-length": "1"}])
def test_job_download_stops_at_byte_limit(monkeypatch, headers):
    monkeypatch.setattr(jd_parser, "_MAX_BYTES", 8)
    body = CountedStream([b"12345678", b"9", b"must not be consumed"])

    def respond(request):
        assert request.headers["accept-encoding"] == "identity"
        return httpx.Response(200, headers=headers, stream=body)

    client = httpx.Client(transport=httpx.MockTransport(respond))
    monkeypatch.setattr(jd_parser.httpx, "Client", lambda **kwargs: client)

    with pytest.raises(JobDescriptionError, match="too large"):
        jd_parser._fetch_bytes("http://93.184.216.34/job")

    assert body.read_count == 2
    assert body.closed


@pytest.mark.parametrize("headers", [{"content-length": "999999999"}, {"content-encoding": "gzip"}])
def test_job_download_rejects_large_or_compressed_body_before_reading(monkeypatch, headers):
    body = CountedStream([b"must not be consumed"])
    client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, headers=headers, stream=body)))
    monkeypatch.setattr(jd_parser.httpx, "Client", lambda **kwargs: client)

    with pytest.raises(JobDescriptionError):
        jd_parser._fetch_bytes("http://93.184.216.34/job")

    assert body.read_count == 0
    assert body.closed


def test_job_download_accepts_exact_limit_and_closes_response(monkeypatch):
    monkeypatch.setattr(jd_parser, "_MAX_BYTES", 8)
    body = CountedStream([b"1234", b"5678"])
    client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, stream=body)))
    monkeypatch.setattr(jd_parser.httpx, "Client", lambda **kwargs: client)

    assert jd_parser._fetch_bytes("http://93.184.216.34/job") == b"12345678"
    assert body.closed


def test_job_fetch_error_does_not_expose_url_details(monkeypatch):
    def fail(request):
        raise httpx.ConnectError("private-network-error-and-query-token", request=request)

    client = httpx.Client(transport=httpx.MockTransport(fail))
    monkeypatch.setattr(jd_parser.httpx, "Client", lambda **kwargs: client)

    with pytest.raises(JobDescriptionError) as caught:
        jd_parser._fetch_bytes("http://93.184.216.34/job?token=private-token")

    assert str(caught.value) == "Could not fetch the job link; paste the text instead."


@pytest.mark.parametrize("url", ["http://[invalid", "https://example.com:notaport/job"])
def test_malformed_job_urls_return_safe_errors(url):
    with pytest.raises(JobDescriptionError, match="Invalid job link"):
        _assert_safe_url(url)


def test_streaming_job_download_stops_at_total_deadline(monkeypatch):
    body = CountedStream([b"first", b"second", b"not consumed"])
    client = httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(200, stream=body)))
    monkeypatch.setattr(jd_parser.httpx, "Client", lambda **kwargs: client)
    clock = iter([0.0, 0.0, 1.0, 21.0])
    monkeypatch.setattr(jd_parser.time, "monotonic", lambda: next(clock))

    with pytest.raises(JobDescriptionError, match="took too long"):
        jd_parser._fetch_bytes("http://93.184.216.34/job")

    assert body.read_count == 2
    assert body.closed


def test_job_fetch_does_not_trust_environment_proxy_and_preserves_tls_name(monkeypatch):
    body = CountedStream([b"example job page"])
    monkeypatch.setattr(jd_parser, "_assert_safe_url", lambda url: "93.184.216.34")

    def respond(request):
        assert request.url.host == "93.184.216.34"
        assert request.headers["host"] == "jobs.example.test"
        assert request.extensions["sni_hostname"] == "jobs.example.test"
        return httpx.Response(200, stream=body)

    client = httpx.Client(transport=httpx.MockTransport(respond))

    def build_client(**options):
        assert options["trust_env"] is False
        assert options["follow_redirects"] is False
        return client

    monkeypatch.setattr(jd_parser.httpx, "Client", build_client)
    assert jd_parser._fetch_bytes("https://jobs.example.test/job") == b"example job page"
