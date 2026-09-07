"""SSRF-guard tests for the job-description URL fetcher."""
import json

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


def test_fetch_url_text_prefers_jsonld_jobposting_for_client_rendered_pages(monkeypatch):
    # Reproduce a client-rendered job page without copying its hydration data.
    jsonld = json.dumps({
        "@context": "http://schema.org",
        "@type": "JobPosting",
        "title": "Construction Project Manager",
        "description": "Monitors the approved project budget and provides oversight for project controls.",
    })
    html = f"""
    <html><head>
      <script type="application/ld+json">{jsonld}</script>
    </head><body>
      <code id="app-state" style="display:none">{{"themeOptions": {{"a": 1, "b": 2, "c": 3}}}}</code>
      <div id="app"></div>
    </body></html>
    """.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert text.splitlines() == [
        "Construction Project Manager",
        "Monitors the approved project budget and provides oversight for project controls.",
    ]


def test_fetch_url_text_strips_markup_in_jsonld_jobposting_description(monkeypatch):
    jsonld = json.dumps({
        "@type": "JobPosting",
        "description": "<p>Build reliable <strong>distributed</strong> systems.</p><ul><li>Own on-call rotations.</li></ul>",
    })
    html = f'<html><head><script type="application/ld+json">{jsonld}</script></head><body></body></html>'.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert "distributed systems" in text
    assert "Own on-call rotations." in text
    assert "<" not in text


def test_fetch_url_text_finds_jsonld_jobposting_inside_graph_array(monkeypatch):
    jsonld = json.dumps({
        "@context": "http://schema.org",
        "@graph": [
            {"@type": "Organization", "name": "Example Corp"},
            {"@type": "JobPosting", "description": "Design and ship backend services for the payments team."},
        ],
    })
    html = f'<html><head><script type="application/ld+json">{jsonld}</script></head><body></body></html>'.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert text == "Design and ship backend services for the payments team."


def test_fetch_url_text_falls_back_when_jsonld_has_no_jobposting(monkeypatch):
    jsonld = json.dumps({"@type": "Organization", "name": "Example Corp"})
    html = f"""
    <html><head><script type="application/ld+json">{jsonld}</script></head>
    <body><main><p>Manage project schedules, budgets, and contractor coordination.</p></main></body></html>
    """.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert "Manage project schedules" in text


def test_fetch_url_text_falls_back_when_jsonld_is_malformed(monkeypatch):
    html = b"""
    <html><head><script type="application/ld+json">{not valid json</script></head>
    <body><main><p>Manage project schedules, budgets, and contractor coordination.</p></main></body></html>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert "Manage project schedules" in text


@pytest.mark.parametrize("payload", [
    [{
        "@type": ["Thing", "JobPosting"],
        "description": "Develop distributed systems and maintain reliable Python services.",
    }],
    {
        "@graph": [{
            "@graph": [{
                "@type": "https://schema.org/JobPosting",
                "description": "Develop distributed systems and maintain reliable Python services.",
            }],
        }],
    },
    {
        "@type": "http://schema.org/JobPosting",
        "description": "Develop distributed systems and maintain reliable Python services.",
    },
])
def test_fetch_url_text_supports_jsonld_containers_and_schema_types(monkeypatch, payload):
    html = f'<script type="application/ld+json">{json.dumps(payload)}</script>'.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser.get_jd_text(None, "https://careers.example.com/jobs/1")

    assert text == "Develop distributed systems and maintain reliable Python services."


def test_fetch_url_text_decodes_jsonld_html_entities_and_removes_configuration(monkeypatch):
    description = (
        "&lt;p&gt;Develop &lt;strong&gt;distributed&lt;/strong&gt; systems &amp; APIs.&lt;/p&gt;"
        "&lt;p&gt;Operate services with latency &lt; 10 ms.&lt;/p&gt;"
        "&lt;script&gt;private-script-marker&lt;/script&gt;"
        "&lt;style&gt;private-style-marker&lt;/style&gt;"
        '&lt;div&gt;{"themeOptions": {"customTheme": {"color": "blue"}}}&lt;/div&gt;'
    )
    payload = {"@type": "JobPosting", "description": description}
    html = f'<script type="Application/LD+JSON; charset=utf-8">{json.dumps(payload)}</script>'.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    text = jd_parser._fetch_url_text("https://careers.example.com/jobs/1")

    assert text.splitlines() == [
        "Develop distributed systems & APIs.",
        "Operate services with latency < 10 ms.",
    ]


@pytest.mark.parametrize("payload", [
    None,
    [],
    42,
    {"@type": "JobPosting", "description": None},
    {"@type": "JobPosting", "description": ["Do not use this malformed description."]},
    {"@type": "JobPosting", "description": {"text": "Do not use this malformed description."}},
    {"@type": "JobPosting", "description": "Too short", "title": "A long title alone is not a job description"},
    {"@type": "JobPosting", "description": "<p> </p>" * 10},
    {"@type": "JobPosting", "description": '{"themeOptions": {"customTheme": {"color": "blue"}}}'},
    {"@type": ["Organization", 42], "description": "This organization is not a job description."},
])
def test_fetch_url_text_ignores_unusable_jsonld_descriptions(monkeypatch, payload):
    html = (
        f'<script type="application/ld+json">{json.dumps(payload)}</script>'
        "<main><p>Build reliable Python services and distributed systems.</p></main>"
    ).encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    assert jd_parser._fetch_url_text("https://careers.example.com/jobs/1") == (
        "Build reliable Python services and distributed systems."
    )


@pytest.mark.parametrize("invalid_json", [
    '{"description": "private-page-marker",',
    "1" * 5000,
    None,
], ids=["malformed", "oversized_integer", "too_deep"])
def test_fetch_url_text_skips_invalid_jsonld_without_logging_page_content(
    monkeypatch, caplog, invalid_json,
):
    if invalid_json is None:
        # The native JSON decoder's recursion limit varies across Python builds.
        invalid_json = "[0]"
        original_loads = jd_parser.json.loads

        def load_json(value):
            if value == invalid_json:
                raise RecursionError("private-page-marker")
            return original_loads(value)

        monkeypatch.setattr(jd_parser.json, "loads", load_json)
    valid = json.dumps({
        "@type": "JobPosting",
        "description": "Build reliable Python services and distributed systems.",
    })
    html = (
        f'<script type="application/ld+json">{invalid_json}</script>'
        f'<script type="application/ld+json">{valid}</script>'
    ).encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)
    monkeypatch.setattr(jd_parser.logger, "disabled", False)
    monkeypatch.setattr(jd_parser.logger, "propagate", True)

    assert jd_parser._fetch_url_text("https://careers.example.com/jobs/1") == (
        "Build reliable Python services and distributed systems."
    )
    assert "Skipping invalid job structured data" in caplog.text
    assert "private-page-marker" not in caplog.text
    assert invalid_json not in caplog.text
    assert all(record.exc_info is None for record in caplog.records)


def test_fetch_url_text_rejects_ambiguous_multiple_job_postings(monkeypatch):
    payload = [
        {"@type": "JobPosting", "description": "Build distributed systems for the payments team."},
        {"@type": "JobPosting", "description": "Manage project schedules and contractor coordination."},
    ]
    html = f'<script type="application/ld+json">{json.dumps(payload)}</script>'.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    with pytest.raises(JobDescriptionError, match="multiple job postings"):
        jd_parser._fetch_url_text("https://careers.example.com/jobs")


def test_fetch_url_text_accepts_duplicate_structured_data_for_the_same_job(monkeypatch):
    posting = {"@type": "JobPosting", "description": "Build distributed systems for the payments team."}
    html = f'<script type="application/ld+json">{json.dumps([posting, posting])}</script>'.encode()
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    assert jd_parser._fetch_url_text("https://careers.example.com/jobs/1") == posting["description"]


def test_fetch_url_text_rejects_configuration_only_pages(monkeypatch):
    html = b"""
    <script type="application/json">{"description": "Not a structured job posting."}</script>
    <div id="app"></div>
    <code>{"themeOptions": {"customTheme": {"color": "blue"}}}</code>
    """
    monkeypatch.setattr(jd_parser, "_fetch_bytes", lambda _url: html)

    with pytest.raises(JobDescriptionError, match="Couldn't extract a usable job description"):
        jd_parser._fetch_url_text("https://careers.example.com/jobs")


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
