"""Bound request bodies before FastAPI parses multipart uploads or JSON."""
from __future__ import annotations

from tempfile import SpooledTemporaryFile

import anyio
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class RequestBodyLimitMiddleware:
    def __init__(
        self,
        app: ASGIApp,
        *,
        max_upload_bytes: int,
        max_json_bytes: int = 512 * 1024,
        form_overhead_bytes: int = 64 * 1024,
        timeout_seconds: float = 120,
    ) -> None:
        self.app = app
        self.max_upload_bytes = max_upload_bytes
        self.max_json_bytes = max_json_bytes
        self.form_overhead_bytes = form_overhead_bytes
        self.timeout_seconds = timeout_seconds

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = Headers(scope=scope)
        content_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
        limit = (
            self.max_upload_bytes + self.form_overhead_bytes
            if content_type == "multipart/form-data"
            else self.max_json_bytes
        )
        lengths = headers.getlist("content-length")
        if lengths:
            value = lengths[0]
            if len(lengths) != 1 or not value.isascii() or not value.isdigit():
                await JSONResponse({"detail": "Invalid Content-Length."}, status_code=400)(scope, receive, send)
                return
            if len(value) > 20 or int(value) > limit:
                await JSONResponse({"detail": "The request body is too large."}, status_code=413)(scope, receive, send)
                return

        with SpooledTemporaryFile(max_size=64 * 1024, mode="w+b") as body:
            size = 0
            try:
                with anyio.fail_after(self.timeout_seconds):
                    while True:
                        message = await receive()
                        if message["type"] == "http.disconnect":
                            return
                        chunk = message.get("body", b"")
                        size += len(chunk)
                        if size > limit:
                            await JSONResponse({"detail": "The request body is too large."}, status_code=413)(scope, receive, send)
                            return
                        await run_in_threadpool(body.write, chunk)
                        if not message.get("more_body", False):
                            break
            except TimeoutError:
                await JSONResponse({"detail": "The request body took too long to arrive."}, status_code=408)(scope, receive, send)
                return

            await run_in_threadpool(body.seek, 0)
            remaining = size
            replayed = False

            async def replay() -> dict:
                nonlocal remaining, replayed
                if replayed:
                    return await receive()
                chunk = await run_in_threadpool(body.read, min(64 * 1024, remaining))
                remaining -= len(chunk)
                replayed = remaining == 0
                return {"type": "http.request", "body": chunk, "more_body": not replayed}

            await self.app(scope, replay, send)