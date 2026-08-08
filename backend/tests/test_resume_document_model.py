"""Persistence tests for owner-scoped structured resume documents."""
from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app import models  # noqa: F401 - register all model metadata
from app.database import Base
from app.models import Analysis, ResumeDocument
from app.services.auth_sessions import HostedIdentity, get_or_create_user


def _session(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'resume-document.db'}")
    Base.metadata.create_all(bind=engine)
    return engine, sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)()


def _analysis(db, subject: str = "resume-owner") -> tuple[Analysis, str]:
    user = get_or_create_user(
        db,
        HostedIdentity(issuer="https://issuer.example.test", subject=subject),
    )
    analysis = Analysis(
        id=f"analysis-{subject}"[:32],
        user_id=user.id,
        candidate_name="Resume Owner",
        result={"summary": "Private report"},
    )
    db.add(analysis)
    db.flush()
    return analysis, user.id


def test_resume_document_defaults_and_private_payloads(tmp_path):
    engine, db = _session(tmp_path)
    try:
        analysis, user_id = _analysis(db)
        document = ResumeDocument(
            id="resume-document-1",
            analysis_id=analysis.id,
            user_id=user_id,
            source_data={"contact": {"full_name": "Resume Owner"}},
            proposals=[{"id": "proposal-1", "grounding": "source_grounded"}],
        )
        db.add(document)
        db.commit()
        db.refresh(document)

        assert document.template_version == "standard-v2"
        assert document.version == 1
        assert document.saved_data is None
        assert document.saved_decisions is None
        assert document.proposals[0]["id"] == "proposal-1"
    finally:
        db.close()
        engine.dispose()


def test_only_one_resume_document_can_belong_to_an_analysis(tmp_path):
    engine, db = _session(tmp_path)
    try:
        analysis, user_id = _analysis(db)
        db.add_all(
            [
                ResumeDocument(
                    id="resume-document-1",
                    analysis_id=analysis.id,
                    user_id=user_id,
                    source_data={"contact": {"full_name": "Resume Owner"}},
                    proposals=[],
                ),
                ResumeDocument(
                    id="resume-document-2",
                    analysis_id=analysis.id,
                    user_id=user_id,
                    source_data={"contact": {"full_name": "Resume Owner"}},
                    proposals=[],
                ),
            ]
        )

        try:
            db.commit()
        except IntegrityError:
            db.rollback()
        else:
            raise AssertionError("duplicate resume documents should violate the unique constraint")
    finally:
        db.close()
        engine.dispose()