from fastapi import APIRouter

from app.api.routes_analysis import router as analysis_router
from app.api.routes_auth import router as auth_router
from app.api.routes_feedback import router as feedback_router
from app.api.routes_jobs import router as jobs_router
from app.api.routes_meta import router as meta_router
from app.api.routes_reports import router as reports_router
from app.api.routes_resume import router as resume_router
from app.api.routes_vault import router as vault_router

api_router = APIRouter()
api_router.include_router(meta_router)
api_router.include_router(auth_router)
api_router.include_router(analysis_router)
api_router.include_router(feedback_router)
api_router.include_router(jobs_router)
api_router.include_router(reports_router)
api_router.include_router(resume_router)
api_router.include_router(vault_router)

__all__ = ["api_router"]
