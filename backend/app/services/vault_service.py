"""Business logic for the Career Vault and AI Resume Upgrade Engine."""
from __future__ import annotations

from difflib import SequenceMatcher
from hashlib import sha256
import logging
import re
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from app.ai import get_provider
from app.ai.provider import LLMProvider
from app.models.career_vault import CareerVault, VaultDocumentImport
from app.schemas.resume import ResumeLink, StructuredResume
from app.schemas.vault import (
    BulletUpgrade,
    CareerVaultResponse,
    DuplicateBulletProposal,
    InlineBulletRewriteResponse,
    InlineSummaryDraftResponse,
    MetricAnswerItem,
    MetricPrompt,
    MetricQuestionPrompt,
    PlatformKey,
    PlatformProfileStats,
    PlatformSyncRequest,
    PlatformSyncResponse,
    SkillGroupSuggestion,
    SuggestSkillsResponse,
    SuggestedVaultSkill,
    TrimBulletsResponse,
    TrimmedBulletProposal,
    VAULT_CONTENT_LIMIT,
    VaultAddition,
    VaultDocumentAppendResponse,
    VaultAppendItem,
    VaultAppendResponse,
    VaultGenerateResumeResponse,
    VaultImportResponse,
    VaultMetricEnrichResponse,
    VaultMetricScanResponse,
    VaultPolishResponse,
    VaultRecord,
    VaultRecordCreateRequest,
    VaultRecordUpdateRequest,
    VaultUpgradeResponse,
    WeakVaultBullet,
)
from app.services.platform_sync import (
    PLATFORM_DEFAULTS,
    PlatformSyncError,
    _slugify_repo,
    build_synced_dsa_record,
    compute_topic_mastery,
    default_platform_profiles,
    make_account_id,
    sync_atcoder,
    sync_codechef,
    sync_codeforces,
    sync_gfg,
    sync_github,
    sync_hackerearth,
    sync_hackerrank,
    sync_leetcode,
)
from app.services.sanitize import scan_for_injection

logger = logging.getLogger("resumeiq.vault")


def get_user_vault(db: Session, user_id: str) -> CareerVault | None:
    """Retrieve the user's Career Vault, if one exists."""
    return db.query(CareerVault).filter(CareerVault.user_id == user_id).one_or_none()


def _get_or_create_vault(db: Session, user_id: str) -> CareerVault:
    vault = get_user_vault(db, user_id)
    if vault is None:
        vault = CareerVault(
            id=uuid.uuid4().hex,
            user_id=user_id,
            raw_content="",
            records_json=[],
            platforms_json={},
            topic_mastery_json={},
        )
        db.add(vault)
    return vault


def _parse_vault_records(vault: CareerVault | None) -> list[VaultRecord]:
    raw_items = getattr(vault, "records_json", None) or []
    records: list[VaultRecord] = []
    for item in raw_items:
        if not isinstance(item, dict):
            continue
        try:
            records.append(VaultRecord.model_validate(item))
        except Exception:
            continue
    return records


def _parse_vault_accounts(vault: CareerVault | None) -> list[PlatformProfileStats]:
    """Load connected accounts from multi-account list or migrate legacy per-platform dict seamlessly."""
    raw_platforms = getattr(vault, "platforms_json", None)
    if not raw_platforms:
        return []

    raw_list: list[Any] = []
    if isinstance(raw_platforms, list):
        raw_list = raw_platforms
    elif isinstance(raw_platforms, dict):
        if isinstance(raw_platforms.get("accounts"), list):
            raw_list = raw_platforms["accounts"]
        else:
            # Legacy single-account-per-platform dictionary migration
            for key, value in raw_platforms.items():
                if key in PLATFORM_DEFAULTS and isinstance(value, dict) and value.get("connected"):
                    raw_list.append(value)

    accounts: list[PlatformProfileStats] = []
    seen_ids: set[str] = set()
    for entry in raw_list:
        if not isinstance(entry, dict):
            continue
        try:
            parsed = PlatformProfileStats.model_validate(entry)
        except Exception:
            continue
        if not parsed.connected or not parsed.handle.strip():
            continue
        acc_id = parsed.account_id or make_account_id(parsed.platform, parsed.handle)
        if acc_id in seen_ids:
            continue
        seen_ids.add(acc_id)
        accounts.append(parsed.model_copy(update={"account_id": acc_id}))
    return accounts


def _accounts_to_legacy_map(accounts: list[PlatformProfileStats]) -> dict[str, PlatformProfileStats]:
    """Populate backward-compatible per-platform summary map from connected accounts."""
    profiles = default_platform_profiles()
    for acc in accounts:
        existing = profiles.get(acc.platform)
        if existing is None or not existing.connected:
            profiles[acc.platform] = acc
        else:
            # Keep the higher-rated / more-solved account in the legacy single-slot summary
            cur_score = (existing.rating or existing.contest_rating or 0, existing.solved_count or 0)
            new_score = (acc.rating or acc.contest_rating or 0, acc.solved_count or 0)
            if new_score >= cur_score:
                profiles[acc.platform] = acc
    return profiles


def build_career_vault_response(vault: CareerVault | None) -> CareerVaultResponse:
    """Serialize a CareerVault ORM record into the full structured API response."""
    records = _parse_vault_records(vault)
    accounts = _parse_vault_accounts(vault)
    platforms = _accounts_to_legacy_map(accounts)
    stored_mastery = getattr(vault, "topic_mastery_json", None)
    if isinstance(stored_mastery, dict) and stored_mastery:
        topic_mastery = {str(k): int(v) for k, v in stored_mastery.items() if isinstance(v, (int, float))}
    else:
        topic_mastery = compute_topic_mastery(accounts, records)

    raw_content = vault.raw_content if vault else ""
    return CareerVaultResponse(
        revision=_notes_revision(raw_content),
        raw_content=raw_content,
        updated_at=vault.updated_at if vault else None,
        records=records,
        accounts=accounts,
        platforms=platforms,
        topic_mastery=topic_mastery,
    )


def compose_vault_context(vault: CareerVault | None, *, resume_selected_only: bool = False) -> str:
    """Combine Markdown vault notes with structured Career Vault records for AI prompts."""
    if vault is None:
        return ""
    raw = (getattr(vault, "raw_content", "") or "").strip()
    raw_records = getattr(vault, "records_json", None) or []
    extra_lines: list[str] = []
    raw_lower = raw.lower()
    for item in raw_records:
        if not isinstance(item, dict):
            continue
        if resume_selected_only and item.get("in_resume") is False:
            continue
        bullet = str(item.get("bullet") or "").strip()
        if not bullet or bullet.lower() in raw_lower:
            continue
        title = str(item.get("title") or "").strip()
        category = str(item.get("category") or "General").strip()
        source = str(item.get("source") or "").strip()
        meta = f"{category}, {source}" if source else category
        extra_lines.append(f"• {title} ({meta}):\n  - {bullet}")
    if not extra_lines:
        return raw
    structured_block = "## Career Vault Records\n" + "\n".join(extra_lines)
    return f"{raw}\n\n{structured_block}".strip() if raw else structured_block


def create_vault_record(db: Session, user_id: str, payload: VaultRecordCreateRequest) -> VaultRecord:
    """Create and persist a structured Career Vault record."""
    vault = _get_or_create_vault(db, user_id)
    records = _parse_vault_records(vault)
    accounts = _parse_vault_accounts(vault)
    clean_tags = [t.strip() for t in payload.tags if t.strip()][:12] or [payload.category]
    record = VaultRecord(
        id=f"vr_{uuid.uuid4().hex[:12]}",
        category=payload.category,
        title=payload.title.strip(),
        source=payload.source.strip() or "Manual Entry",
        metric=payload.metric.strip(),
        bullet=payload.bullet.strip(),
        tags=clean_tags,
        verified=False,
        in_resume=payload.in_resume,
        created_at=datetime.now(timezone.utc),
    )
    updated_records = [record, *records]
    vault.records_json = [r.model_dump(mode="json") for r in updated_records]
    vault.topic_mastery_json = compute_topic_mastery(accounts, updated_records)
    vault.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(vault)
    logger.info("Career vault record created: user_id=%s category=%s", user_id, record.category)
    return record


def update_vault_record(
    db: Session,
    user_id: str,
    record_id: str,
    payload: VaultRecordUpdateRequest,
) -> VaultRecord | None:
    """Update fields on an existing structured Career Vault record."""
    vault = get_user_vault(db, user_id)
    if vault is None:
        return None
    records = _parse_vault_records(vault)
    accounts = _parse_vault_accounts(vault)
    target_idx = next((idx for idx, r in enumerate(records) if r.id == record_id), None)
    if target_idx is None:
        return None

    current = records[target_idx]
    updates: dict[str, Any] = {}
    if payload.category is not None:
        updates["category"] = payload.category
    if payload.title is not None:
        updates["title"] = payload.title.strip()
    if payload.source is not None:
        updates["source"] = payload.source.strip()
    if payload.metric is not None:
        updates["metric"] = payload.metric.strip()
    if payload.bullet is not None:
        updates["bullet"] = payload.bullet.strip()
    if payload.tags is not None:
        updates["tags"] = [t.strip() for t in payload.tags if t.strip()][:12]
    if payload.in_resume is not None:
        updates["in_resume"] = payload.in_resume

    updated = current.model_copy(update=updates)
    records[target_idx] = updated
    vault.records_json = [r.model_dump(mode="json") for r in records]
    vault.topic_mastery_json = compute_topic_mastery(accounts, records)
    vault.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(vault)
    return updated


def delete_vault_record(db: Session, user_id: str, record_id: str) -> bool:
    """Remove a structured Career Vault record by ID."""
    vault = get_user_vault(db, user_id)
    if vault is None:
        return False
    records = _parse_vault_records(vault)
    remaining = [r for r in records if r.id != record_id]
    if len(remaining) == len(records):
        return False
    accounts = _parse_vault_accounts(vault)
    vault.records_json = [r.model_dump(mode="json") for r in remaining]
    vault.topic_mastery_json = compute_topic_mastery(accounts, remaining)
    vault.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(vault)
    logger.info("Career vault record deleted: user_id=%s remaining=%d", user_id, len(remaining))
    return True


async def sync_vault_platform(
    db: Session,
    user_id: str,
    platform: PlatformKey,
    payload: PlatformSyncRequest,
) -> PlatformSyncResponse:
    """Sync a coding or engineering platform handle and persist multi-account stats, Topic Mastery, and Vault records."""
    vault = _get_or_create_vault(db, user_id)
    accounts = _parse_vault_accounts(vault)
    candidate_id = make_account_id(platform, payload.handle)

    if not payload.allow_resync and any(acc.account_id == candidate_id for acc in accounts):
        clean_label = payload.handle.strip().lstrip("@")
        raise PlatformSyncError(
            f"{PLATFORM_DEFAULTS[platform]['name']} account '@{clean_label}' is already connected.",
            status_code=409,
        )

    synced_live = True
    warning: str | None = None
    extra_records: list[VaultRecord] = []

    if platform == "codeforces":
        profile = await sync_codeforces(payload.handle)
    elif platform == "leetcode":
        profile = await sync_leetcode(payload.handle)
    elif platform == "atcoder":
        profile = await sync_atcoder(payload.handle)
    elif platform == "codechef":
        profile, synced_live, warning = await sync_codechef(
            payload.handle,
            manual_rating=payload.manual_rating,
            manual_solved_count=payload.manual_solved_count,
            manual_stars=payload.manual_stars,
        )
    elif platform == "hackerrank":
        profile, synced_live, warning = await sync_hackerrank(
            payload.handle,
            manual_solved_count=payload.manual_solved_count,
            manual_stars=payload.manual_stars,
        )
    elif platform == "hackerearth":
        profile, synced_live, warning = await sync_hackerearth(
            payload.handle,
            manual_rating=payload.manual_rating,
            manual_solved_count=payload.manual_solved_count,
            manual_stars=payload.manual_stars,
        )
    elif platform == "github":
        profile, extra_records = await sync_github(payload.handle)
    else:
        profile, synced_live, warning = await sync_gfg(
            payload.handle,
            manual_solved_count=payload.manual_solved_count,
            manual_coding_score=payload.manual_coding_score,
            manual_institute_rank=payload.manual_institute_rank,
        )

    acc_id = make_account_id(platform, profile.handle)
    profile = profile.model_copy(update={"account_id": acc_id})

    existing_acc_idx = next((idx for idx, a in enumerate(accounts) if a.account_id == acc_id), None)
    if existing_acc_idx is not None:
        accounts[existing_acc_idx] = profile
    else:
        accounts = [profile, *accounts]

    records = _parse_vault_records(vault)
    existing_in_resume = {r.id: r.in_resume for r in records}
    synced_records_out: list[VaultRecord] = []

    dsa_record = build_synced_dsa_record(accounts)
    records = [r for r in records if r.id != "v-dsa-synced"]
    if dsa_record is not None:
        if dsa_record.id in existing_in_resume:
            dsa_record = dsa_record.model_copy(update={"in_resume": existing_in_resume[dsa_record.id]})
        records = [dsa_record, *records]
        if platform != "github":
            synced_records_out.append(dsa_record)

    if platform == "github":
        handle_slug = _slugify_repo(profile.handle)
        prefix = f"v-gh-{handle_slug}-"
        records = [
            r
            for r in records
            if not r.id.startswith(prefix) and r.id != "v-gh-portfolio" and not r.id.startswith("v-gh-repo-")
        ]
        preserved_gh: list[VaultRecord] = []
        for gh_rec in extra_records:
            if gh_rec.id in existing_in_resume:
                gh_rec = gh_rec.model_copy(update={"in_resume": existing_in_resume[gh_rec.id]})
            preserved_gh.append(gh_rec)
        if records and records[0].id == "v-dsa-synced":
            records = [records[0], *preserved_gh, *records[1:]]
        else:
            records = [*preserved_gh, *records]
        synced_records_out.extend(preserved_gh)

    topic_mastery = compute_topic_mastery(accounts, records)
    vault.platforms_json = {"accounts": [a.model_dump(mode="json") for a in accounts]}
    vault.records_json = [r.model_dump(mode="json") for r in records]
    vault.topic_mastery_json = dict(topic_mastery)
    vault.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(vault)
    logger.info("Career vault platform synced: user_id=%s platform=%s live=%s", user_id, platform, synced_live)

    return PlatformSyncResponse(
        profile=profile,
        accounts=accounts,
        topic_mastery=topic_mastery,
        dsa_record=dsa_record,
        synced_records=synced_records_out,
        synced_live=synced_live,
        warning=warning,
    )


def disconnect_vault_platform(
    db: Session,
    user_id: str,
    platform: PlatformKey,
    handle: str | None = None,
) -> CareerVaultResponse:
    """Disconnect a specific (platform, handle) account or all accounts for a platform."""
    vault = _get_or_create_vault(db, user_id)
    accounts = _parse_vault_accounts(vault)
    if handle and handle.strip():
        target_id = make_account_id(platform, handle)
        accounts = [a for a in accounts if a.account_id != target_id]
    else:
        accounts = [a for a in accounts if a.platform != platform]

    records = _parse_vault_records(vault)
    if platform == "github":
        if handle and handle.strip():
            handle_slug = _slugify_repo(handle.strip())
            prefix = f"v-gh-{handle_slug}-"
            records = [r for r in records if not r.id.startswith(prefix)]
        else:
            records = [r for r in records if not r.id.startswith("v-gh-")]

    dsa_record = build_synced_dsa_record(accounts)
    records = [r for r in records if r.id != "v-dsa-synced"]
    if dsa_record is not None:
        records = [dsa_record, *records]

    topic_mastery = compute_topic_mastery(accounts, records)
    vault.platforms_json = {"accounts": [a.model_dump(mode="json") for a in accounts]}
    vault.records_json = [r.model_dump(mode="json") for r in records]
    vault.topic_mastery_json = dict(topic_mastery)
    vault.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(vault)
    return build_career_vault_response(vault)


def _notes_revision(notes: str) -> str:
    return sha256(notes.encode("utf-8")).hexdigest()


class VaultRevisionConflict(Exception):
    def __init__(self, vault: CareerVault):
        self.raw_content = vault.raw_content
        self.revision = _notes_revision(vault.raw_content)
        super().__init__("Your saved Career Vault notes have changed.")


def _lock_notes(db: Session, user_id: str) -> CareerVault:
    # The upsert also serializes SQLite writers, where FOR UPDATE has no effect.
    insert = sqlite_insert if db.get_bind().dialect.name == "sqlite" else pg_insert
    db.execute(
        insert(CareerVault)
        .values(id=uuid.uuid4().hex, user_id=user_id, raw_content="")
        .on_conflict_do_nothing(index_elements=[CareerVault.user_id])
    )
    return db.query(CareerVault).filter_by(user_id=user_id).populate_existing().with_for_update().one()


def save_user_vault(
    db: Session, user_id: str, raw_content: str, expected_revision: str | None,
) -> CareerVaultResponse:
    vault = _lock_notes(db, user_id)
    if vault.raw_content != raw_content:
        # Older clients can still initialize an empty Vault.
        if (expected_revision or _notes_revision("")) != _notes_revision(vault.raw_content):
            raise VaultRevisionConflict(vault)
        vault.raw_content = raw_content
    db.flush()
    db.refresh(vault, attribute_names=["updated_at"])
    response = build_career_vault_response(vault)
    db.commit()
    return response


def append_vault_document(
    db: Session, user_id: str, document: VaultImportResponse, document_hash: str,
) -> VaultDocumentAppendResponse:
    vault = _lock_notes(db, user_id)
    already_imported = db.get(VaultDocumentImport, (vault.id, document_hash)) is not None
    if not already_imported:
        text = document.extracted_text
        if vault.raw_content:
            text = f"{vault.raw_content}\n\n---\n\n## Imported from {document.filename}\n\n{text}"
        if len(text) > VAULT_CONTENT_LIMIT:
            raise ValueError(f"This import would exceed the {VAULT_CONTENT_LIMIT:,}-character Vault limit.")
        vault.raw_content = text
        db.add(VaultDocumentImport(vault_id=vault.id, document_hash=document_hash))
    db.flush()
    db.refresh(vault, attribute_names=["updated_at"])
    response = VaultDocumentAppendResponse(
        raw_content=vault.raw_content, updated_at=vault.updated_at, already_imported=already_imported,
    )
    db.commit()
    return response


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
    vault_text = compose_vault_context(vault)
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


def _normalize_generated_resume(raw: dict) -> StructuredResume:
    """Ensure generated resume payload strictly conforms to StructuredResume schema."""
    if not isinstance(raw, dict):
        raw = {}

    contact_raw = raw.get("contact") if isinstance(raw.get("contact"), dict) else {}
    full_name_val = str(contact_raw.get("full_name") or "").strip()
    full_name_val = re.sub(r"^(?:Candidate|Name)\s*:\s*", "", full_name_val, flags=re.IGNORECASE).strip()
    full_name = (full_name_val if full_name_val else "Candidate Name")[:100]

    email_val = str(contact_raw.get("email")).strip() if contact_raw.get("email") else None
    if email_val and ("@" not in email_val or "." not in email_val):
        email_val = None

    phone_val = str(contact_raw.get("phone")).strip() if contact_raw.get("phone") else None
    if phone_val and len(phone_val) > 40:
        phone_val = phone_val[:40]

    location_val = str(contact_raw.get("location")).strip() if contact_raw.get("location") else None
    if location_val and len(location_val) > 160:
        location_val = location_val[:160]

    links_cleaned = []
    for i, link in enumerate(contact_raw.get("links") or []):
        if isinstance(link, dict) and link.get("url"):
            url_str = str(link["url"]).strip()
            if not url_str.startswith(("http://", "https://")):
                url_str = f"https://{url_str}"
            try:
                ResumeLink.model_validate({
                    "id": str(link.get("id") or f"link-{i+1}"),
                    "label": str(link.get("label") or "Link")[:100],
                    "url": url_str,
                })
                links_cleaned.append({
                    "id": str(link.get("id") or f"link-{i+1}"),
                    "label": str(link.get("label") or "Link")[:100],
                    "url": url_str,
                })
            except Exception:
                continue

    contact = {
        "full_name": full_name,
        "email": email_val,
        "phone": phone_val,
        "location": location_val,
        "links": links_cleaned[:8],
    }

    summary_raw = raw.get("summary")
    summary_val = str(summary_raw).strip() if summary_raw else None
    summary = summary_val[:2000] if summary_val else None

    experiences = []
    for idx, exp in enumerate(raw.get("experience") or []):
        if not isinstance(exp, dict):
            continue
        bullets = []
        for b_idx, b in enumerate(exp.get("bullets") or []):
            if isinstance(b, dict) and b.get("text"):
                t = str(b["text"]).strip()
                if t:
                    bullets.append({"id": str(b.get("id") or f"b-{idx+1}-{b_idx+1}"), "text": t[:1000]})
            elif isinstance(b, str) and b.strip():
                bullets.append({"id": f"b-{idx+1}-{b_idx+1}", "text": b.strip()[:1000]})

        title_val = str(exp.get("title") or "").strip()
        org_val = str(exp.get("organization") or "").strip() if exp.get("organization") else None
        loc_val = str(exp.get("location") or "").strip() if exp.get("location") else None
        start_val = str(exp.get("start_date") or "").strip() if exp.get("start_date") else None
        end_val = str(exp.get("end_date") or "").strip() if exp.get("end_date") else None

        experiences.append({
            "id": str(exp.get("id") or f"exp-{idx+1}"),
            "organization": org_val[:100] if org_val else "Organization",
            "title": (title_val if title_val else "Role")[:100],
            "title_bold": bool(exp.get("title_bold", False)),
            "location": loc_val[:160] if loc_val else None,
            "start_date": start_val[:40] if start_val else None,
            "end_date": end_val[:40] if end_val else None,
            "bullets": bullets[:20],
        })

    education = []
    for idx, edu in enumerate(raw.get("education") or []):
        if not isinstance(edu, dict):
            continue
        inst_val = str(edu.get("institution") or "").strip()
        cred_val = str(edu.get("credential") or "").strip()
        loc_val = str(edu.get("location") or "").strip() if edu.get("location") else None
        start_val = str(edu.get("start_date") or "").strip() if edu.get("start_date") else None
        end_val = str(edu.get("end_date") or "").strip() if edu.get("end_date") else None

        education.append({
            "id": str(edu.get("id") or f"edu-{idx+1}"),
            "institution": (inst_val if inst_val else "University")[:100],
            "credential": (cred_val if cred_val else "Degree")[:100],
            "location": loc_val[:160] if loc_val else None,
            "start_date": start_val[:40] if start_val else None,
            "end_date": end_val[:40] if end_val else None,
            "gpa": None,
            "honors": [],
            "coursework": [],
            "links": [],
            "details": [],
        })

    projects = []
    for idx, proj in enumerate(raw.get("projects") or []):
        if not isinstance(proj, dict) or not str(proj.get("name") or "").strip():
            continue
        p_name = str(proj["name"]).strip()[:100]
        p_sub = str(proj.get("subtitle") or "").strip() if proj.get("subtitle") else None
        p_sum = str(proj.get("summary") or "").strip() if proj.get("summary") else None
        p_bullets = []
        for b_idx, b in enumerate(proj.get("bullets") or []):
            if isinstance(b, dict) and b.get("text"):
                t = str(b["text"]).strip()
                if t:
                    p_bullets.append({"id": str(b.get("id") or f"pb-{idx+1}-{b_idx+1}"), "text": t[:1000]})
            elif isinstance(b, str) and b.strip():
                p_bullets.append({"id": f"pb-{idx+1}-{b_idx+1}", "text": b.strip()[:1000]})

        techs = [str(t).strip()[:80] for t in (proj.get("technologies") or [])[:15] if str(t).strip()]
        projects.append({
            "id": str(proj.get("id") or f"proj-{idx+1}"),
            "name": p_name,
            "subtitle": p_sub[:100] if p_sub else None,
            "location": None,
            "start_date": None,
            "end_date": None,
            "summary": p_sum[:1000] if p_sum else None,
            "links": [],
            "technologies": techs,
            "bullets": p_bullets[:10],
        })

    skills = []
    for idx, sg in enumerate(raw.get("skills") or []):
        if not isinstance(sg, dict):
            continue
        label_val = str(sg.get("label") or "").strip()
        skill_items = [str(s).strip()[:80] for s in (sg.get("skills") or [])[:30] if str(s).strip()]
        if not skill_items:
            continue
        skills.append({
            "id": str(sg.get("id") or f"sg-{idx+1}"),
            "label": (label_val if label_val else "Skills")[:100],
            "skills": skill_items,
        })

    normalized = {
        "schema_version": "2",
        "contact": contact,
        "summary": summary,
        "experience": experiences[:20],
        "education": education[:10],
        "projects": projects[:20],
        "achievements": [],
        "skills": skills[:20],
        "section_order": ["summary", "education", "experience", "projects", "achievements", "skills"],
    }
    return StructuredResume.model_validate(normalized)


def _backfill_missing_vault_contact(
    resume: StructuredResume,
    vault_text: str,
    missing_fields: list[str],
) -> tuple[StructuredResume, list[str]]:
    """Ensure contact information present in vault notes is never lost during synthesis."""
    if not vault_text:
        return resume, missing_fields

    contact = resume.contact.model_copy()
    updated = False

    # 1. Full name
    if not contact.full_name or contact.full_name == "Candidate Name":
        name_match = re.search(r"(?:Candidate|Name):\s*([^\n\r]+)", vault_text, re.IGNORECASE)
        if name_match:
            cand_name = name_match.group(1).strip()
            if cand_name and len(cand_name) <= 100:
                contact.full_name = cand_name
                updated = True

    # 2. Email
    if not contact.email:
        email_match = re.search(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b", vault_text)
        if email_match:
            contact.email = email_match.group(0).strip()
            updated = True

    # 3. Phone
    if not contact.phone:
        phone_match = re.search(r"(?:Phone|Tel|Mobile|Cell):\s*([^\n\r]+)", vault_text, re.IGNORECASE)
        if not phone_match:
            phone_match = re.search(r"(\+?\d[\d\s\-\(\)]{8,18}\d)", vault_text)
        if phone_match:
            cand_phone = phone_match.group(1 if phone_match.lastindex else 0).strip()
            if cand_phone and len(cand_phone) <= 40:
                contact.phone = cand_phone
                updated = True

    # 4. Location
    if not contact.location:
        loc_match = re.search(r"(?:Location|Based in|City):\s*([^\n\r]+)", vault_text, re.IGNORECASE)
        if loc_match:
            cand_loc = loc_match.group(1).strip()
            if cand_loc and len(cand_loc) <= 160:
                contact.location = cand_loc
                updated = True

    # 5. LinkedIn link
    has_linkedin = any("linkedin" in str(l.url).lower() for l in contact.links)
    if not has_linkedin:
        linkedin_match = re.search(r"(https?://(?:www\.)?linkedin\.com/in/[\w\-]+)", vault_text, re.IGNORECASE)
        if linkedin_match:
            contact.links = list(contact.links) + [
                ResumeLink(
                    id=f"link-linkedin-{len(contact.links)+1}",
                    label="LinkedIn",
                    url=linkedin_match.group(0).strip(),
                )
            ]
            updated = True

    # 6. GitHub link
    has_github = any("github" in str(l.url).lower() for l in contact.links)
    if not has_github:
        github_match = re.search(r"(https?://(?:www\.)?github\.com/[\w\-]+)", vault_text, re.IGNORECASE)
        if github_match:
            contact.links = list(contact.links) + [
                ResumeLink(
                    id=f"link-github-{len(contact.links)+1}",
                    label="GitHub",
                    url=github_match.group(0).strip(),
                )
            ]
            updated = True

    if updated:
        resume = resume.model_copy(update={"contact": contact})

    clean_missing: list[str] = []
    for field in missing_fields:
        f = field.lower()
        if "phone" in f and contact.phone:
            continue
        if "email" in f and contact.email:
            continue
        if "location" in f and contact.location:
            continue
        if "linkedin" in f and any("linkedin" in str(l.url).lower() for l in contact.links):
            continue
        if ("name" in f or "candidate" in f) and contact.full_name and contact.full_name != "Candidate Name":
            continue
        clean_missing.append(field)

    return resume, clean_missing


async def run_vault_generate_resume(
    *,
    db: Session,
    user_id: str,
    target_role: str | None = None,
    job_description: str | None = None,
    job_url: str | None = None,
    vault_text: str | None = None,
    provider: LLMProvider | None = None,
) -> VaultGenerateResumeResponse:
    """Synthesize a complete tailored StructuredResume draft from Career Vault notes and target job info."""
    resolved_jd = job_description
    resolved_role = target_role

    if job_url and not resolved_jd:
        from app.services.jd_parser import parse_job_url
        parsed_job = parse_job_url(str(job_url))
        resolved_jd = parsed_job.description
        if not resolved_role and parsed_job.title:
            resolved_role = parsed_job.title

    content = (vault_text or "").strip()
    if not content:
        vault = get_user_vault(db, user_id)
        content = compose_vault_context(vault, resume_selected_only=True)
    if not content:
        raise ValueError("Add career notes or select an achievement in your Career Vault first.")

    injection_flags = scan_for_injection(content)
    if injection_flags:
        logger.warning(
            "Ignoring possible prompt-injection content in Career Vault for user_id=%s: %s",
            user_id,
            injection_flags[:5],
        )

    llm = provider or get_provider()
    try:
        raw_result = await llm.generate_resume_from_vault(
            vault_text=content,
            target_role=resolved_role,
            jd_text=resolved_jd,
        )
    except Exception as exc:
        logger.exception("AI resume synthesis from vault failed: %s", exc)
        raise

    resume = _normalize_generated_resume(raw_result.get("resume") or {})
    missing_fields = [str(f) for f in (raw_result.get("missing_fields") or [])]
    resume, missing_fields = _backfill_missing_vault_contact(resume, content, missing_fields)

    matched_competencies = [str(c) for c in (raw_result.get("matched_competencies") or [])]
    bullets_used = int(raw_result.get("vault_bullets_used") or 0)
    if bullets_used == 0:
        bullets_used = sum(len(exp.bullets) for exp in resume.experience)

    return VaultGenerateResumeResponse(
        resume=resume,
        missing_fields=missing_fields,
        matched_competencies=matched_competencies,
        vault_bullets_used=bullets_used,
    )


async def run_inline_bullet_rewrite(
    *,
    db: Session,
    user_id: str,
    bullet_text: str,
    action: str = "sharpen",
    section: str = "experience",
    entry_title: str | None = None,
    entry_subtitle: str | None = None,
    target_role: str | None = None,
    job_description: str | None = None,
    provider: LLMProvider | None = None,
) -> InlineBulletRewriteResponse:
    """Rewrite a single resume bullet inline, grounded in the user's Career Vault."""
    cleaned_bullet = bullet_text.strip()
    if not cleaned_bullet:
        raise ValueError("Bullet text cannot be empty.")

    vault = get_user_vault(db, user_id)
    vault_text = compose_vault_context(vault)

    if vault_text:
        injection_flags = scan_for_injection(vault_text)
        if injection_flags:
            logger.warning(
                "Ignoring possible prompt-injection content in Career Vault during inline rewrite user_id=%s",
                user_id,
            )

    llm = provider or get_provider()
    try:
        raw_result = await llm.rewrite_bullet_inline(
            bullet_text=cleaned_bullet,
            action=action,
            section=section,
            entry_title=entry_title,
            entry_subtitle=entry_subtitle,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=job_description,
        )
    except Exception as exc:
        logger.exception("Inline bullet rewrite failed action=%s category=%s", action, type(exc).__name__)
        raise

    improved = str(raw_result.get("improved") or "").strip() or cleaned_bullet
    reason = str(raw_result.get("reason") or "").strip()
    vault_excerpt = str(raw_result.get("vault_excerpt") or "").strip()
    metrics_added = [str(m).strip() for m in (raw_result.get("metrics_added") or []) if str(m).strip()]
    used_vault = bool(raw_result.get("used_vault")) and bool(vault_text)

    return InlineBulletRewriteResponse(
        original=cleaned_bullet,
        improved=improved,
        reason=reason,
        vault_excerpt=vault_excerpt if used_vault else "",
        metrics_added=metrics_added,
        used_vault=used_vault,
    )


async def run_inline_summary_draft(
    *,
    db: Session,
    user_id: str,
    resume: StructuredResume,
    target_role: str | None = None,
    job_description: str | None = None,
    tone: str = "concise",
    provider: LLMProvider | None = None,
) -> InlineSummaryDraftResponse:
    """Draft a crisp 2 to 3 line professional summary grounded in the active resume and Career Vault."""
    vault = get_user_vault(db, user_id)
    vault_text = compose_vault_context(vault)

    if vault_text:
        injection_flags = scan_for_injection(vault_text)
        if injection_flags:
            logger.warning(
                "Ignoring possible prompt-injection content in Career Vault during summary draft user_id=%s",
                user_id,
            )

    llm = provider or get_provider()
    resume_data = resume.model_dump(mode="json")
    try:
        raw_result = await llm.draft_summary_inline(
            resume_data=resume_data,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=job_description,
            tone=tone,
        )
    except Exception as exc:
        logger.exception("Inline summary draft failed tone=%s category=%s", tone, type(exc).__name__)
        raise

    summary = str(raw_result.get("summary") or "").strip()
    reason = str(raw_result.get("reason") or "").strip()
    highlights_used = [str(h).strip() for h in (raw_result.get("highlights_used") or []) if str(h).strip()]
    used_vault = bool(raw_result.get("used_vault")) and bool(vault_text)

    return InlineSummaryDraftResponse(
        summary=summary,
        reason=reason,
        highlights_used=highlights_used[:4],
        used_vault=used_vault,
    )


_METRIC_GUARD_RE = re.compile(
    r"(?:\$\d[\d,.]*(?:[kKmMbB])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kKmMbB]\+?\b|\+)|\b\d[\d,]+\+?\b)",
    re.IGNORECASE,
)


def _plain_bullet_len(raw: str) -> int:
    plain = re.sub(r"\*{1,3}", "", raw)
    plain = re.sub(r"\s+", " ", plain).strip()
    return len(plain)


def _extract_guard_metrics(text: str) -> list[str]:
    metrics = [
        m.group(0).strip()
        for m in _METRIC_GUARD_RE.finditer(text)
        if not re.fullmatch(r"(19|20)\d{2}", m.group(0).strip())
    ]
    return list(dict.fromkeys(metrics))


_DUPLICATE_STOPWORDS = frozenset({
    "a", "an", "and", "as", "at", "by", "for", "from", "in", "into", "of",
    "on", "or", "over", "that", "the", "to", "using", "via", "with",
})


def _collect_all_resume_bullets(resume: StructuredResume) -> list[dict]:
    """Collect all non-empty bullets across built-in and custom sections in priority order."""
    layout_titles = {
        item.section_id: (item.title or "").strip()
        for item in (resume.section_layout or [])
        if item.section_id
    }
    collected: list[dict] = []
    order_index = 0

    def _add(
        *,
        bullet_id: str,
        section: str,
        section_priority: int,
        entry_id: str | None,
        entry_title: str,
        raw_text: str,
    ) -> None:
        nonlocal order_index
        text = (raw_text or "").strip()
        if not text:
            return
        normalized = _normalize_vault_bullet(text)
        words = normalized.split()
        tokens = {w for w in words if w not in _DUPLICATE_STOPWORDS and len(w) > 1}
        metrics = _extract_guard_metrics(text)
        collected.append({
            "bullet_id": bullet_id,
            "section": section,
            "section_priority": section_priority,
            "entry_id": entry_id,
            "entry_title": entry_title,
            "text": text,
            "normalized": normalized,
            "words": words,
            "tokens": tokens,
            "metrics": metrics,
            "metrics_norm": {m.lower().replace(" ", "") for m in metrics},
            "plain_len": _plain_bullet_len(text),
            "order_index": order_index,
        })
        order_index += 1

    for exp in resume.experience or []:
        title = exp.organization or exp.title or "Experience"
        for bullet in exp.bullets or []:
            _add(
                bullet_id=bullet.id,
                section="experience",
                section_priority=0,
                entry_id=exp.id,
                entry_title=title,
                raw_text=bullet.text,
            )

    for proj in resume.projects or []:
        title = proj.name or "Project"
        for bullet in proj.bullets or []:
            _add(
                bullet_id=bullet.id,
                section="projects",
                section_priority=1,
                entry_id=proj.id,
                entry_title=title,
                raw_text=bullet.text,
            )

    for custom in resume.custom_sections or []:
        sec_title = layout_titles.get(custom.id) or "Custom section"
        for entry in custom.entries or []:
            title = entry.heading or sec_title
            for bullet in entry.bullets or []:
                _add(
                    bullet_id=bullet.id,
                    section=custom.id,
                    section_priority=2,
                    entry_id=entry.id,
                    entry_title=title,
                    raw_text=bullet.text,
                )

    for edu in resume.education or []:
        title = edu.institution or "Education"
        for detail in edu.details or []:
            _add(
                bullet_id=detail.id,
                section="education",
                section_priority=3,
                entry_id=edu.id,
                entry_title=title,
                raw_text=detail.text,
            )

    for ach in resume.achievements or []:
        _add(
            bullet_id=ach.id,
            section="achievements",
            section_priority=4,
            entry_id=ach.id,
            entry_title="Achievements",
            raw_text=ach.text,
        )

    return collected


def _estimate_bullet_lines(plain_len: int) -> float:
    return round(max(1.0, float((plain_len + 91) // 92)), 1)


def _keeper_rank(item: dict) -> tuple[int, int, int]:
    """Lower tuple wins: prefer more metrics, higher-priority section, then earlier bullet."""
    return (-len(item["metrics"]), item["section_priority"], item["order_index"])


def find_duplicate_bullets(resume: StructuredResume) -> list[DuplicateBulletProposal]:
    """Deterministically detect exact and near-duplicate bullets across the entire resume."""
    items = _collect_all_resume_bullets(resume)
    if len(items) < 2:
        return []

    flagged_ids: set[str] = set()
    proposals: list[DuplicateBulletProposal] = []

    # 1. Exact duplicate pass (O(n) normalized hash lookup for bullets >= 15 chars)
    by_norm: dict[str, list[dict]] = {}
    for item in items:
        if len(item["normalized"]) >= 15:
            by_norm.setdefault(item["normalized"], []).append(item)

    for group in by_norm.values():
        if len(group) < 2:
            continue
        ordered = sorted(group, key=_keeper_rank)
        keeper = ordered[0]
        for dup in ordered[1:]:
            flagged_ids.add(dup["bullet_id"])
            same_entry = (
                dup["section"] == keeper["section"]
                and dup["entry_id"] == keeper["entry_id"]
            )
            reason = (
                f"Exact duplicate of another bullet in {keeper['entry_title']}."
                if same_entry
                else f"Exact duplicate of a bullet in {keeper['entry_title']}."
            )
            proposals.append(
                DuplicateBulletProposal(
                    bullet_id=dup["bullet_id"],
                    section=dup["section"],
                    entry_id=dup["entry_id"],
                    entry_title=dup["entry_title"],
                    text=dup["text"],
                    duplicate_of_bullet_id=keeper["bullet_id"],
                    duplicate_of_section=keeper["section"],
                    duplicate_of_entry_title=keeper["entry_title"],
                    match_type="exact",
                    similarity=1.0,
                    estimated_lines_saved=_estimate_bullet_lines(dup["plain_len"]),
                    reason=reason,
                )
            )

    # 2. Near-duplicate pass on remaining unflagged bullets (>= 6 words)
    remaining = [
        item for item in items
        if item["bullet_id"] not in flagged_ids and len(item["words"]) >= 6 and len(item["tokens"]) >= 4
    ]
    for i in range(len(remaining)):
        a = remaining[i]
        if a["bullet_id"] in flagged_ids:
            continue
        for j in range(i + 1, len(remaining)):
            b = remaining[j]
            if b["bullet_id"] in flagged_ids:
                continue

            # False-positive guard: if both bullets have metrics and their numbers differ, keep both.
            if a["metrics_norm"] and b["metrics_norm"] and a["metrics_norm"] != b["metrics_norm"]:
                continue

            union = a["tokens"] | b["tokens"]
            if not union:
                continue
            jaccard = len(a["tokens"] & b["tokens"]) / len(union)
            if jaccard < 0.72:
                continue

            seq_ratio = SequenceMatcher(None, a["normalized"], b["normalized"]).ratio()
            is_near = (jaccard >= 0.80 and seq_ratio >= 0.85) or (jaccard >= 0.88 and seq_ratio >= 0.80)
            if not is_near:
                continue

            keeper, dup = (a, b) if _keeper_rank(a) <= _keeper_rank(b) else (b, a)
            flagged_ids.add(dup["bullet_id"])
            similarity = round(max(jaccard, seq_ratio), 2)
            pct = int(round(similarity * 100))
            proposals.append(
                DuplicateBulletProposal(
                    bullet_id=dup["bullet_id"],
                    section=dup["section"],
                    entry_id=dup["entry_id"],
                    entry_title=dup["entry_title"],
                    text=dup["text"],
                    duplicate_of_bullet_id=keeper["bullet_id"],
                    duplicate_of_section=keeper["section"],
                    duplicate_of_entry_title=keeper["entry_title"],
                    match_type="near",
                    similarity=similarity,
                    estimated_lines_saved=_estimate_bullet_lines(dup["plain_len"]),
                    reason=f"{pct}% similar to a bullet in {keeper['entry_title']}.",
                )
            )
            if dup["bullet_id"] == a["bullet_id"]:
                break

    return proposals


def _collect_long_bullet_candidates(
    resume: StructuredResume,
    *,
    min_chars: int = 175,
    max_bullets: int = 6,
    exclude_bullet_ids: set[str] | None = None,
) -> list[dict]:
    """Select the longest non-duplicate resume bullets (3+ lines first, then >= min_chars) for 1-page trimming."""
    excluded = exclude_bullet_ids or set()
    candidates: list[dict] = []

    for item in _collect_all_resume_bullets(resume):
        if item["bullet_id"] in excluded:
            continue
        if item["plain_len"] >= min_chars:
            candidates.append({
                "bullet_id": item["bullet_id"],
                "section": item["section"],
                "entry_title": item["entry_title"],
                "original": item["text"],
                "plain_len": item["plain_len"],
                "required_metrics": item["metrics"],
            })

    # Prioritize true 3+ line bullets (>= 210 chars), sorted longest first
    candidates.sort(key=lambda item: item["plain_len"], reverse=True)
    return candidates[:max_bullets]


async def run_trim_long_bullets(
    *,
    db: Session,
    user_id: str,
    resume: StructuredResume,
    max_bullets: int = 6,
    min_chars: int = 175,
    include_llm_when_duplicates: bool = False,
    provider: LLMProvider | None = None,
) -> TrimBulletsResponse:
    """Detect duplicate bullets first (instant, 0 LLM cost), then condense long unique bullets while keeping metrics."""
    duplicates = find_duplicate_bullets(resume)
    duplicate_lines_saved = round(sum(d.estimated_lines_saved for d in duplicates), 1)
    duplicate_chars_saved = sum(_plain_bullet_len(d.text) for d in duplicates)

    if duplicates and not include_llm_when_duplicates:
        return TrimBulletsResponse(
            proposals=[],
            duplicates=duplicates,
            duplicate_lines_saved=duplicate_lines_saved,
            skipped_llm_for_duplicates=True,
            total_chars_saved=duplicate_chars_saved,
            estimated_lines_saved=duplicate_lines_saved,
            summary=(
                f"Found {len(duplicates)} duplicate bullet{'s' if len(duplicates) != 1 else ''} "
                f"(~{duplicate_lines_saved} lines saved). Remove repeats first. Your resume may fit on 1 page without trimming wording."
            ),
        )

    duplicate_ids = {d.bullet_id for d in duplicates}
    candidates = _collect_long_bullet_candidates(
        resume,
        min_chars=min_chars,
        max_bullets=max_bullets,
        exclude_bullet_ids=duplicate_ids,
    )
    if not candidates:
        if duplicates:
            return TrimBulletsResponse(
                proposals=[],
                duplicates=duplicates,
                duplicate_lines_saved=duplicate_lines_saved,
                skipped_llm_for_duplicates=False,
                total_chars_saved=duplicate_chars_saved,
                estimated_lines_saved=duplicate_lines_saved,
                summary=(
                    f"Found {len(duplicates)} duplicate bullet{'s' if len(duplicates) != 1 else ''} "
                    f"(~{duplicate_lines_saved} lines saved) and no remaining 3+ line bullets to trim."
                ),
            )
        return TrimBulletsResponse(
            proposals=[],
            duplicates=[],
            duplicate_lines_saved=0.0,
            skipped_llm_for_duplicates=False,
            total_chars_saved=0,
            estimated_lines_saved=0.0,
            summary="No long 3+ line bullets found to trim. Try tightening spacing or trimming a lower-priority section.",
        )

    vault = get_user_vault(db, user_id)
    vault_text = compose_vault_context(vault)
    if vault_text:
        injection_flags = scan_for_injection(vault_text)
        if injection_flags:
            logger.warning(
                "Ignoring possible prompt-injection content in Career Vault during trim user_id=%s",
                user_id,
            )

    llm = provider or get_provider()
    llm_input = [
        {
            "bullet_id": item["bullet_id"],
            "section": item["section"],
            "entry_title": item["entry_title"],
            "original": item["original"],
            "required_metrics": item["required_metrics"],
        }
        for item in candidates
    ]

    try:
        raw_result = await llm.trim_long_bullets(bullets=llm_input, vault_text=vault_text)
    except Exception as exc:
        logger.exception("Smart AI trim failed category=%s", type(exc).__name__)
        raise

    raw_by_id: dict[str, dict] = {}
    for entry in raw_result.get("proposals") or []:
        if isinstance(entry, dict) and entry.get("bullet_id"):
            raw_by_id[str(entry["bullet_id"])] = entry

    proposals: list[TrimmedBulletProposal] = []
    total_chars_saved = 0
    total_lines_saved = 0.0

    for item in candidates:
        bid = item["bullet_id"]
        original = item["original"]
        required_metrics: list[str] = item["required_metrics"]
        proposed = raw_by_id.get(bid)
        if not proposed:
            continue

        trimmed = str(proposed.get("trimmed") or "").strip()
        if not trimmed:
            continue

        orig_len = _plain_bullet_len(original)
        trim_len = _plain_bullet_len(trimmed)
        if trim_len >= orig_len - 5:
            continue

        # Hard metric preservation check: never accept a trim that dropped a real number/metric.
        trimmed_lower = trimmed.lower()
        if any(metric.lower() not in trimmed_lower for metric in required_metrics):
            continue

        chars_saved = orig_len - trim_len
        lines_before = max(1, (orig_len + 91) // 92)
        lines_after = max(1, (trim_len + 91) // 92)
        est_lines_saved = round(max(chars_saved / 92.0, float(lines_before - lines_after)), 1)

        preserved = [str(m).strip() for m in (proposed.get("preserved_metrics") or required_metrics) if str(m).strip()]
        proposals.append(
            TrimmedBulletProposal(
                bullet_id=bid,
                section=item["section"],
                entry_title=item["entry_title"],
                original=original,
                trimmed=trimmed,
                chars_saved=chars_saved,
                estimated_lines_saved=est_lines_saved,
                preserved_metrics=preserved[:5],
                reason=str(proposed.get("reason") or "Trimmed filler wording while preserving metrics.").strip(),
            )
        )
        total_chars_saved += chars_saved
        total_lines_saved += est_lines_saved

    total_lines_saved = round(total_lines_saved, 1)
    combined_lines = round(total_lines_saved + duplicate_lines_saved, 1)
    if proposals and duplicates:
        summary = (
            f"Found {len(duplicates)} duplicate bullet{'s' if len(duplicates) != 1 else ''} and trimmed "
            f"{len(proposals)} long bullet{'s' if len(proposals) != 1 else ''}, saving roughly {combined_lines} lines."
        )
    elif proposals:
        summary = (
            f"Trimmed {len(proposals)} long bullet{'s' if len(proposals) != 1 else ''}, "
            f"saving roughly {total_lines_saved} lines while keeping all metrics."
        )
    elif duplicates:
        summary = (
            f"Found {len(duplicates)} duplicate bullet{'s' if len(duplicates) != 1 else ''} "
            f"(~{duplicate_lines_saved} lines saved). Could not trim remaining bullets without dropping details."
        )
    else:
        summary = "Could not trim any long bullets without dropping meaningful details."

    return TrimBulletsResponse(
        proposals=proposals,
        duplicates=duplicates,
        duplicate_lines_saved=duplicate_lines_saved,
        skipped_llm_for_duplicates=False,
        total_chars_saved=total_chars_saved + duplicate_chars_saved,
        estimated_lines_saved=combined_lines,
        summary=summary,
    )


def _normalize_vault_bullet(text: str) -> str:
    cleaned = re.sub(r"\*{1,3}|`", "", text or "")
    cleaned = re.sub(r"^[\s\-•*▪‣◦]+", "", cleaned)
    cleaned = re.sub(r"[^a-z0-9\s]+", " ", cleaned.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def append_bullets_to_vault(
    *,
    db: Session,
    user_id: str,
    items: list[VaultAppendItem],
) -> VaultAppendResponse:
    """Append newly authored resume bullets into the user's Career Vault without overwriting existing notes."""
    vault = _lock_notes(db, user_id)
    current_content = vault.raw_content

    existing_normalized_lines = {
        _normalize_vault_bullet(line)
        for line in current_content.splitlines()
        if _normalize_vault_bullet(line)
    }

    # Group non-duplicate items by section/entry heading
    grouped: dict[str, list[str]] = {}
    skipped = 0
    added = 0

    for item in items:
        bullet_clean = re.sub(r"^[\s\-•*▪‣◦]+", "", item.bullet.strip()).strip()
        if not bullet_clean:
            continue
        norm = _normalize_vault_bullet(bullet_clean)
        if not norm or norm in existing_normalized_lines:
            skipped += 1
            continue
        existing_normalized_lines.add(norm)
        heading_title = (item.entry_title or "").strip() or (
            item.section.strip().title() if item.section.strip() else "Resume Highlights"
        )
        grouped.setdefault(heading_title, []).append(bullet_clean)
        added += 1

    if added == 0:
        return VaultAppendResponse(
            raw_content=current_content,
            added_count=0,
            skipped_duplicates=skipped,
            updated_at=vault.updated_at if vault else None,
        )

    date_tag = datetime.now(timezone.utc).strftime("%Y-%m")
    updated = current_content.rstrip()

    for heading_title, bullets in grouped.items():
        bullet_block = "\n".join(f"- {b}" for b in bullets)
        # If a markdown heading matching this company/project already exists, insert right under it
        heading_pattern = re.compile(
            rf"^(#{{1,3}}\s+[^\n]*{re.escape(heading_title)}[^\n]*)$",
            re.IGNORECASE | re.MULTILINE,
        )
        match = heading_pattern.search(updated)
        if match:
            after_header = match.end()
            rest = updated[after_header:]
            next_heading = re.search(r"\n#{1,3}\s+", rest)
            if next_heading:
                insert_pos = after_header + next_heading.start()
                section_body = updated[after_header:insert_pos].rstrip()
                updated = (
                    updated[:after_header]
                    + (f"{section_body}\n" if section_body else "\n")
                    + f"{bullet_block}\n"
                    + updated[insert_pos:]
                )
            else:
                updated = f"{updated.rstrip()}\n{bullet_block}"
        else:
            new_section = f"## {heading_title} [Added: {date_tag}]\n{bullet_block}"
            updated = f"{updated}\n\n{new_section}" if updated else new_section

    vault.raw_content = updated.strip() + "\n"
    db.commit()
    logger.info("Career vault append: user_id=%s added=%d skipped=%d", user_id, added, skipped)
    return VaultAppendResponse(
        raw_content=vault.raw_content,
        added_count=added,
        skipped_duplicates=skipped,
        updated_at=vault.updated_at,
    )


async def run_inline_skills_suggest(
    *,
    db: Session,
    user_id: str,
    resume: StructuredResume,
    target_role: str | None = None,
    job_description: str | None = None,
    provider: LLMProvider | None = None,
) -> SuggestSkillsResponse:
    """Organize existing resume skills and surface verified missing skills from Career Vault and bullets."""
    vault = get_user_vault(db, user_id)
    vault_text = compose_vault_context(vault)
    if vault_text:
        injection_flags = scan_for_injection(vault_text)
        if injection_flags:
            logger.warning(
                "Ignoring possible prompt-injection content in Career Vault during skills suggest user_id=%s",
                user_id,
            )

    llm = provider or get_provider()
    resume_data = resume.model_dump(mode="json")

    try:
        raw_result = await llm.suggest_skills_inline(
            resume_data=resume_data,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=job_description,
        )
    except Exception as exc:
        logger.exception("Inline skills suggest failed category=%s", type(exc).__name__)
        raise

    existing_skill_lower = {
        skill.strip().lower()
        for grp in (resume.skills or [])
        for skill in (grp.skills or [])
        if skill.strip()
    }

    suggested_groups: list[SkillGroupSuggestion] = []
    for raw_grp in raw_result.get("suggested_groups") or []:
        if not isinstance(raw_grp, dict):
            continue
        grp_label = str(raw_grp.get("label") or "").strip()
        if not grp_label:
            continue
        seen_in_group: set[str] = set()
        cleaned_skills: list[str] = []
        for s in raw_grp.get("skills") or []:
            val = str(s or "").strip()
            if val and val.lower() not in seen_in_group:
                seen_in_group.add(val.lower())
                cleaned_skills.append(val)
        if cleaned_skills:
            suggested_groups.append(SkillGroupSuggestion(label=grp_label[:80], skills=cleaned_skills[:20]))

    vault_skills: list[SuggestedVaultSkill] = []
    seen_suggested: set[str] = set()
    for raw_item in raw_result.get("vault_skills") or []:
        if not isinstance(raw_item, dict):
            continue
        skill_name = str(raw_item.get("skill") or "").strip()
        if not skill_name or len(skill_name) > 60:
            continue
        if skill_name.lower() in existing_skill_lower or skill_name.lower() in seen_suggested:
            continue
        seen_suggested.add(skill_name.lower())
        source_val = "vault" if str(raw_item.get("source") or "").lower() == "vault" else "resume"
        vault_skills.append(
            SuggestedVaultSkill(
                skill=skill_name,
                category=str(raw_item.get("category") or "Technologies").strip()[:60] or "Technologies",
                source=source_val,
                jd_match=bool(raw_item.get("jd_match")),
                evidence=str(raw_item.get("evidence") or "").strip()[:180],
            )
        )
        if len(vault_skills) >= 10:
            break

    return SuggestSkillsResponse(
        suggested_groups=suggested_groups[:8],
        vault_skills=vault_skills,
        used_vault=bool(raw_result.get("used_vault")) and bool(vault_text),
        summary=str(raw_result.get("summary") or "").strip(),
    )


_VAULT_METRIC_RE = re.compile(
    r"(?:\$\d[\d,.]*(?:[kKmMbB])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kKmMbB]\+?\b|\+\s*(?:users|engineers|clients|accounts|teams|services|regions|queries|requests|incidents|days|weeks|months|years|hours|hrs|mins|minutes))|\b\d[\d,]+\+?\b)",
    re.IGNORECASE,
)
_VAULT_YEAR_RE = re.compile(r"^(?:19|20)\d{2}$")
_VAULT_CONTACT_RE = re.compile(
    r"^(?:candidate|name|email|phone|tel|mobile|cell|location|based in|city|linkedin|github|portfolio|website|role|focus|tech stack|skills)\s*:",
    re.IGNORECASE,
)
_VAULT_HEADING_RE = re.compile(r"^(?:#{1,4}\s+.+|[•\-*]\s+[A-Z0-9\[].{2,65}[:\]]|[A-Z0-9\s\-_&/]{3,45}:)$")
_VAULT_TEMPLATE_PLACEHOLDER_RE = re.compile(r"\[(?:Project Name|Role|Year|System Name|Sev-1|X|Y|Z|A|B|C|D|N)\b", re.IGNORECASE)


def _vault_bullet_has_metric(text: str) -> bool:
    for match in _VAULT_METRIC_RE.finditer(text):
        token = match.group(0).strip()
        if not _VAULT_YEAR_RE.match(token):
            return True
    return False


def _tailored_questions_for_bullet(bullet: str) -> list[MetricQuestionPrompt]:
    lower = bullet.lower()
    if any(kw in lower for kw in ("query", "queries", "database", "sql", "postgres", "redis", "cache", "latency", "api", "endpoint", "throughput", "pipeline", "index", "microservice", "backend", "search")):
        return [
            MetricQuestionPrompt(
                id="speed",
                question="By what percentage or time did speed or latency improve?",
                placeholder="e.g., 40% faster queries, p99 dropped from 450ms to 120ms",
                metric_type="Performance",
            ),
            MetricQuestionPrompt(
                id="scale",
                question="What was the request, data, or user scale?",
                placeholder="e.g., 2M daily queries, 500k active users",
                metric_type="Scale",
            ),
            MetricQuestionPrompt(
                id="cost",
                question="Did this lower cloud spend or save engineering hours?",
                placeholder="e.g., saved $18k/year on RDS, 6 hrs/week",
                metric_type="Cost / Time",
            ),
        ]
    if any(kw in lower for kw in ("incident", "outage", "reliability", "uptime", "monitoring", "alert", "ci/cd", "deploy", "release", "testing", "test", "on-call", "security")):
        return [
            MetricQuestionPrompt(
                id="reliability",
                question="How much did uptime, MTTR, or deployment speed improve?",
                placeholder="e.g., 99.95% uptime, MTTR cut from 45 min to 5 min",
                metric_type="Reliability",
            ),
            MetricQuestionPrompt(
                id="reduction",
                question="How many incidents, regressions, or manual steps were eliminated?",
                placeholder="e.g., 60% fewer rollbacks, 12 hrs/week saved",
                metric_type="Efficiency",
            ),
            MetricQuestionPrompt(
                id="scope",
                question="How many services, pipelines, or engineers depended on this?",
                placeholder="e.g., 14 microservices, 35 engineers",
                metric_type="Scope",
            ),
        ]
    if any(kw in lower for kw in ("ui", "ux", "frontend", "react", "mobile", "onboarding", "checkout", "conversion", "page", "dashboard", "design", "customer", "user")):
        return [
            MetricQuestionPrompt(
                id="engagement",
                question="Did this lift conversion, retention, or adoption?",
                placeholder="e.g., +18% signup conversion, 35% higher weekly usage",
                metric_type="Growth",
            ),
            MetricQuestionPrompt(
                id="ux_speed",
                question="Did page load time, task completion speed, or support tickets improve?",
                placeholder="e.g., cut load time by 50%, 30% fewer support tickets",
                metric_type="Performance",
            ),
            MetricQuestionPrompt(
                id="audience",
                question="How many users or customers experienced this feature?",
                placeholder="e.g., 120k monthly active users across 40 enterprise clients",
                metric_type="Scale",
            ),
        ]
    return [
        MetricQuestionPrompt(
            id="impact",
            question="What measurable result or percentage improvement did this deliver?",
            placeholder="e.g., 30% faster delivery, 2x throughput",
            metric_type="Impact",
        ),
        MetricQuestionPrompt(
            id="scale",
            question="What was the scope or scale (users, teams, systems, or volume)?",
            placeholder="e.g., 50k active users, 8 cross-functional teams",
            metric_type="Scale",
        ),
        MetricQuestionPrompt(
            id="savings",
            question="Did it save money, generate revenue, or reclaim team hours?",
            placeholder="e.g., saved $25k/year, reclaimed 10 hrs/week",
            metric_type="Business Value",
        ),
    ]


def scan_vault_weak_bullets(
    raw_content: str,
    *,
    max_items: int = 8,
) -> VaultMetricScanResponse:
    """Scan Career Vault notes and return bullets lacking quantifiable metrics with tailored prompts."""
    if not raw_content or not raw_content.strip():
        return VaultMetricScanResponse(
            weak_bullets=[],
            total_bullets_scanned=0,
            quantified_count=0,
            summary="Your Career Vault is empty. Add your career notes first to scan for missing metrics.",
        )

    lines = raw_content.splitlines()
    current_section = "Career Notes"
    in_code_fence = False
    weak_bullets: list[WeakVaultBullet] = []
    seen_norm: set[str] = set()
    total_scanned = 0
    quantified_count = 0

    for idx, raw_line in enumerate(lines):
        trimmed = raw_line.strip()
        if trimmed.startswith("```"):
            in_code_fence = not in_code_fence
            continue
        if in_code_fence or not trimmed:
            continue

        md_heading = re.match(r"^#{1,4}\s+(.+)$", trimmed)
        if md_heading:
            current_section = md_heading.group(1).strip()
            continue
        if _VAULT_HEADING_RE.match(trimmed):
            current_section = re.sub(r"^[•\-*\[\s]+|[:\]]+$", "", trimmed).strip() or current_section
            continue
        if _VAULT_CONTACT_RE.match(trimmed) or re.match(r"^https?://\S+$", trimmed, re.IGNORECASE):
            continue
        if _VAULT_TEMPLATE_PLACEHOLDER_RE.search(trimmed):
            continue

        clean = re.sub(r"^[•\-*▪‣◦]\s+", "", trimmed).strip()
        if len(clean) < 18:
            continue

        # Skip short key-value metadata lines like "Ownership: Lead architect"
        if re.match(r"^[A-Za-z][A-Za-z\s/&]{1,22}:\s+\S+", clean) and len(clean) < 42:
            continue

        norm = _normalize_vault_bullet(clean)
        if not norm or norm in seen_norm:
            continue
        seen_norm.add(norm)

        total_scanned += 1
        if _vault_bullet_has_metric(clean):
            quantified_count += 1
            continue

        if len(weak_bullets) < max_items:
            weak_bullets.append(
                WeakVaultBullet(
                    id=f"vault-weak-{idx}",
                    line_index=idx,
                    section_title=current_section,
                    original=clean,
                    reason="No measurable outcome (%, time, scale, or $ impact) detected yet.",
                    questions=_tailored_questions_for_bullet(clean),
                )
            )

    if weak_bullets:
        summary = (
            f"Found {len(weak_bullets)} accomplishment{'s' if len(weak_bullets) != 1 else ''} "
            f"that can be strengthened with metrics ({quantified_count}/{total_scanned} already quantified)."
        )
    elif total_scanned > 0:
        summary = f"All {total_scanned} scanned accomplishments already include quantifiable metrics."
    else:
        summary = "No bullet accomplishments detected yet. Add bullet points describing your work."

    return VaultMetricScanResponse(
        weak_bullets=weak_bullets,
        total_bullets_scanned=total_scanned,
        quantified_count=quantified_count,
        summary=summary,
    )


async def run_vault_metric_enrich(
    *,
    user_id: str,
    original_bullet: str,
    answers: list[MetricAnswerItem],
    section_title: str | None = None,
    provider: LLMProvider | None = None,
) -> VaultMetricEnrichResponse:
    """Enrich a single weak Career Vault bullet with candidate-supplied metrics in Google XYZ format."""
    clean_bullet = original_bullet.strip()
    if not clean_bullet:
        raise ValueError("Provide an original accomplishment bullet to enrich.")

    valid_answers = [
        {"question": item.question.strip(), "answer": item.answer.strip()}
        for item in answers
        if item.answer.strip()
    ]
    if not valid_answers:
        raise ValueError("Answer at least one metric question before generating a rewrite.")

    injection_flags = scan_for_injection(
        clean_bullet + "\n" + "\n".join(item["answer"] for item in valid_answers)
    )
    if injection_flags:
        logger.warning(
            "Ignoring possible prompt-injection content during vault metric enrich user_id=%s",
            user_id,
        )

    llm = provider or get_provider()
    raw_result = await llm.enrich_vault_metric_bullet(
        original_bullet=clean_bullet,
        answers=valid_answers,
        section_title=section_title,
    )

    enriched = str(raw_result.get("enriched") or "").strip()
    enriched = re.sub(r"^[\s\-•*▪‣◦]+", "", enriched).strip()
    if not enriched:
        enriched = clean_bullet

    metrics_incorporated = [
        str(m).strip()
        for m in (raw_result.get("metrics_incorporated") or [])
        if str(m).strip()
    ][:6]

    return VaultMetricEnrichResponse(
        original=clean_bullet,
        enriched=enriched,
        metrics_incorporated=metrics_incorporated,
        xyz_breakdown=str(raw_result.get("xyz_breakdown") or "").strip(),
        reason=str(raw_result.get("reason") or "Rewritten in Google XYZ format with your verified metrics.").strip(),
    )






