"""Career Vault and AI Resume Upgrade API endpoints."""
from __future__ import annotations

import logging
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.auth import CurrentAuthContext, require_csrf, require_current_auth_context
from app.database import get_db
from app.schemas.vault import (
    CareerVaultResponse,
    CareerVaultUpdateRequest,
    VaultUpgradeRequest,
    VaultUpgradeResponse,
)
from app.services.ratelimit import rate_limit_analyze
from app.services.vault_service import get_user_vault, run_vault_upgrade, save_user_vault

router = APIRouter(prefix="/vault", tags=["vault"])
logger = logging.getLogger("resumeiq.api.vault")


@router.get("", response_model=CareerVaultResponse)
def get_vault(
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CareerVaultResponse:
    """Retrieve the authenticated user's Career Vault."""
    vault = get_user_vault(db, auth_context.user.id)
    if vault is None:
        return CareerVaultResponse(raw_content="", updated_at=None)
    return CareerVaultResponse(raw_content=vault.raw_content, updated_at=vault.updated_at)


@router.put("", response_model=CareerVaultResponse)
def update_vault(
    payload: CareerVaultUpdateRequest,
    request: Request,
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> CareerVaultResponse:
    """Update or initialize the authenticated user's Career Vault."""
    require_csrf(request, auth_context)
    vault = save_user_vault(db, auth_context.user.id, payload.raw_content)
    return CareerVaultResponse(raw_content=vault.raw_content, updated_at=vault.updated_at)


@router.post("/upgrade-resume", response_model=VaultUpgradeResponse)
async def upgrade_resume(
    payload: VaultUpgradeRequest,
    request: Request,
    _rate_limited: None = Depends(rate_limit_analyze),
    auth_context: CurrentAuthContext = Depends(require_current_auth_context),
    db: Session = Depends(get_db),
) -> VaultUpgradeResponse:
    """Cross-reference the active resume draft with the Career Vault to inject quantifiable metrics."""
    require_csrf(request, auth_context)
    return await run_vault_upgrade(
        db=db,
        user_id=auth_context.user.id,
        resume=payload.resume,
        target_role=payload.target_role,
        job_description=payload.job_description,
    )
