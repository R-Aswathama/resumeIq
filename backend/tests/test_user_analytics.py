"""Activity telemetry keeps useful event metadata without direct identity fields."""
from __future__ import annotations

import logging
from types import SimpleNamespace
from typing import cast

from app.auth import CurrentAuthContext
from app.services.user_analytics import (
    track_guest_pdf_generated,
    track_guest_report_analyzed,
    track_guest_resume_created,
    track_report_created,
    track_resume_presentation,
    track_signin,
)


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


def test_presentation_event_logs_bounded_custom_style(caplog, monkeypatch):
    analytics_logger = logging.getLogger("resumeiq.analytics")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        track_resume_presentation(
            "user-123",
            "resume-789",
            "compact",
            True,
            font_family="source-sans",
            density="spacious",
            margin="narrow",
            heading_style="clean",
            accent_color="teal",
            contact_icons=False,
        )

    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert (
        "event=resume_presentation_saved user_id=user-123 resume_id=resume-789 "
        "template_id=compact customized=True font_family=source-sans density=spacious "
        "margin=narrow heading_style=clean accent_color=teal contact_icons=False"
    ) in messages


def test_presentation_event_omits_style_fields_for_layout_default(caplog, monkeypatch):
    analytics_logger = logging.getLogger("resumeiq.analytics")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        track_resume_presentation("user-123", "resume-789", "professional", False)

    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert (
        "event=resume_presentation_saved user_id=user-123 resume_id=resume-789 "
        "template_id=professional customized=False font_family=- density=- margin=- "
        "heading_style=- accent_color=- contact_icons=-"
    ) in messages


def test_guest_activity_logs_carry_no_identifiers(caplog, monkeypatch):
    analytics_logger = logging.getLogger("resumeiq.analytics")
    monkeypatch.setattr(analytics_logger, "disabled", False)
    monkeypatch.setattr(analytics_logger, "propagate", True)

    with caplog.at_level(logging.INFO, logger="resumeiq.analytics"):
        track_guest_resume_created("scratch")
        track_guest_pdf_generated(1)
        track_guest_report_analyzed("mock", 82.0)

    messages = "\n".join(record.getMessage() for record in caplog.records)
    assert "event=guest_resume_created method=scratch" in messages
    assert "event=guest_pdf_generated page_count=1" in messages
    assert "event=guest_report_analyzed provider=mock ats_score=82.0" in messages
    assert "user_id=" not in messages
    assert "resume_id=" not in messages


def test_guest_activity_persists_counter_event():
    from app.database import SessionLocal
    from app.models.guest_activity import GuestActivityEvent
    from app.services.user_analytics import record_guest_activity

    with SessionLocal() as db:
        initial_count = db.query(GuestActivityEvent).filter(GuestActivityEvent.event_type == "test_counter").count()
        record_guest_activity("test_counter")
        updated_count = db.query(GuestActivityEvent).filter(GuestActivityEvent.event_type == "test_counter").count()
        assert updated_count == initial_count + 1