"""Activity telemetry keeps useful event metadata without direct identity fields."""
from __future__ import annotations

import logging
from types import SimpleNamespace
from typing import cast

from app.auth import CurrentAuthContext
from app.services.user_analytics import track_report_created, track_signin


def test_activity_logs_exclude_email_and_candidate_name(caplog, monkeypatch):
    sensitive_email = "private-candidate@example.test"
    analytics_logger = logging.getLogger("resumeiq.analytics")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)
    context = cast(
        CurrentAuthContext,
        SimpleNamespace(user=SimpleNamespace(id="user-123", email=sensitive_email)),
    )

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        track_signin(context)
        track_report_created("user-123", "report-456")

    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "event=signin user_id=user-123" in messages
    assert "event=report_created user_id=user-123 report_id=report-456" in messages
    assert sensitive_email not in messages
    assert "email=" not in messages
    assert "candidate=" not in messages