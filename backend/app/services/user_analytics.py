"""User activity analytics and monitoring.

Tracks daily active users, feature usage, and key events for business metrics.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Literal
import uuid

if TYPE_CHECKING:
    from sqlalchemy.orm import Session

from app.auth import CurrentAuthContext

logger = logging.getLogger("resumeiq.analytics")

from ..observability import install_trace_log_filter  # noqa: E402

install_trace_log_filter()


class UserActivityTracker:
    """Track user activities for daily/weekly/monthly reporting."""

    @staticmethod
    def log_user_signin(context: CurrentAuthContext) -> None:
        """Log when a user signs in."""
        logger.info(
            "user_event event=signin user_id=%s timestamp=%s",
            context.user.id,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_report_created(user_id: str, report_id: str) -> None:
        """Log when a user creates a readiness report."""
        logger.info(
            "user_event event=report_created user_id=%s report_id=%s timestamp=%s",
            user_id,
            report_id,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_report_analyzed(
        user_id: str,
        report_id: str,
        provider: str,
        ats_score: float,
        execution_time_ms: float,
    ) -> None:
        """Log when a report is analyzed with AI."""
        logger.info(
            "user_event event=report_analyzed user_id=%s report_id=%s provider=%s ats_score=%s "
            "execution_time_ms=%.1f timestamp=%s",
            user_id,
            report_id,
            provider,
            ats_score,
            execution_time_ms,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_resume_editor_opened(
        user_id: str,
        resume_id: str,
        source: Literal["standalone", "report"],
    ) -> None:
        """Log when a user opens the resume editor."""
        logger.info(
            "user_event event=resume_editor_opened user_id=%s resume_id=%s source=%s timestamp=%s",
            user_id,
            resume_id,
            source,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_resume_saved(user_id: str, resume_id: str, sections_modified: int) -> None:
        """Log when a user saves resume changes."""
        logger.info(
            "user_event event=resume_saved user_id=%s resume_id=%s sections_modified=%d timestamp=%s",
            user_id,
            resume_id,
            sections_modified,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_resume_presentation_saved(
        user_id: str,
        resume_id: str,
        template_id: str,
        customized: bool,
        *,
        font_family: str | None = None,
        density: str | None = None,
        margin: str | int | float | None = None,
        heading_style: str | None = None,
        accent_color: str | None = None,
        contact_icons: bool | None = None,
        header_alignment: str | None = None,
        font_size: str | int | float | None = None,
    ) -> None:
        """Log the bounded layout/style saved with a resume. Fields are fixed enums only."""
        extra_suffix = ""
        extra_args: list[object] = []
        if header_alignment is not None or font_size is not None:
            extra_suffix = " header_alignment=%s font_size=%s"
            extra_args.extend((header_alignment or "-", font_size or "-"))
        logger.info(
            "user_event event=resume_presentation_saved user_id=%s resume_id=%s "
            "template_id=%s customized=%s font_family=%s density=%s margin=%s "
            "heading_style=%s accent_color=%s contact_icons=%s"
            f"{extra_suffix} timestamp=%s",
            user_id,
            resume_id,
            template_id,
            customized,
            font_family or "-",
            density or "-",
            margin or "-",
            heading_style or "-",
            accent_color or "-",
            "-" if contact_icons is None else contact_icons,
            *extra_args,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_job_guidance_requested(
        user_id: str,
        resume_id: str,
        job_source: Literal["url", "text"],
        ats_score: float,
    ) -> None:
        """Log when a user requests AI job guidance/ATS tailoring."""
        logger.info(
            "user_event event=job_guidance_requested user_id=%s resume_id=%s job_source=%s "
            "ats_score=%s timestamp=%s",
            user_id,
            resume_id,
            job_source,
            ats_score,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_ai_suggestion_applied(
        user_id: str,
        resume_id: str,
        section: str,
        suggestion_type: Literal["addition", "improvement"],
    ) -> None:
        """Log when a user applies an AI suggestion."""
        logger.info(
            "user_event event=suggestion_applied user_id=%s resume_id=%s section=%s type=%s timestamp=%s",
            user_id,
            resume_id,
            section,
            suggestion_type,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_pdf_generated(user_id: str, resume_id: str, page_count: int) -> None:
        """Log when a user generates a PDF."""
        logger.info(
            "user_event event=pdf_generated user_id=%s resume_id=%s page_count=%d timestamp=%s",
            user_id,
            resume_id,
            page_count,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_report_shared(user_id: str, report_id: str, share_type: str) -> None:
        """Log when a user shares a report."""
        logger.info(
            "user_event event=report_shared user_id=%s report_id=%s share_type=%s timestamp=%s",
            user_id,
            report_id,
            share_type,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_ai_provider_error(error_type: str, provider: str, context: str = "") -> None:
        """Log AI provider failures for monitoring."""
        logger.warning(
            "ai_event event=provider_error error_type=%s provider=%s context=%s timestamp=%s",
            error_type,
            provider,
            context,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_rate_limit_hit(user_id: str, endpoint: str) -> None:
        """Log when a user hits rate limit."""
        logger.warning(
            "security_event event=rate_limit_hit user_id=%s endpoint=%s timestamp=%s",
            user_id,
            endpoint,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_guest_resume_created(method: Literal["scratch", "import"]) -> None:
        """Log when a guest starts a resume without an account. No identifiers recorded."""
        logger.info(
            "user_event event=guest_resume_created method=%s timestamp=%s",
            method,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_guest_pdf_generated(page_count: int) -> None:
        """Log when a guest downloads a resume PDF. No identifiers recorded."""
        logger.info(
            "user_event event=guest_pdf_generated page_count=%d timestamp=%s",
            page_count,
            datetime.now(timezone.utc).isoformat(),
        )

    @staticmethod
    def log_guest_report_analyzed(provider: str, ats_score: float) -> None:
        """Log when a guest runs a job-fit analysis. No identifiers recorded."""
        logger.info(
            "user_event event=guest_report_analyzed provider=%s ats_score=%s timestamp=%s",
            provider,
            ats_score,
            datetime.now(timezone.utc).isoformat(),
        )


# Convenience functions for quick access
def track_signin(context: CurrentAuthContext) -> None:
    """Track user sign-in event."""
    UserActivityTracker.log_user_signin(context)


def track_report_created(user_id: str, report_id: str) -> None:
    """Track report creation."""
    UserActivityTracker.log_report_created(user_id, report_id)


def track_report_analyzed(
    user_id: str,
    report_id: str,
    provider: str,
    ats_score: float,
    execution_time_ms: float,
) -> None:
    """Track report analysis."""
    UserActivityTracker.log_report_analyzed(user_id, report_id, provider, ats_score, execution_time_ms)


def track_resume_editor_opened(user_id: str, resume_id: str, source: Literal["standalone", "report"]) -> None:
    """Track resume editor open."""
    UserActivityTracker.log_resume_editor_opened(user_id, resume_id, source)


def track_resume_saved(user_id: str, resume_id: str, sections_modified: int) -> None:
    """Track resume save."""
    UserActivityTracker.log_resume_saved(user_id, resume_id, sections_modified)


def track_resume_presentation(
    user_id: str,
    resume_id: str,
    template_id: str,
    customized: bool,
    *,
    font_family: str | None = None,
    density: str | None = None,
    margin: str | int | float | None = None,
    heading_style: str | None = None,
    accent_color: str | None = None,
    contact_icons: bool | None = None,
    header_alignment: str | None = None,
    font_size: str | int | float | None = None,
) -> None:
    """Track the bounded resume layout/style an owner saved."""
    UserActivityTracker.log_resume_presentation_saved(
        user_id,
        resume_id,
        template_id,
        customized,
        font_family=font_family,
        density=density,
        margin=margin,
        heading_style=heading_style,
        accent_color=accent_color,
        contact_icons=contact_icons,
        header_alignment=header_alignment,
        font_size=font_size,
    )


def track_job_guidance(user_id: str, resume_id: str, job_source: Literal["url", "text"], ats_score: float) -> None:
    """Track job guidance request."""
    UserActivityTracker.log_job_guidance_requested(user_id, resume_id, job_source, ats_score)


def track_suggestion_applied(
    user_id: str,
    resume_id: str,
    section: str,
    suggestion_type: Literal["addition", "improvement"],
) -> None:
    """Track suggestion application."""
    UserActivityTracker.log_ai_suggestion_applied(user_id, resume_id, section, suggestion_type)


def track_pdf_generated(user_id: str, resume_id: str, page_count: int) -> None:
    """Track PDF generation."""
    UserActivityTracker.log_pdf_generated(user_id, resume_id, page_count)


def track_report_shared(user_id: str, report_id: str, share_type: str) -> None:
    """Track report sharing."""
    UserActivityTracker.log_report_shared(user_id, report_id, share_type)


def record_guest_activity(event_type: str) -> None:
    """Persist an anonymized unauthenticated activity event counter."""
    try:
        from app.database import SessionLocal
        from app.models.guest_activity import GuestActivityEvent

        event = GuestActivityEvent(
            id=uuid.uuid4().hex,
            event_type=event_type,
            created_at=datetime.now(timezone.utc),
        )
        with SessionLocal() as session:
            session.add(event)
            session.commit()
    except Exception as exc:  # pragma: no cover - non-fatal telemetry
        logger.warning("Failed to record guest activity event (%s): %s", event_type, exc)


def track_guest_resume_created(method: Literal["scratch", "import"]) -> None:
    """Track guest resume creation."""
    UserActivityTracker.log_guest_resume_created(method)
    record_guest_activity(f"resume_created_{method}")


def track_guest_pdf_generated(page_count: int) -> None:
    """Track guest PDF generation."""
    UserActivityTracker.log_guest_pdf_generated(page_count)
    record_guest_activity("pdf_generated")


def track_guest_report_analyzed(provider: str, ats_score: float) -> None:
    """Track guest job-fit analysis."""
    UserActivityTracker.log_guest_report_analyzed(provider, ats_score)
    record_guest_activity("report_analyzed")


def track_suggestion_quality(
    *,
    evaluator: str,
    evaluated_count: int,
    verified_count: int,
    needs_review_count: int,
    rejected_count: int,
    unverified_count: int,
    latency_ms: int | None,
) -> None:
    """Emit aggregate quality metrics without source documents or suggestion text."""
    logger.info(
        "quality_event event=suggestion_quality evaluator=%s evaluated=%s verified=%s "
        "needs_review=%s rejected=%s unverified=%s latency_ms=%s",
        evaluator,
        evaluated_count,
        verified_count,
        needs_review_count,
        rejected_count,
        unverified_count,
        latency_ms,
    )


def track_suggestion_feedback(action: str) -> None:
    """Count feedback without recording a report, account, or recommendation contents."""
    logger.info("quality_event event=suggestion_feedback action=%s", action)


def track_report_review_event(report_id: str, event: Literal["first_review", "accepted_edit", "pdf_export", "docx_export"]) -> None:
    logger.info("report_review event=%s report_id=%s", event, report_id)
