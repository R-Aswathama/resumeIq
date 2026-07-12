"""Report retrieval — a report is shareable by its unguessable id (like an unlisted link).

There is intentionally NO listing endpoint: exposing all reports would leak every candidate's
name/company to anyone. Per-user report listings belong behind authentication.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Analysis
from app.schemas import AnalysisResponse, AnalysisResult
from app.services.report_ttl import expiry_cutoff

router = APIRouter(tags=["reports"])


@router.get("/reports/{report_id}", response_model=AnalysisResponse)
def get_report(report_id: str, db: Session = Depends(get_db)) -> AnalysisResponse:
    row = (
        db.query(Analysis)
        .filter(Analysis.id == report_id, Analysis.created_at >= expiry_cutoff())
        .first()
    )
    if row is None:
        raise HTTPException(status_code=404, detail="This report was not found or the link has expired.")
    return AnalysisResponse(
        id=row.id,
        created_at=row.created_at,
        provider=row.provider,
        result=AnalysisResult.model_validate(row.result),
    )
