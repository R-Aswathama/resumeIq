"""Business logic for the Career Vault and AI Resume Upgrade Engine."""
from __future__ import annotations

import logging
import re
import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.ai import get_provider
from app.ai.provider import LLMProvider
from app.models.career_vault import CareerVault
from app.schemas.resume import ResumeLink, StructuredResume
from app.schemas.vault import (
    BulletUpgrade,
    CareerVaultResponse,
    InlineBulletRewriteResponse,
    InlineSummaryDraftResponse,
    MetricPrompt,
    VaultAddition,
    VaultGenerateResumeResponse,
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
        content = (vault.raw_content if vault else "").strip()
    if not content:
        raise ValueError("Your Career Vault is empty. Please add your career notes and accomplishments first.")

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
    vault_text = (vault.raw_content if vault else "").strip()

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
    vault_text = (vault.raw_content if vault else "").strip()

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



