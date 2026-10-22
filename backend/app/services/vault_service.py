"""Business logic for the Career Vault and AI Resume Upgrade Engine."""
from __future__ import annotations

import logging
import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.ai import get_provider
from app.ai.provider import LLMProvider
from app.models.career_vault import CareerVault
from app.schemas.resume import StructuredResume
from app.schemas.vault import (
    BulletUpgrade,
    CareerVaultResponse,
    MetricPrompt,
    VaultAddition,
    VaultImportResponse,
    VaultPolishResponse,
    VaultUpgradeResponse,
)
from app.services.sanitize import scan_for_injection

logger = logging.getLogger("resumeiq.vault")


def get_user_vault(db: Session, user_id: str) -> CareerVault | None:
    """Retrieve the user's Career Vault, if one exists."""
    return db.query(CareerVault).filter(CareerVault.user_id == user_id).one_or_none()


def save_user_vault(db: Session, user_id: str, raw_content: str) -> CareerVault:
    """Create or update the user's Career Vault."""
    vault = get_user_vault(db, user_id)
    if vault is None:
        vault = CareerVault(
            id=uuid.uuid4().hex,
            user_id=user_id,
            raw_content=raw_content,
        )
        db.add(vault)
    else:
        vault.raw_content = raw_content

    db.commit()
    db.refresh(vault)
    logger.info(
        "Career vault saved: user_id=%s length=%d",
        user_id,
        len(raw_content),
    )
    return vault


async def run_vault_upgrade(
    *,
    db: Session,
    user_id: str,
    resume: StructuredResume,
    target_role: str | None = None,
    job_description: str | None = None,
    provider: LLMProvider | None = None,
) -> VaultUpgradeResponse:
    """Upgrade resume draft bullets using math and metrics from the candidate's Career Vault."""
    vault = get_user_vault(db, user_id)
    vault_text = (vault.raw_content if vault else "").strip()
    word_count = len(vault_text.split()) if vault_text else 0

    if not vault_text:
        return VaultUpgradeResponse(
            upgrades=[],
            recommended_additions=[],
            metric_prompts=[
                MetricPrompt(
                    project_name="Empty Career Vault",
                    question="Your Career Vault is empty. Add your raw project notes, performance review accomplishments, and metrics so we can upgrade your resume bullets!",
                    suggested_metric_types=["percentages", "latency / scale", "dollar impact", "team size"],
                )
            ],
            vault_word_count=0,
        )

    injection_flags = scan_for_injection(vault_text)
    if injection_flags:
        logger.warning(
            "Ignoring possible prompt-injection content in Career Vault for user_id=%s: %s",
            user_id,
            injection_flags[:5],
        )

    llm = provider or get_provider()
    resume_data = resume.model_dump(mode="json")

    try:
        raw_result = await llm.upgrade_resume_with_vault(
            resume_data=resume_data,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=job_description,
        )
    except Exception as exc:
        logger.exception("AI vault upgrade generation failed: %s", exc)
        raise

    upgrades_raw = raw_result.get("upgrades") or []
    additions_raw = raw_result.get("recommended_additions") or []
    prompts_raw = raw_result.get("metric_prompts") or []

    upgrades = []
    for item in upgrades_raw:
        if isinstance(item, dict) and item.get("original") and item.get("improved"):
            upgrades.append(
                BulletUpgrade(
                    bullet_id=item.get("bullet_id"),
                    section=item.get("section", "experience"),
                    entry_title=item.get("entry_title"),
                    original=item["original"],
                    improved=item["improved"],
                    metrics_added=item.get("metrics_added") or [],
                    jd_alignment_reason=item.get("jd_alignment_reason") or "",
                    vault_source_excerpt=item.get("vault_source_excerpt") or "",
                    matched_jd_requirement=item.get("matched_jd_requirement") or item.get("jd_alignment_reason") or "",
                )
            )

    additions = []
    for item in additions_raw:
        if isinstance(item, dict) and item.get("bullet"):
            additions.append(
                VaultAddition(
                    section=item.get("section", "projects"),
                    entry_title=item.get("entry_title") or "Vault Highlight",
                    bullet=item["bullet"],
                    reason=item.get("reason") or "High-impact achievement from career vault.",
                    matched_jd_requirement=item.get("matched_jd_requirement") or item.get("reason") or "",
                )
            )

    prompts = []
    for item in prompts_raw:
        if isinstance(item, dict) and item.get("question"):
            prompts.append(
                MetricPrompt(
                    project_name=item.get("project_name") or "Key Initiative",
                    question=item["question"],
                    suggested_metric_types=item.get("suggested_metric_types") or [],
                )
            )

    return VaultUpgradeResponse(
        upgrades=upgrades,
        recommended_additions=additions,
        metric_prompts=prompts,
        vault_word_count=word_count,
    )


async def run_vault_polish(
    *,
    raw_content: str,
    provider: LLMProvider | None = None,
) -> VaultPolishResponse:
    """Strip code snippets, stack traces, and noise; organize vault notes into clean Markdown."""
    cleaned = raw_content.strip()
    if not cleaned:
        return VaultPolishResponse(
            polished_content="",
            original_word_count=0,
            polished_word_count=0,
            reduction_percentage=0.0,
            removed_code_blocks_count=0,
            summary="Career Vault was empty.",
        )

    orig_word_count = len(cleaned.split())
    llm = provider or get_provider()

    try:
        raw_result = await llm.polish_career_vault(vault_text=cleaned)
    except Exception as exc:
        logger.exception("AI vault polish failed: %s", exc)
        raise

    polished_text = (raw_result.get("polished_content") or "").strip()
    polished_word_count = len(polished_text.split()) if polished_text else 0
    removed_code_blocks = int(raw_result.get("removed_code_blocks_count") or 0)
    summary = raw_result.get("summary") or "Cleaned and formatted vault notes into structured markdown."

    reduction = 0.0
    if orig_word_count > 0:
        raw_reduction = (1.0 - (polished_word_count / orig_word_count)) * 100.0
        reduction = round(max(0.0, raw_reduction), 1)

    return VaultPolishResponse(
        polished_content=polished_text,
        original_word_count=orig_word_count,
        polished_word_count=polished_word_count,
        reduction_percentage=reduction,
        removed_code_blocks_count=removed_code_blocks,
        summary=summary,
    )


def import_vault_document(*, filename: str, file_bytes: bytes) -> VaultImportResponse:
    """Extract plain text from an uploaded document (PDF, DOCX, TXT, MD) for the Career Vault."""
    from app.services.resume_parser import extract_text

    text = extract_text(filename, file_bytes)
    return VaultImportResponse(
        extracted_text=text,
        filename=filename,
        character_count=len(text),
        word_count=len(text.split()),
    )

