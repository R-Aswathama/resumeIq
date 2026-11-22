"""Deterministic 'Should I Apply?' Must-Have Blocker Detection & Evidence Triage (#88)."""
from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Iterable

from app.schemas.analysis import ApplicationReadiness, VaultRemediation
from app.schemas.evidence import RequirementEvidenceReport
from app.services.evidence_mapping import build_evidence_context

_NOT_REQUIRED_RE = re.compile(r"\b(?:not (?:required|necessary)|no .{0,40} required|optional|preferred|bonus|nice.to.have)\b", re.I)
_CLEARANCE_JD_RE = re.compile(
    r"\b(?:active\s+(?:top\s+secret|ts/sci|secret)|top\s+secret(?:/sci)?\s+(?:security\s+)?clearance|"
    r"ts/sci\s+(?:security\s+)?clearance|security\s+clearance\s+(?:is\s+)?required|"
    r"must\s+(?:hold|have|possess)\s+(?:an?\s+)?(?:active\s+)?(?:security|secret|top\s+secret|dod)\s+clearance|"
    r"u\.?s\.?\s+citizenship\s+(?:is\s+)?required|must\s+be\s+a\s+u\.?s\.?\s+citizen)\b",
    re.I,
)
_CLEARANCE_RESUME_RE = re.compile(
    r"\b(?:top\s+secret|ts/sci|secret\s+clearance|security\s+clearance|dod\s+clearance|u\.?s\.?\s+citizen)\b",
    re.I,
)
_JD_MIN_YOE_RE = re.compile(
    r"(?:minimum\s+(?:of\s+)?|at\s+least\s+)?(\d{1,2})\s*\+?\s*(?:-\s*\d{1,2}\s*)?years?\s+(?:of\s+)?(?:professional\s+|industry\s+|relevant\s+|hands-on\s+|full-?time\s+)?experience",
    re.I,
)
_RESUME_EXPLICIT_YOE_RE = re.compile(
    r"(\d{1,2})\s*\+?\s*years?\s+(?:of\s+)?(?:professional\s+|industry\s+|software\s+|engineering\s+|relevant\s+)?experience",
    re.I,
)
_DATE_RANGE_RE = re.compile(
    r"\b((?:19|20)\d{2})\s*(?:-|–|—|to)\s*((?:19|20)\d{2}|present|current|now)\b",
    re.I,
)
_PHD_REQUIRED_RE = re.compile(
    r"\b(?:ph\.?d\.?|doctorate)\s+(?:degree\s+)?(?:is\s+)?required\b|\brequired\s*:\s*[^.\n]*\b(?:ph\.?d\.?|doctorate)\b",
    re.I,
)
_RESUME_PHD_RE = re.compile(r"\b(?:ph\.?d\.?|doctorate|doctor\s+of\s+philosophy)\b", re.I)
_EQUIVALENT_EXP_RE = re.compile(r"\bor\s+equivalent\b", re.I)
_BULLET_PREFIX_RE = re.compile(r"^\s*(?:[-*•·]|\d+[.)])\s+")


def _is_section_heading(line: str) -> bool:
    if _BULLET_PREFIX_RE.match(line):
        return False
    if re.search(r"\d", line):
        return False
    return len(line) <= 60 and (line.endswith(":") or len(line.split()) <= 5)


def _iter_required_jd_lines(jd_text: str) -> Iterable[str]:
    """Yield non-empty JD lines that are outside Preferred/Bonus sections."""
    in_preferred = False
    for raw_line in jd_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        low = line.lower().rstrip(":")
        if _is_section_heading(line):
            if any(h in low for h in ("preferred", "nice to have", "nice-to-have", "bonus", "desired")):
                in_preferred = True
                continue
            if any(
                h in low
                for h in (
                    "required",
                    "minimum",
                    "basic qualification",
                    "must have",
                    "must-have",
                    "qualifications",
                    "requirements",
                )
            ):
                in_preferred = False
                continue
        if in_preferred or _NOT_REQUIRED_RE.search(line):
            continue
        yield line


def _estimate_resume_yoe(resume_text: str) -> int | None:
    """Estimate years of experience from explicit mentions or date ranges on the resume."""
    best: int | None = None
    for match in _RESUME_EXPLICIT_YOE_RE.finditer(resume_text):
        yrs = int(match.group(1))
        if 0 < yrs <= 40:
            best = max(best or 0, yrs)

    now_year = datetime.now(timezone.utc).year
    intervals: list[tuple[int, int]] = []
    for match in _DATE_RANGE_RE.finditer(resume_text):
        start_y = int(match.group(1))
        end_raw = match.group(2).lower()
        end_y = now_year if end_raw in {"present", "current", "now"} else int(end_raw)
        if 1970 <= start_y <= end_y <= now_year + 1:
            span = end_y - start_y
            # Skip likely 4-year university degree spans if resume has no work cue on the line
            line_start = resume_text.rfind("\n", 0, match.start()) + 1
            line_end = resume_text.find("\n", match.end())
            line = resume_text[line_start : (line_end if line_end != -1 else len(resume_text))].lower()
            if any(edu in line for edu in ("university", "college", "b.s.", "b.a.", "m.s.", "bachelor", "master", "gpa")):
                continue
            if 0 <= span <= 40:
                intervals.append((start_y, end_y))

    if intervals:
        intervals.sort()
        merged: list[tuple[int, int]] = [intervals[0]]
        for s, e in intervals[1:]:
            prev_s, prev_e = merged[-1]
            if s <= prev_e:
                merged[-1] = (prev_s, max(prev_e, e))
            else:
                merged.append((s, e))
        total_years = sum(max(1, e - s) for s, e in merged)
        best = max(best or 0, total_years)

    return best


def _extract_required_min_yoe(jd_text: str) -> int | None:
    """Extract the highest strict minimum years-of-experience requirement from non-preferred JD lines."""
    min_required: int | None = None
    for line in _iter_required_jd_lines(jd_text):
        for match in _JD_MIN_YOE_RE.finditer(line):
            yrs = int(match.group(1))
            if 1 <= yrs <= 25:
                min_required = max(min_required or 0, yrs)
    return min_required


def _detect_hard_non_skill_blockers(
    *,
    resume_text: str,
    jd_text: str,
    level_fit: str | None,
) -> tuple[int, int, list[str]]:
    """Return (hard_checks_total, hard_checks_matched, blockers) for clearance, YOE, and mandatory PhD."""
    total = 0
    matched = 0
    blockers: list[str] = []

    required_lines = list(_iter_required_jd_lines(jd_text))

    # 1. Security clearance / citizenship requirement
    for line in required_lines:
        if _CLEARANCE_JD_RE.search(line):
            total += 1
            if _CLEARANCE_RESUME_RE.search(resume_text):
                matched += 1
            else:
                blockers.append("Mandatory security clearance or citizenship requirement is not evidenced on your resume.")
            break

    # 2. Strict minimum years of experience
    req_yoe = _extract_required_min_yoe(jd_text)
    if req_yoe is not None and req_yoe >= 2:
        total += 1
        est_yoe = _estimate_resume_yoe(resume_text)
        is_overqualified = (level_fit or "").strip().lower() == "overqualified"
        if is_overqualified or (est_yoe is not None and est_yoe >= req_yoe - 1):
            matched += 1
        elif est_yoe is not None and est_yoe <= req_yoe - 2:
            blockers.append(
                f"Requires {req_yoe}+ years of experience (resume shows roughly {est_yoe} year{'s' if est_yoe != 1 else ''})."
            )
        else:
            # Could not verify YOE from resume dates, flag only if senior requirement >= 5 yrs
            if req_yoe >= 5:
                blockers.append(f"Requires {req_yoe}+ years of experience; verify your timeline clearly shows this experience.")
            else:
                matched += 1

    # 3. Strict PhD / Doctorate requirement (ignoring 'or equivalent' / preferred)
    for line in required_lines:
        if _EQUIVALENT_EXP_RE.search(line):
            continue
        if _PHD_REQUIRED_RE.search(line):
            total += 1
            if _RESUME_PHD_RE.search(resume_text):
                matched += 1
            else:
                blockers.append("Requires a PhD / Doctorate degree, which is not listed on your resume.")
            break

    return total, matched, blockers


def evaluate_application_readiness(
    *,
    resume_text: str,
    jd_text: str,
    evidence_report: RequirementEvidenceReport | None = None,
    strengths: Iterable[str] = (),
    missing_skills: Iterable[str] = (),
    level_fit: str | None = None,
    vault_remediations: Iterable[VaultRemediation] = (),
) -> ApplicationReadiness:
    """Evaluate Must-Have vs Preferred coverage and classify into ready / strategic_apply / blocked."""
    report = evidence_report or build_evidence_context(resume_text, jd_text).report
    vault_covered = {item.missing_skill.strip().casefold() for item in vault_remediations if item.missing_skill.strip()}

    required_items: dict[str, bool] = {}
    preferred_items: dict[str, bool] = {}
    unspecified_items: dict[str, bool] = {}

    for req in report.requirements:
        topic = req.topic.strip()
        if not topic:
            continue
        key = topic.casefold()
        evidenced = req.match_status != "not_found"
        if req.importance == "required":
            required_items[topic] = required_items.get(topic, False) or evidenced
        elif req.importance == "preferred":
            if key not in {k.casefold() for k in required_items}:
                preferred_items[topic] = preferred_items.get(topic, False) or evidenced
        else:
            unspecified_items[topic] = unspecified_items.get(topic, False) or evidenced

    # If the JD had no explicit Required/Preferred labels, treat up to 6 core technical items as must-haves
    if not required_items and unspecified_items:
        for topic, evidenced in list(unspecified_items.items())[:6]:
            required_items[topic] = evidenced

    # Fallback when JD was extremely brief without parseable skill passages
    if not required_items and not preferred_items:
        for s in list(strengths)[:6]:
            clean = s.strip()
            if clean and len(clean.split()) <= 5:
                required_items[clean] = True
        for m in list(missing_skills)[:4]:
            clean = m.strip()
            if clean and len(clean.split()) <= 5 and clean not in required_items:
                required_items[clean] = False

    hard_total, hard_matched, blockers = _detect_hard_non_skill_blockers(
        resume_text=resume_text,
        jd_text=jd_text,
        level_fit=level_fit,
    )

    must_haves_total = len(required_items) + hard_total
    must_haves_matched = sum(1 for ok in required_items.values() if ok) + hard_matched

    missing_required_skills: list[str] = []
    for topic, ok in required_items.items():
        if not ok:
            missing_required_skills.append(topic)
            if topic.casefold() in vault_covered:
                blockers.append(f"Missing required skill: {topic} (already in your Career Vault; add it before applying).")
            else:
                blockers.append(f"Missing required skill: {topic}.")

    preferred_total = len(preferred_items)
    preferred_matched = sum(1 for ok in preferred_items.values() if ok)
    preferred_gaps = [topic for topic, ok in preferred_items.items() if not ok][:6]

    if blockers:
        status = "blocked"
        vault_fixable_only = (
            hard_total == hard_matched
            and bool(missing_required_skills)
            and all(skill.casefold() in vault_covered for skill in missing_required_skills)
        )
        if vault_fixable_only:
            guidance = (
                "Your Career Vault already covers the missing must-have skill(s). "
                "Apply those Vault highlights to your resume first, then submit with confidence."
            )
        else:
            guidance = (
                f"{len(blockers)} must-have blocker{'s' if len(blockers) != 1 else ''} detected. "
                "Address fixable gaps on your resume before investing time tailoring, or prioritize roles matching your core stack."
            )
    elif preferred_total > 0 and (preferred_matched / preferred_total) < 0.60:
        status = "strategic_apply"
        top_bonus = ", ".join(preferred_gaps[:2])
        guidance = (
            "You meet 100% of the must-have requirements. "
            f"Do not self-reject over optional bonus skills ({top_bonus}); bridge any adjacent experience in your cover letter."
            if top_bonus
            else "You meet 100% of the must-have requirements. Apply strategically and highlight adjacent strengths in your cover letter."
        )
    else:
        status = "ready"
        guidance = (
            "All must-have requirements are evidenced on your resume"
            + (f" along with {preferred_matched}/{preferred_total} preferred qualifications." if preferred_total > 0 else ".")
            + " You are ready to apply after a quick final polish."
        )

    return ApplicationReadiness(
        status=status,
        must_haves_total=must_haves_total,
        must_haves_matched=must_haves_matched,
        preferred_total=preferred_total,
        preferred_matched=preferred_matched,
        blockers=blockers[:6],
        preferred_gaps=preferred_gaps,
        guidance=guidance,
    )
