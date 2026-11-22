"""Deterministic Career Vault gap cross-referencing and Potential ATS Score calculation (#162)."""
from __future__ import annotations

import re
from typing import Iterable

from app.schemas.analysis import VaultRemediation

_METRIC_RE = re.compile(
    r"(?:\$\d[\d,.]*(?:[kKmMbB])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kKmMbB]\+?\b|\+)|\b\d[\d,]+\+?)",
    re.IGNORECASE,
)
_YEAR_RE = re.compile(r"^(?:19|20)\d{2}$")
_CONTACT_LINE_RE = re.compile(
    r"^(?:candidate|name|email|phone|tel|mobile|cell|location|based in|city|linkedin|github|portfolio|website)\s*:",
    re.IGNORECASE,
)
_HEADING_RE = re.compile(r"^(?:#{1,4}\s+.+|[•\-*]\s+[A-Z0-9\[].{2,65}[:\]]|[A-Z0-9\s\-_&/]{3,45}:)$")


def _line_has_metric(text: str) -> bool:
    for match in _METRIC_RE.finditer(text):
        if not _YEAR_RE.match(match.group(0).strip()):
            return True
    return False


def _matches_skill(text: str, skill: str) -> bool:
    clean = (skill or "").strip()
    if not clean or not text:
        return False
    # Lookaround against alphanumerics handles C++, C#, .NET, CI/CD accurately.
    pattern = re.compile(rf"(?<![A-Za-z0-9]){re.escape(clean)}(?![A-Za-z0-9])", re.IGNORECASE)
    return bool(pattern.search(text))


def _parse_vault_lines(vault_text: str) -> list[tuple[str, str, str]]:
    """Return list of (section_title, target_section, clean_bullet_text) from raw Career Vault notes."""
    entries: list[tuple[str, str, str]] = []
    current_heading = "Career Vault Highlight"
    in_code = False

    for raw_line in vault_text.splitlines():
        trimmed = raw_line.strip()
        if trimmed.startswith("```"):
            in_code = not in_code
            continue
        if in_code or not trimmed:
            continue

        md_match = re.match(r"^#{1,4}\s+(.+)$", trimmed)
        if md_match:
            current_heading = re.sub(r"\[Added:[^\]]+\]", "", md_match.group(1)).strip() or current_heading
            continue
        if _HEADING_RE.match(trimmed):
            current_heading = re.sub(r"^[•\-*\[\s]+|[:\]]+$", "", trimmed).strip() or current_heading
            continue
        if _CONTACT_LINE_RE.match(trimmed) or re.match(r"^https?://\S+$", trimmed, re.IGNORECASE):
            continue

        clean = re.sub(r"^[•\-*▪‣◦]\s+", "", trimmed).strip()
        if len(clean) < 16:
            continue

        heading_lower = current_heading.lower()
        target_section = (
            "projects"
            if any(k in heading_lower for k in ("project", "hackathon", "side ", "open source", "oss"))
            else "experience"
        )
        entries.append((current_heading, target_section, clean))

    return entries


def _is_clean_gap_skill(skill: str) -> bool:
    clean = (skill or "").strip()
    if not clean or len(clean) > 48 or len(clean.split()) > 5:
        return False
    if clean.endswith("."):
        return False
    return True


def build_vault_remediations(
    *,
    missing_skills: Iterable[str],
    vault_text: str | None,
    base_ats_score: int = 0,
    provider_remediations: list[dict] | None = None,
    max_items: int = 6,
) -> tuple[int | None, list[VaultRemediation]]:
    """Cross-reference missing JD skills against the candidate's Career Vault.

    Returns (None, remediations). Never invents synthetic ATS point gains or
    a formulaic potential ATS score. Every returned remediation is strictly
    substantiated by text present in vault_text.
    """
    del base_ats_score
    if not vault_text or not vault_text.strip():
        return None, []

    clean_missing = [s.strip() for s in missing_skills if _is_clean_gap_skill(s)]
    if not clean_missing:
        return None, []

    vault_entries = _parse_vault_lines(vault_text)
    if not vault_entries:
        return None, []

    # Index valid provider-supplied remediations by lowercased missing skill (only if grounded in vault_text)
    provider_by_skill: dict[str, dict] = {}
    for item in provider_remediations or []:
        if not isinstance(item, dict):
            continue
        skill = str(item.get("missing_skill") or "").strip()
        bullet = str(item.get("bullet") or "").strip()
        if skill and bullet and _matches_skill(vault_text, skill):
            provider_by_skill[skill.casefold()] = item

    remediations: list[VaultRemediation] = []
    seen_skills: set[str] = set()
    used_bullets: set[str] = set()

    for skill in clean_missing:
        key = skill.casefold()
        if key in seen_skills:
            continue

        # Find all Vault bullets substantiating this missing skill
        matching_lines = [entry for entry in vault_entries if _matches_skill(entry[2], skill)]
        if not matching_lines:
            continue

        # Prefer quantified lines (not already used for another skill if possible)
        matching_lines.sort(
            key=lambda entry: (
                entry[2].casefold() in used_bullets,
                not _line_has_metric(entry[2]),
                -len(entry[2]),
            )
        )
        entry_title, target_section, best_bullet = matching_lines[0]
        prov = provider_by_skill.get(key) or {}
        drop_in_bullet = str(prov.get("bullet")).strip() if prov.get("bullet") else best_bullet
        chosen_section = str(prov.get("section") or target_section).strip().lower()
        if chosen_section not in {"experience", "projects", "skills"}:
            chosen_section = target_section
        chosen_entry_title = str(prov.get("entry_title") or entry_title).strip() or entry_title

        remediations.append(
            VaultRemediation(
                missing_skill=skill,
                section=chosen_section,
                entry_title=chosen_entry_title[:120],
                bullet=drop_in_bullet[:600],
                vault_excerpt=best_bullet[:320],
                estimated_ats_gain=None,
                reason=str(prov.get("reason")).strip()
                if prov and prov.get("reason")
                else f"Matched {skill} note under {chosen_entry_title} in your Career Vault.",
            )
        )
        seen_skills.add(key)
        used_bullets.add(best_bullet.casefold())
        if len(remediations) >= max_items:
            break

    return None, remediations
