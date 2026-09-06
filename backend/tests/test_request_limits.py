import asyncio
from collections import deque
from unittest.mock import AsyncMock, Mock

import pytest
from fastapi.testclient import TestClient
from starlette.responses import Response

from app.api import routes_analysis
from app.config import settings
from app.main import app
from app.request_limits import RequestBodyLimitMiddleware


def exercise_body(chunks, headers=(), **options):
    messages = deque(
        {"type": "http.request", "body": chunk, "more_body": index < len(chunks) - 1}
        for index, chunk in enumerate(chunks)
    )
    sent = []
    received = []
    reads = []
    scope = {"type": "http", "method": "POST", "path": "/api/analyze", "headers": list(headers)}

    async def receive():
        reads.append(True)
        return messages.popleft() if messages else {"type": "http.disconnect"}

    async def send(message):
        sent.append(message)

    async def endpoint(scope, receive, send):
        body = bytearray()
        while True:
            message = await receive()
            body.extend(message.get("body", b""))
            if not message.get("more_body", False):
                break
        received.append(bytes(body))
        await Response(status_code=204)(scope, receive, send)

    limits = {"max_upload_bytes": 8, "max_json_bytes": 8, "form_overhead_bytes": 2, **options}
    middleware = RequestBodyLimitMiddleware(endpoint, **limits)
    asyncio.run(middleware(scope, receive, send))
    return sent, received, reads


@pytest.mark.parametrize("headers", [[], [(b"content-length", b"1")]])
def test_chunked_or_understated_body_is_rejected_before_endpoint(headers):
    sent, received, reads = exercise_body([b"12345678", b"9", b"not consumed"], headers)

    assert sent[0]["status"] == 413
    assert received == []
    assert len(reads) == 2


@pytest.mark.parametrize("value", [b"9", b"9" * 100])
def test_declared_oversize_body_is_not_read(value):
    sent, received, reads = exercise_body([b"body"], [(b"content-length", value)])

    assert sent[0]["status"] == 413
    assert received == []
    assert reads == []


@pytest.mark.parametrize("headers", [[(b"content-length", b"nope")], [(b"content-length", b"-1")], [(b"content-length", b"1"), (b"content-length", b"2")]])
def test_invalid_content_length_is_not_read(headers):
    sent, received, reads = exercise_body([b"body"], headers)

    assert sent[0]["status"] == 400
    assert received == []
    assert reads == []


@pytest.mark.parametrize("chunks", [[b"1234", b"5678"], [b""]])
def test_valid_body_is_replayed_exactly(chunks):
    sent, received, reads = exercise_body(chunks)

    assert sent[0]["status"] == 204
    assert received == [b"".join(chunks)]
    assert len(reads) == len(chunks)


def test_multipart_body_has_bounded_form_overhead():
    sent, received, _ = exercise_body([b"1234567890"], [(b"content-type", b"multipart/form-data; boundary=test")])

    assert sent[0]["status"] == 204
    assert received == [b"1234567890"]


def test_disconnect_does_not_reach_endpoint():
    sent, received, _ = exercise_body([])

    assert sent == []
    assert received == []


def test_body_timeout_does_not_reach_endpoint():
    sent, received, _ = exercise_body([b"body"], timeout_seconds=0)

    assert sent[0]["status"] == 408
    assert received == []


def test_main_app_rejects_oversize_before_multipart_validation():
    with TestClient(app) as client:
        response = client.post(
            "/api/analyze",
            headers={
                "Content-Type": "multipart/form-data; boundary=missing",
                "Content-Length": str(settings.max_upload_mb * 1024 * 1024 + 64 * 1024 + 1),
            },
            content=b"not a valid multipart request",
        )

    assert response.status_code == 413
    assert response.headers["x-request-id"]


def test_body_larger_than_memory_buffer_is_replayed_without_truncation():
    chunks = [b"a" * (48 * 1024), b"b" * (48 * 1024), b"last"]
    sent, received, _ = exercise_body(chunks, max_json_bytes=128 * 1024)

    assert sent[0]["status"] == 204
    assert received == [b"".join(chunks)]


@pytest.mark.parametrize("content_type", ["application/json", "multipart/form-data; boundary=audit"])
def test_main_app_rejects_actual_oversize_before_route_work(monkeypatch, content_type):
    parser = Mock()
    provider = AsyncMock()
    monkeypatch.setattr(routes_analysis, "extract_text", parser)
    monkeypatch.setattr(routes_analysis, "run_analysis_artifacts", provider)
    limit = (
        settings.max_upload_mb * 1024 * 1024 + 64 * 1024
        if content_type.startswith("multipart/")
        else 512 * 1024
    )

    def chunks():
        for _ in range(limit // (64 * 1024)):
            yield b"x" * (64 * 1024)
        yield b"x" * (limit % (64 * 1024) + 1)

    with TestClient(app) as client:
        response = client.post("/api/analyze", headers={"Content-Type": content_type}, content=chunks())

    assert response.status_code == 413
    parser.assert_not_called()
    provider.assert_not_awaited()