"""Heuristic (mock) analyzer.

Produces a deterministic, plausible readiness report without calling any external
model. This makes ResumeIQ fully runnable out of the box and doubles as a fallback
when Azure OpenAI is not configured.
"""
from __future__ import annotations

import re

from app.ai.provider import AnalysisInput, LLMProvider
from app.services import knowledge

ACTION_VERBS = {
    "led", "built", "designed", "developed", "implemented", "architected", "migrated",
    "optimized", "reduced", "improved", "launched", "shipped", "created", "automated",
    "scaled", "delivered", "drove", "owned", "spearheaded", "engineered", "refactored",
    "integrated", "deployed", "managed", "mentored", "collaborated", "maintained",
    "analyzed", "tested", "resolved", "coordinated", "streamlined", "orchestrated",
    "established", "modernized", "debugged", "accelerated", "configured", "documented",
    "cut", "slashed", "authored", "published", "evaluated", "monitored", "secured",
}

HIGH_VALUE_SKILLS = {
    "Kubernetes", "Distributed Systems", "System Design", "Kafka", "Azure Service Bus",
    "Microservices", "LLM/GenAI", "Scalability",
}

PROJECT_SUGGESTIONS = {
    "Kubernetes": "Deploy a multi-service app to Kubernetes with Helm, HPA autoscaling, and health probes.",
    "Kafka": "Build an event-driven pipeline with Kafka (partitions, consumer groups, exactly-once).",
    "Redis": "Add a Redis caching layer with an explicit invalidation strategy and measure latency gains.",
    "Azure Service Bus": "Implement an async workflow with Azure Service Bus topics and dead-lettering.",
    "Distributed Systems": "Design and build a small distributed system with replication and failover.",
    "System Design": "Publish a system-design write-up (e.g. a URL shortener) with capacity estimates.",
    "CI/CD": "Set up a full CI/CD pipeline with automated tests, staging, and blue/green deploys.",
    "LLM/GenAI": "Ship a RAG app (embeddings + vector store) with evaluation of answer quality.",
    "Observability": "Instrument a service with OpenTelemetry traces/metrics and a Grafana dashboard.",
    "Terraform": "Provision cloud infrastructure with reusable Terraform modules and remote state.",
    "GraphQL": "Expose an existing REST service through a GraphQL gateway with schema stitching.",
    "Machine Learning": "Train and deploy a small ML model behind an API with monitoring.",
}

QUESTION_TEMPLATES: dict[str, tuple[str, str]] = {
    "Azure Service Bus": ("Why did you choose Azure Service Bus, and how did you handle message ordering, duplicates, and dead-lettering?", "System Design"),
    "Docker": ("Walk me through your Docker setup — image layering, build caching, and how you kept images small and secure.", "Project Deep-Dive"),
    "Kubernetes": ("Explain how you would run this service on Kubernetes: deployments, probes, autoscaling, and rollout strategy.", "System Design"),
    "Kafka": ("Kafka vs RabbitMQ — when would you pick each? How did you decide partition count and consumer groups?", "System Design"),
    "RabbitMQ": ("How does RabbitMQ guarantee delivery? Walk through exchanges, queues, and acknowledgements.", "System Design"),
    "Distributed Systems": ("Describe a distributed system you built. How did you handle consistency, partitioning, and failure?", "System Design"),
    "Redis": ("How did you use Redis — caching strategy, eviction policy, and cache invalidation?", "Project Deep-Dive"),
    "REST APIs": ("How do you design a versioned REST API? Talk through idempotency, pagination, and error contracts.", "System Design"),
    "GraphQL": ("What problems does GraphQL solve over REST, and how do you guard against expensive queries?", "System Design"),
    "SQL": ("Given a slow SQL query, how do you diagnose and optimize it? Walk through your indexing strategy.", "Coding"),
    "System Design": ("Design a rate limiter (or URL shortener) relevant to this role. State your assumptions and trade-offs.", "System Design"),
    "CI/CD": ("Describe your CI/CD pipeline. How do you do safe rollouts, canaries, and rollbacks?", "Project Deep-Dive"),
    "LLM/GenAI": ("How did you build your GenAI feature? Talk through retrieval, prompt design, and evaluation.", "Project Deep-Dive"),
    "Machine Learning": ("Explain the ML model you shipped — features, evaluation metrics, and how you monitored drift.", "Project Deep-Dive"),
    "Microservices": ("How did you decompose the system into microservices, and how do they communicate reliably?", "System Design"),
    "Observability": ("What does 'good observability' mean to you? How did you instrument tracing, metrics, and logs?", "Project Deep-Dive"),
}

_STOPWORDS = {
    "the", "and", "for", "with", "you", "your", "our", "are", "will", "have", "this",
    "that", "from", "they", "their", "who", "what", "when", "role", "team", "work",
    "years", "experience", "including", "such", "into", "across", "using", "able",
}


def _clamp(value: float, low: int, high: int) -> int:
    return int(max(low, min(high, round(value))))


def _token_overlap(a: str, b: str) -> float:
    def toks(text: str) -> set[str]:
        return {w for w in re.findall(r"[a-zA-Z][a-zA-Z0-9+#.]{3,}", text.lower()) if w not in _STOPWORDS}

    ta, tb = toks(a), toks(b)
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def _detect_years(text: str) -> int:
    matches = re.findall(r"(\d{1,2})\s*\+?\s*years", text.lower())
    return max((int(m) for m in matches), default=0)


def _guess_name(text: str) -> str | None:
    for line in text.splitlines():
        s = line.strip()
        if not s:
            continue
        words = s.split()
        if 1 < len(words) <= 4 and all(w[:1].isalpha() for w in words) and "@" not in s:
            if sum(c.isdigit() for c in s) == 0:
                return s
        break
    return None


def _extract_bullets(text: str) -> list[str]:
    stripped = text.strip()
    if stripped.startswith("{"):
        try:
            import json
            parsed = json.loads(stripped)
            if isinstance(parsed, dict):
                extracted: list[str] = []
                for exp in parsed.get("experience") or []:
                    if isinstance(exp, dict):
                        for b in exp.get("bullets") or []:
                            txt = (b.get("text") if isinstance(b, dict) else str(b)).strip()
                            if len(txt) >= 15:
                                extracted.append(txt)
                for proj in parsed.get("projects") or []:
                    if isinstance(proj, dict):
                        for b in proj.get("bullets") or []:
                            txt = (b.get("text") if isinstance(b, dict) else str(b)).strip()
                            if len(txt) >= 15:
                                extracted.append(txt)
                for edu in parsed.get("education") or []:
                    if isinstance(edu, dict):
                        for d in edu.get("details") or []:
                            txt = (d.get("text") if isinstance(d, dict) else str(d)).strip()
                            if len(txt) >= 15:
                                extracted.append(txt)
                for ach in parsed.get("achievements") or []:
                    txt = (ach.get("text") if isinstance(ach, dict) else str(ach)).strip()
                    if len(txt) >= 15:
                        extracted.append(txt)
                if extracted:
                    return extracted
        except Exception:
            pass

    bullets: list[str] = []
    for raw in text.splitlines():
        line = raw.strip()
        if len(line) < 30:
            continue
        first = line.lstrip("-•*▪‣◦ ").split(" ", 1)[0].lower().strip(",.")
        if line[:1] in "-•*▪‣◦" or first in ACTION_VERBS:
            bullets.append(line)
    return bullets


def _improve_bullet(bullet: str) -> dict | None:
    text = bullet.lstrip("-•*▪‣◦ ").strip()
    if not text:
        return None
    lower_text = text.lower()
    improved = text
    reasons: list[str] = []

    weak_prefixes = [
        ("worked closely on", "Engineered"),
        ("worked closely with", "Partnered with"),
        ("worked on", "Engineered"),
        ("responsible for", "Owned and delivered"),
        ("helped with", "Collaborated to architect"),
        ("assisted with", "Implemented"),
        ("helped", "Co-engineered"),
        ("assisted", "Co-developed"),
        ("handled", "Managed and scaled"),
        ("participated in", "Contributed to"),
        ("supported", "Maintained and hardened"),
    ]
    replaced = False
    for weak, strong in weak_prefixes:
        if lower_text.startswith(weak):
            improved = strong + text[len(weak):]
            reasons.append(f"replace passive '{weak}' with the strong action verb '{strong.split()[0]}'")
            replaced = True
            break

    # Tighten common wordy filler without inventing metrics or inserting <X>% placeholders.
    filler_swaps = (
        (r"\bin order to\b", "to"),
        (r"\butilizing\b", "using"),
        (r"\bleveraging\b", "using"),
        (r"\beffectively\s+", ""),
        (r"\bsuccessfully\s+", ""),
    )
    tightened = improved
    for pattern, repl in filler_swaps:
        tightened = re.sub(pattern, repl, tightened, flags=re.IGNORECASE)
    tightened = re.sub(r"\s{2,}", " ", tightened).strip()
    if tightened != improved:
        improved = tightened
        reasons.append("tighten filler phrasing for faster recruiter scanning")

    if not replaced and not reasons:
        # Already starts with a clean verb and has no filler; do not emit a no-op or fake rewrite.
        return None

    return {
        "original": text,
        "improved": improved,
        "reason": "Rewrite to " + "; ".join(reasons) + ".",
    }


def _company_scoring(profile: dict, company: str, resume_skills: set[str], resume_low: str) -> dict:
    dimensions = []
    for dim in profile.get("dimensions", []):
        if dim in knowledge.DIMENSION_SKILLS:
            rel = knowledge.DIMENSION_SKILLS[dim]
            present = rel & resume_skills
            ratio = len(present) / len(rel) if rel else 0.0
            score = "Excellent" if ratio >= 0.6 else "Strong" if ratio >= 0.34 else "Medium" if present else "Weak"
            note = "Signals: " + (", ".join(sorted(present)) if present else "none found")
        elif dim in knowledge.SOFT_SIGNALS:
            hits = [w for w in knowledge.SOFT_SIGNALS[dim] if w in resume_low]
            score = "Strong" if len(hits) >= 2 else "Medium" if hits else "Weak"
            note = "Signals: " + (", ".join(hits) if hits else "none found")
        else:
            present = dim in resume_skills
            score = "Strong" if present else "Medium"
            note = "Detected" if present else "Not clearly evidenced"
        dimensions.append({"name": dim, "score": score, "note": note})

    keywords = set(profile.get("keywords", []))
    kw_present = keywords & resume_skills
    fit_score = _clamp(len(kw_present) / len(keywords) * 100 if keywords else 60, 30, 98)

    values = profile.get("values", [])
    notes = []
    if values:
        notes.append(f"{company} values: " + ", ".join(values[:4]) + ".")
    gaps = sorted(keywords - resume_skills)
    if gaps:
        notes.append("Prioritise for this company: " + ", ".join(gaps[:4]) + ".")
    return {"company": company, "fit_score": fit_score, "dimensions": dimensions, "notes": notes}


def _focus_practice(skill: str) -> str:
    if skill in PROJECT_SUGGESTIONS:
        return "Build a project: " + PROJECT_SUGGESTIONS[skill]
    if skill in QUESTION_TEMPLATES:
        return "Rehearse this: " + QUESTION_TEMPLATES[skill][0]
    res = knowledge.resource_for(skill)
    return f"Take a free crash course — {res['resource']} ({res['provider']})."


def _interview_prep(
    company: str | None,
    role: str | None,
    strengths: list[str],
    missing_skills: list[str],
    jd_skills: set[str],
    profile: dict | None,
) -> dict:
    """Build a role- and company-specific prep briefing (heuristic fallback)."""

    def rank(skill: str) -> tuple[int, str]:
        return (0 if skill in HIGH_VALUE_SKILLS else 1, skill)

    top_jd = sorted(jd_skills, key=rank)[:4]
    role_label = role or "this role"
    company_title = company or "This company"
    company_inline = company or "this company"

    if profile and profile.get("about"):
        company_overview = profile["about"]
    else:
        focus = ", ".join(top_jd[:3]) if top_jd else "the skills in the job description"
        company_overview = (
            f"{company_title} is hiring for a role focused on {focus}. Research their product, "
            "customers, and engineering culture before the interview so you can clearly explain "
            "why you want to join."
        )

    if top_jd:
        role_overview = (
            f"This {role_label} centers on {', '.join(top_jd)}. Expect questions that test these "
            "areas and how you've applied them to real systems."
        )
    else:
        role_overview = (
            f"Align your examples to the core responsibilities and tools called out in the "
            f"{role_label} job post."
        )

    # Focus topics: gaps first (High priority), then strengths to defend (Medium).
    topics: list[dict] = []
    seen: set[str] = set()
    for skill in missing_skills[:5]:
        topics.append({
            "topic": skill,
            "priority": "High",
            "why": (
                f"The job description calls for {skill}, but it isn't clearly shown on your "
                "resume — closing this gap moves the needle most."
            ),
            "practice": _focus_practice(skill),
        })
        seen.add(skill)
    for skill in strengths:
        if len(topics) >= 7:
            break
        if skill in seen or (skill not in QUESTION_TEMPLATES and skill not in HIGH_VALUE_SKILLS):
            continue
        topics.append({
            "topic": skill,
            "priority": "Medium",
            "why": f"You already list {skill}, so interviewers will probe it — be ready to go deep.",
            "practice": _focus_practice(skill),
        })
        seen.add(skill)

    coding_heavy = bool(profile) and any(d in {"DSA", "Coding"} for d in profile.get("dimensions", []))
    if coding_heavy and "Algorithms" not in seen and len(topics) < 8:
        res = knowledge.resource_for("Algorithms")
        topics.append({
            "topic": "Data Structures & Algorithms",
            "priority": "High",
            "why": f"{company_title} interviews are coding-heavy; DSA is the single biggest filter.",
            "practice": f"Grind patterns on {res['resource']} ({res['provider']}).",
        })

    # Talking points to show genuine interest.
    talking: list[str] = []
    if profile:
        first_sentence = profile.get("about", "").split(". ")[0].strip()
        if first_sentence:
            talking.append(first_sentence.rstrip(".") + ".")
        if profile.get("values"):
            talking.append("They value: " + ", ".join(profile["values"][:4]) + " — map your stories to these.")
    else:
        talking.append(
            f"Learn what {company_inline} builds and who its customers are, then weave that into "
            "your 'why this company' answer."
        )
        talking.append("Skim their engineering blog or recent launches for a concrete detail to mention.")
    if top_jd:
        talking.append("This role leans on " + ", ".join(top_jd[:3]) + " — connect each to something you've built.")

    # Ordered practice plan.
    plan: list[str] = []
    if missing_skills:
        plan.append("Close your top gaps first: " + ", ".join(missing_skills[:3]) + ".")
    plan.append("Warm up patterns with 8-10 medium problems on NeetCode/LeetCode (free).")
    if profile and profile.get("values"):
        plan.append(
            f"Prepare 3-4 STAR stories mapped to {company_inline}'s values "
            f"({', '.join(profile['values'][:3])})."
        )
    else:
        plan.append("Prepare 3-4 STAR stories (impact, conflict, failure, leadership) with quantified outcomes.")
    if top_jd:
        plan.append(f"Run one mock system-design session on a problem that uses {top_jd[0]}.")
    plan.append("Polish one portfolio project that mirrors the core responsibility in the job post.")
    plan.append(f"Rehearse crisp answers to 'Why {company_inline}?' and 'Why this role?'")

    return {
        "company_overview": company_overview,
        "role_overview": role_overview,
        "focus_topics": topics[:8],
        "company_talking_points": talking[:5],
        "practice_plan": plan[:6],
    }


_INTERN_MARKERS = ("intern", "internship")
_NEWGRAD_MARKERS = (
    "new grad", "new graduate", "recent graduate", "university graduate",
    "entry level", "entry-level", "graduate program", "campus hire",
)
_SENIOR_TITLE_MARKERS = ("senior", "sr.", "staff", "principal", "lead ", "architect")
_FULLTIME_TITLE = re.compile(
    r"software engineer(?!ing intern)|sde\s*i{1,3}\b|sde\s*[123]\b|ic[2-6]|senior engineer",
    re.I,
)


def _role_level(role: str | None, jd_text: str) -> str:
    hay = f"{role or ''} {jd_text}".lower()
    if any(m in hay for m in _INTERN_MARKERS):
        return "intern"
    if any(m in hay for m in _NEWGRAD_MARKERS):
        return "newgrad"
    if any(m in (role or "").lower() for m in _SENIOR_TITLE_MARKERS):
        return "senior"
    return "mid"


def _level_fit(role: str | None, jd_text: str, resume_text: str, years: int) -> tuple[str, str | None, bool]:
    """Return (level_fit, note, is_overqualified) comparing candidate level vs the role level."""
    level = _role_level(role, jd_text)
    experienced = years >= 1 or bool(_FULLTIME_TITLE.search(resume_text))
    if level in ("intern", "newgrad"):
        role_word = "an internship" if level == "intern" else "a new-grad"
        if experienced:
            yrs = f"~{years}+ years of" if years else "full-time"
            note = (
                f"You have {yrs} professional experience, which is beyond the typical bar for "
                f"{role_word} role. You'll be judged more on interview execution and team fit than "
                "on qualifications — and you may be better matched to full-time roles."
            )
            return "Overqualified", note, True
        return "Right-leveled", "Your experience lines up well with this early-career role.", False
    if level == "senior":
        if years and years < 4:
            return (
                "Underqualified",
                f"This is a senior-level role; with ~{years} years it's a stretch — lead with scope, "
                "ownership, and system-design depth.",
                False,
            )
        return "Right-leveled", "Your experience is in range for this level.", False
    return "Unclear", None, False


def _resume_additions(
    role: str | None,
    company: str | None,
    strengths: list[str],
    missing_skills: list[str],
    jd_skills: set[str],
    quantified: int,
    resume_low: str,
) -> list[dict]:
    """Concrete, JD-tailored things to ADD to the resume (not rewrites of existing bullets)."""
    adds: list[dict] = []
    role_label = role or "this role"
    top = ", ".join(strengths[:3]) if strengths else "your most relevant skills"
    adds.append({
        "section": "Summary",
        "add": (
            f"A 1-2 line summary at the top targeting {role_label}"
            + (f" at {company}" if company else "")
            + f", leading with {top}."
        ),
        "reason": "A role-specific summary makes your fit obvious to a recruiter (and ATS) in the first five seconds.",
    })
    # Deployed / demoable projects: surface the live link, or suggest deploying one.
    has_link = bool(re.search(r"https?://|\bwww\.|\blive at\b|\bdeployed\b|\bdemo\b|\.(?:in|dev|app|io)\b", resume_low))
    if has_link:
        adds.append({
            "section": "Projects",
            "add": "Put your live demo URL (and GitHub link) prominently next to the project and make it clickable.",
            "reason": "A working, deployed link is strong proof you can ship real software — not just build it.",
        })
    else:
        adds.append({
            "section": "Projects",
            "add": "Deploy one project for free (Vercel, Netlify, GitHub Pages, or Azure Static Web Apps) and add the live URL.",
            "reason": "A running demo a recruiter can click stands out far more than a description alone.",
        })
    kw = sorted(jd_skills)
    if kw:
        adds.append({
            "section": "Skills",
            "add": "Mirror the job's exact keywords in your Skills line (only ones you truly have): "
            + ", ".join(kw[:6]) + ".",
            "reason": "ATS ranks resumes on exact keyword overlap with the job description.",
        })
    if quantified < 3:
        adds.append({
            "section": "Experience",
            "add": "Quantify your top 3 bullets with concrete numbers (scale, %, latency, users, or $).",
            "reason": "Measurable impact is the strongest signal of ownership and outcomes.",
        })
    for skill in missing_skills:
        if skill in PROJECT_SUGGESTIONS:
            adds.append({
                "section": "Projects",
                "add": PROJECT_SUGGESTIONS[skill],
                "reason": f"The job emphasises {skill}; a visible project is the fastest way to show it.",
            })
            break
    return adds[:5]


_INTERN_WORD_RE = re.compile(r"\b(intern|interns|interned|internship|internships)\b", re.I)

_PLACEMENT_SECTION_HEADERS = {
    "summary": "Summary",
    "objective": "Summary",
    "experience": "Experience",
    "work experience": "Experience",
    "professional experience": "Experience",
    "employment": "Experience",
    "employment history": "Experience",
    "projects": "Projects",
    "personal projects": "Projects",
    "education": "Education",
    "skills": "Skills",
    "technical skills": "Skills",
    "achievements": "Achievements",
    "accomplishments": "Achievements",
    "awards": "Achievements",
    "honors": "Achievements",
    "awards & honors": "Achievements",
}


def _placement_section_header(line: str) -> str | None:
    key = line.strip().rstrip(":").lower()
    if len(key) > 32:
        return None
    return _PLACEMENT_SECTION_HEADERS.get(key)


def _placement_suggestions(resume_text: str) -> list[dict]:
    """Detect high-confidence misplaced evidence from the raw resume text.

    Deterministic and conservative: flags an internship that appears under
    Achievements and belongs under Experience. Nothing is moved automatically.
    """
    section: str | None = None
    seen: set[str] = set()
    suggestions: list[dict] = []
    for raw in resume_text.splitlines():
        line = raw.strip()
        if not line:
            continue
        header = _placement_section_header(line)
        if header:
            section = header
            continue
        if section == "Achievements" and _INTERN_WORD_RE.search(line):
            evidence = line.lstrip("-\u2022*\u25aa\u2023\u25e6 ").strip()
            key = evidence.lower()
            if evidence and key not in seen:
                seen.add(key)
                suggestions.append({
                    "source_section": "Achievements",
                    "target_section": "Experience",
                    "source_text": evidence,
                    "action": "expand",
                    "recommendation": (
                        "Create a dedicated Experience entry for this internship with the organization, "
                        "role, dates, and 2-4 verified contribution bullets, then remove it from "
                        "Achievements once it is represented there."
                    ),
                    "reason": (
                        "An internship is professional work experience; recruiters expect it under "
                        "Experience with enough structure to judge its scope and impact."
                    ),
                })
    return suggestions[:3]


def analyze(data: AnalysisInput) -> dict:
    resume_text = data.resume_text or ""
    jd_text = data.jd_text or ""
    resume_low = resume_text.lower()

    resume_skills = knowledge.extract_skills(resume_text)
    jd_skills = knowledge.extract_skills(jd_text)

    profile = data.company_profile
    if profile:
        jd_skills |= set(profile.get("keywords", []))

    if jd_skills:
        matched = resume_skills & jd_skills
        missing = jd_skills - resume_skills
        coverage = len(matched) / len(jd_skills)
    else:
        # JD too sparse to extract structured skills — fall back to token overlap.
        coverage = _token_overlap(resume_text, jd_text) + 0.3
        matched = set(resume_skills)
        missing = set()

    overall_match = _clamp(coverage * 100, 35, 98)

    # Resume quality signals.
    word_count = len(resume_low.split())
    has_email = bool(re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", resume_low))
    has_phone = bool(re.search(r"(\+?\d[\d\s().-]{7,}\d)", resume_text))
    quantified = len(re.findall(r"\d+\s*%|\$\d|\b\d{2,}\b", resume_text))
    section_hits = sum(1 for s in ("experience", "education", "project", "skill") if s in resume_low)
    bullets = _extract_bullets(resume_text)

    resume_score = _clamp(
        55
        + (10 if word_count > 250 else 0)
        + (8 if quantified >= 3 else 0)
        + (7 if len(resume_skills) >= 6 else 0)
        + (5 if section_hits >= 3 else 0)
        + (5 if len(bullets) >= 4 else 0),
        40, 98,
    )
    # ATS alignment is an extracted-text simulation, not a visual-layout audit.
    # Reward job relevance and the structural/content signals we can actually observe.
    ats_score = _clamp(
        30
        + round(25 * coverage)
        + (6 if has_email else 0)
        + (4 if has_phone else 0)
        + min(section_hits, 4) * 3
        + (8 if len(bullets) >= 5 else 4 if len(bullets) >= 2 else 0)
        + (8 if word_count >= 250 else 4 if word_count >= 150 else 0)
        + (5 if quantified >= 3 else 2 if quantified >= 1 else 0)
        + (7 if len(resume_skills) >= 6 else 3 if len(resume_skills) >= 3 else 0)
        - (10 if word_count < 100 else 0),
        20, 97,
    )

    years = _detect_years(resume_text)
    level_fit, level_fit_note, overqualified = _level_fit(data.role, jd_text, resume_text, years)
    exp_base = 60 + min(years, 10) * 3
    experience_match = _clamp(0.5 * exp_base + 0.5 * overall_match, 35, 98)

    interview_probability = _clamp(
        0.45 * overall_match + 0.25 * resume_score + 0.15 * ats_score + 0.15 * experience_match,
        20, 95,
    )

    interview_risk = "Low" if overall_match >= 80 else "Medium" if overall_match >= 60 else "High"
    referral_ready = overall_match >= 70 and resume_score >= 60
    if overall_match >= 85:
        referral_recommendation = "Highly Recommended"
    elif overall_match >= 70:
        referral_recommendation = "Recommended"
    elif overall_match >= 55:
        referral_recommendation = "Recommend with reservations"
    else:
        referral_recommendation = "Not Yet"

    # Order strengths/missing with high-value skills first.
    def _rank(skill: str) -> tuple[int, str]:
        return (0 if skill in HIGH_VALUE_SKILLS else 1, skill)

    strengths = sorted(matched, key=_rank)[:8]
    if len(strengths) < 3:
        extra = [s for s in sorted(resume_skills, key=_rank) if s not in strengths]
        strengths = (strengths + extra)[:8]
    missing_skills = sorted(missing, key=_rank)[:8]

    referral_reason = (
        f"Resume matches {overall_match}% of the target role. "
        + (f"{len(missing_skills)} important skill(s) still missing." if missing_skills else "Strong coverage of required skills.")
    )

    # Missing projects (only grounded in actual missing skills — never canned generic filler).
    missing_projects = [PROJECT_SUGGESTIONS[s] for s in missing_skills if s in PROJECT_SUGGESTIONS][:4]

    # Bullet improvements (enriched with Career Vault metrics when available).
    vault_clean = (data.vault_text or "").strip()
    vault_metric_sentences: list[str] = []
    if vault_clean:
        vault_metric_re = re.compile(
            r"(\$?\d+(?:\.\d+)?(?:%|ms|s\b|k|M|B|x|\+)?\s*(?:MAU|DAU|QPS|users|reduction|increase|queries|revenue|cost|speedup|team)?|\b\d[\d,]+\+?\b)",
            re.IGNORECASE,
        )
        for sentence in re.split(r"[.\n;]+", vault_clean):
            s = sentence.strip().lstrip("-•*▪‣◦ ").strip()
            if len(s) > 16 and vault_metric_re.search(s):
                vault_metric_sentences.append(s)

    bullet_improvements = []
    used_vault_sentences: set[str] = set()
    used_vault_for_analysis = False
    for b in bullets[:3]:
        clean_b = b.lstrip("-•*▪‣◦ ").strip()
        matched_vault = None
        if vault_metric_sentences:
            b_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", clean_b)}
            best_score = 0
            for candidate in vault_metric_sentences:
                if candidate in used_vault_sentences:
                    continue
                cand_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", candidate)}
                overlap = len(b_words & cand_words)
                if overlap > best_score:
                    best_score = overlap
                    matched_vault = candidate
        if matched_vault:
            used_vault_sentences.add(matched_vault)
            used_vault_for_analysis = True
            bullet_improvements.append({
                "original": clean_b,
                "improved": _synthesize_vault_bullet(clean_b, matched_vault),
                "reason": "Enriched with verified metrics from your Career Vault aligned to this role.",
            })
        else:
            improved_item = _improve_bullet(b)
            if improved_item is not None:
                bullet_improvements.append(improved_item)

    # Roadmap from missing skills.
    roadmap = []
    for skill in missing_skills[:6]:
        res = knowledge.resource_for(skill)
        gain = 6 if skill in HIGH_VALUE_SKILLS else 4
        roadmap.append({
            "skill": skill,
            "match_gain": gain,
            "resource": res["resource"],
            "resource_url": res["url"],
            "hours": res["hours"],
            "provider": res["provider"],
        })

    # Interview questions grounded in matched skills.
    questions: list[dict] = []
    for skill in strengths:
        if skill in QUESTION_TEMPLATES and len(questions) < 8:
            q, cat = QUESTION_TEMPLATES[skill]
            questions.append({"question": q, "category": cat, "based_on": skill, "hint": None})
    questions.append({
        "question": "Walk me through your most impactful project end to end — your specific contribution and the outcome.",
        "category": "Project Deep-Dive", "based_on": "resume", "hint": "Use STAR; quantify impact.",
    })
    questions.append({
        "question": "Tell me about a time you disagreed with a teammate or made a tough trade-off. How did you resolve it?",
        "category": "Behavioral", "based_on": "resume", "hint": None,
    })
    if profile and profile.get("values"):
        value = profile["values"][0]
        questions.append({
            "question": f"Give an example that shows how you embody '{value}'.",
            "category": "Behavioral", "based_on": f"{data.company} values", "hint": None,
        })
    questions = questions[:10]

    company_scoring = None
    if profile and data.company:
        company_name = data.company_profile.get("_display_name", data.company) if isinstance(data.company_profile, dict) else data.company
        company_scoring = _company_scoring(profile, company_name, resume_skills, resume_low)

    interview_prep = _interview_prep(
        company=data.company,
        role=data.role,
        strengths=strengths,
        missing_skills=missing_skills,
        jd_skills=jd_skills,
        profile=profile,
    )

    resume_additions = _resume_additions(
        data.role, data.company, strengths, missing_skills, jd_skills, quantified, resume_low
    )

    vault_verified_missing: list[str] = []
    if vault_clean:
        vault_skills = knowledge.extract_skills(vault_clean)
        vault_verified_missing = [s for s in missing_skills if s in vault_skills]
        if vault_verified_missing:
            used_vault_for_analysis = True
            skill_list = ", ".join(vault_verified_missing[:4])
            resume_additions = [
                {
                    "section": "Skills",
                    "add": f"Surface verified skills from your Career Vault that this job requires: {skill_list}.",
                    "reason": "Your Career Vault already shows hands-on experience with these target job skills, but they are missing from this resume.",
                },
                *resume_additions,
            ][:5]
        unrepresented_win = next(
            (
                s for s in vault_metric_sentences
                if s not in used_vault_sentences and s.lower()[:28] not in resume_low
            ),
            None,
        )
        if unrepresented_win:
            used_vault_for_analysis = True
            snippet = unrepresented_win[:140].rstrip("., ") + ("..." if len(unrepresented_win) > 140 else "")
            resume_additions = [
                *resume_additions[:4],
                {
                    "section": "Experience",
                    "add": f"Pull this quantified win from your Career Vault: \"{snippet}\"",
                    "reason": "Adds verified scale and measurable impact from your Career Vault directly relevant to this role.",
                },
            ][:5]

    role_label = (
        f"{data.role} at {data.company}" if data.role and data.company
        else data.role or (f"the role at {data.company}" if data.company else "this role")
    )
    if ats_score < 40:
        ats_line = (
            f"ATS alignment is {ats_score}/100 (needs major work). "
            "Fix structure, contact details, and standard headings before you apply."
        )
    elif ats_score < 60:
        ats_line = (
            f"ATS alignment is {ats_score}/100 (below average). "
            "Add job-specific keywords you can honestly claim, then tighten thin bullets."
        )
    elif ats_score < 75:
        ats_line = (
            f"ATS alignment is {ats_score}/100 (average). "
            "You have a usable foundation; tighten keywords and thin bullets for this job."
        )
    elif ats_score < 90:
        ats_line = f"ATS alignment is {ats_score}/100 (good) — generally application-ready for this JD."
    else:
        ats_line = (
            f"ATS alignment is {ats_score}/100 (excellent). "
            "Do not chase a perfect score; prep interview stories next."
        )
    if ats_score < 40:
        next_step = (
            "Highest-leverage move: rebuild the skeleton (Experience, Education, Skills, Projects) "
            "with real contact info, then re-check."
        )
    elif missing_skills:
        next_step = f"Highest-leverage move: close the gap on {', '.join(missing_skills[:3])}."
    elif quantified < 2:
        next_step = "Highest-leverage move: rewrite a few bullets with real numbers or outcomes."
    else:
        next_step = "Coverage of the required skills looks solid — focus prep on interview execution."
    summary = (
        f"Your resume is about a {overall_match}% match for {role_label}. "
        f"{ats_line} Interview readiness sits around {interview_probability}% "
        f"with {interview_risk.lower()} risk. {next_step}"
        + (
            f" Good news: your Career Vault already has verified evidence for {', '.join(vault_verified_missing[:3])} that you can add right away."
            if vault_verified_missing
            else (
                " Cross-referenced your Career Vault to enrich suggestions with verified metrics."
                if used_vault_for_analysis
                else ""
            )
        )
    )

    if overqualified:
        # The candidate already exceeds this role's level — don't hand them a beginner plan.
        missing_skills, missing_projects, roadmap = [], [], []
        interview_risk = "Low"
        referral_ready = True
        referral_recommendation = "Highly Recommended"
        referral_reason = level_fit_note or referral_reason
        summary = (
            f"You already exceed the typical bar for {role_label}. "
            + (level_fit_note or "")
            + " Skip beginner gap-filling — prep interview execution (coding speed and crisp stories) instead."
        )

    candidate_name = data.candidate_name or _guess_name(resume_text)

    return {
        "candidate_name": candidate_name,
        "target_company": data.company,
        "target_role": data.role,
        "level_fit": level_fit,
        "level_fit_note": level_fit_note,
        "resume_score": resume_score,
        "ats_score": ats_score,
        "experience_match": experience_match,
        "overall_match": overall_match,
        "interview_probability": interview_probability,
        "interview_risk": interview_risk,
        "referral_ready": referral_ready,
        "referral_recommendation": referral_recommendation,
        "referral_reason": referral_reason,
        "strengths": strengths,
        "missing_skills": missing_skills,
        "missing_projects": missing_projects,
        "bullet_improvements": bullet_improvements,
        "resume_additions": resume_additions,
        "placement_suggestions": _placement_suggestions(resume_text),
        "roadmap": roadmap,
        "interview_questions": questions,
        "company_scoring": company_scoring,
        "interview_prep": interview_prep,
        "summary": summary,
    }


def review(data: AnalysisInput) -> dict:
    """Heuristic, job-agnostic resume quality & structure review (no scores)."""
    resume_text = data.resume_text or ""
    resume_low = resume_text.lower()

    resume_skills = knowledge.extract_skills(resume_text)
    bullets = _extract_bullets(resume_text)
    quantified = len(re.findall(r"\d+\s*%|\$\d|\b\d{2,}\b", resume_text))
    word_count = len(resume_low.split())
    has_email = bool(re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", resume_low))
    has_phone = bool(re.search(r"(\+?\d[\d\s().-]{7,}\d)", resume_text))
    has_link = bool(re.search(r"https?://|\bwww\.|\blive at\b|\bdeployed\b|\bdemo\b|\.(?:in|dev|app|io)\b", resume_low))
    has_summary = "summary" in resume_low or "objective" in resume_low

    strengths: list[str] = []
    if len(bullets) >= 4:
        strengths.append("You describe your work in clear, scannable bullet points.")
    if quantified >= 3:
        strengths.append("Several bullets include concrete numbers, which shows measurable impact.")
    if len(resume_skills) >= 6:
        strengths.append(f"You list a solid range of concrete skills ({len(resume_skills)} detected).")
    if has_link:
        strengths.append("You include a project or portfolio link — good proof of real, shippable work.")
    if not strengths:
        strengths.append("You have the core sections in place to build on.")

    fixes: list[dict] = []
    if not has_summary:
        fixes.append({
            "section": "Summary",
            "add": "Add a 1-2 line summary at the top stating your focus and top strengths.",
            "reason": "A short summary orients the reader in the first few seconds.",
        })
    if quantified < 3:
        fixes.append({
            "section": "Experience",
            "add": "Quantify your top 2-3 bullets with concrete numbers (scale, %, latency, users, or $).",
            "reason": "Measurable outcomes are the strongest signal of impact.",
        })
    if not has_link:
        fixes.append({
            "section": "Projects",
            "add": "Deploy one project for free and add the live URL (plus the GitHub link).",
            "reason": "A working link a reader can click stands out more than a description alone.",
        })
    if not has_email or not has_phone:
        fixes.append({
            "section": "Contact",
            "add": "Add complete contact details (professional email and phone) and a LinkedIn or GitHub link.",
            "reason": "Recruiters need a complete, easy way to reach you.",
        })
    if word_count < 150:
        fixes.append({
            "section": "Experience",
            "add": "Expand thin sections with 2-4 concrete bullets each — what you built, how, and the result.",
            "reason": "The resume is short; add specific evidence of your work.",
        })
    if len(resume_skills) < 4:
        fixes.append({
            "section": "Skills",
            "add": "Group your concrete tools and technologies into a scannable Skills section.",
            "reason": "A clear skills list is easy to scan and highlights what you can do.",
        })

    vault_clean = (data.vault_text or "").strip()
    vault_metric_sentences: list[str] = []
    if vault_clean:
        vault_metric_re = re.compile(
            r"(\$?\d+(?:\.\d+)?(?:%|ms|s\b|k|M|B|x|\+)?\s*(?:MAU|DAU|QPS|users|reduction|increase|queries|revenue|cost|speedup|team)?|\b\d[\d,]+\+?\b)",
            re.IGNORECASE,
        )
        for sentence in re.split(r"[.\n;]+", vault_clean):
            s = sentence.strip().lstrip("-•*▪‣◦ ").strip()
            if len(s) > 16 and vault_metric_re.search(s):
                vault_metric_sentences.append(s)

    bullet_improvements: list[dict] = []
    used_vault_sentences: set[str] = set()
    used_vault_for_review = False
    for bullet in bullets[:3]:
        clean_bullet = bullet.lstrip("-•*▪‣◦ ").strip()
        matched_vault = None
        if vault_metric_sentences:
            bullet_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", clean_bullet)}
            best_score = 0
            for candidate in vault_metric_sentences:
                if candidate in used_vault_sentences:
                    continue
                cand_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", candidate)}
                overlap = len(bullet_words & cand_words)
                if overlap > best_score:
                    best_score = overlap
                    matched_vault = candidate
        if matched_vault:
            used_vault_sentences.add(matched_vault)
            used_vault_for_review = True
            bullet_improvements.append({
                "original": clean_bullet,
                "improved": _synthesize_vault_bullet(clean_bullet, matched_vault),
                "reason": "Enriched with verified metrics and outcomes from your Career Vault.",
            })
        else:
            improved_item = _improve_bullet(bullet)
            if improved_item is not None:
                bullet_improvements.append(improved_item)

    if vault_metric_sentences:
        unrepresented = next(
            (
                s for s in vault_metric_sentences
                if s not in used_vault_sentences and s.lower()[:28] not in resume_low
            ),
            None,
        )
        if unrepresented:
            used_vault_for_review = True
            snippet = unrepresented[:140].rstrip("., ") + ("..." if len(unrepresented) > 140 else "")
            fixes.insert(0, {
                "section": "Experience",
                "add": f"Bring in this quantified win from your Career Vault: \"{snippet}\"",
                "reason": "Your Career Vault already records measurable impact that is currently missing from this resume.",
            })

    placement_suggestions = _placement_suggestions(resume_text)

    focus: list[str] = []
    if placement_suggestions:
        focus.append("some content would be stronger in a different section (see structure suggestions)")
    if quantified < 3:
        focus.append("add numbers to your strongest bullets")
    if not has_summary:
        focus.append("lead with a short summary")
    if focus:
        summary = "Quick review of your resume's quality and structure: " + "; ".join(focus) + "."
    else:
        summary = "Quick review: the structure looks solid — keep bullets specific and tighten wording where you can."
    if used_vault_for_review:
        summary += " Cross-referenced your Career Vault to surface verified metrics and missing wins."

    return {
        "strengths": strengths[:4],
        "fixes": fixes[:6],
        "bullet_improvements": bullet_improvements,
        "placement_suggestions": placement_suggestions,
        "summary": summary,
    }


def _pick_vault_cover_letter_story(vault_text: str, jd_text: str) -> dict[str, str] | None:
    if not vault_text or not vault_text.strip():
        return None

    raw_sentences = [
        s.strip().lstrip("-•*▪‣◦ ").strip()
        for s in re.split(r"(?<=[.!?\n])\s+", vault_text)
        if len(s.strip()) > 15
    ]
    candidates = [
        s for s in raw_sentences
        if not s.startswith(("#", "---", "===")) and not s.startswith("#")
    ]
    if not candidates:
        return None

    metric_pattern = re.compile(
        r"(\$?\d+(?:\.\d+)?(?:%|ms|s|k|M|B|x|\+)?\s*(?:MAU|DAU|QPS|users|reduction|increase|queries|revenue|cost|speedup|team)?|\d+\+?)",
        re.IGNORECASE,
    )

    raw_jd_keywords = set(re.findall(r"\b[A-Za-z]{4,}\b", (jd_text or "").lower()))
    jd_keywords = {_simple_stem(w) for w in raw_jd_keywords if w not in _STOPWORDS}

    best_cand = candidates[0]
    best_score = -1.0

    for cand in candidates:
        cand_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", cand.lower()) if w not in _STOPWORDS}
        jd_overlap = len(cand_words & jd_keywords)
        has_metric = bool(metric_pattern.search(cand))
        metric_score = 3.0 if has_metric else 0.0
        score = (jd_overlap * 5.0) + metric_score
        if 35 <= len(cand) <= 220:
            score += 0.5
        if score > best_score:
            best_score = score
            best_cand = cand

    summary = best_cand[:120] + ("..." if len(best_cand) > 120 else "")
    return {
        "text": best_cand,
        "summary": summary,
    }


def cover_letter(data: AnalysisInput, *, tone: str, length: str) -> dict:
    """Heuristic, deterministic cover letter from the resume + JD (fallback)."""
    resume_text = data.resume_text or ""
    jd_text = data.jd_text or ""
    vault_text = data.vault_text or ""
    name = data.candidate_name or _guess_name(resume_text) or "Candidate"
    company = data.company or "your team"
    role = data.role or "this role"

    resume_skills = knowledge.extract_skills(resume_text)
    jd_skills = knowledge.extract_skills(jd_text)
    top = (sorted(resume_skills & jd_skills) or sorted(resume_skills))[:4]

    greeting = "Dear Hiring Manager," if tone == "formal" else "Hi there,"
    closing = "Sincerely," if tone == "formal" else "Best,"

    opening = f"I'm excited to apply for {role}" + (f" at {company}" if data.company else "") + "."
    if len(top) >= 2:
        skills_line = "My experience with " + ", ".join(top[:-1]) + " and " + top[-1] + " lines up closely with what the role needs."
    elif top:
        skills_line = f"My experience with {top[0]} lines up closely with what the role needs."
    else:
        skills_line = "My background lines up well with the responsibilities described."

    bullets = _extract_bullets(resume_text)
    evidence = bullets[0].lstrip("-\u2022*\u25aa\u2023\u25e6 ").strip() if bullets else ""
    if evidence:
        evidence_line = "For example, " + evidence[:1].lower() + evidence[1:]
        if not evidence_line.endswith("."):
            evidence_line += "."
    else:
        evidence_line = "I've consistently delivered practical, production-ready work."

    vault_story_used: str | None = None
    vault_evidence_line: str | None = None
    if vault_text.strip():
        chosen_story = _pick_vault_cover_letter_story(vault_text, jd_text)
        if chosen_story:
            vault_story_used = chosen_story["summary"]
            clean_text = chosen_story["text"].rstrip(".")
            if tone == "formal":
                vault_evidence_line = (
                    f"In particular, my career vault records highlight a relevant milestone: {clean_text}. "
                    f"This experience directly reinforces my ability to deliver results for {company}."
                )
            else:
                vault_evidence_line = (
                    f"One project I'm especially proud of from my vault: {clean_text}. "
                    f"I'm eager to bring that same hands-on problem-solving to {company}."
                )

    closing_para = f"I'd welcome the chance to discuss how I can contribute to {company}."

    paragraphs = [f"{opening} {skills_line}"]
    if vault_evidence_line:
        paragraphs.append(vault_evidence_line)
    if length != "short":
        if not vault_evidence_line or length == "long":
            paragraphs.append(evidence_line)
    if length == "long":
        paragraphs.append(
            "Beyond the specific tools, I care about writing clear, maintainable code and shipping "
            "work that holds up in production."
        )
    paragraphs.append(closing_para)

    body = greeting + "\n\n" + "\n\n".join(paragraphs) + "\n\n" + closing + "\n" + name
    return {
        "body": body,
        "vault_story_used": vault_story_used,
    }


def outreach_kit(data: AnalysisInput, *, recipient_role: str = "recruiter") -> dict:
    """Heuristic, deterministic recruiter outreach messages from resume + JD."""
    resume_text = data.resume_text or ""
    jd_text = data.jd_text or ""
    vault_text = data.vault_text or ""
    name = data.candidate_name or _guess_name(resume_text) or "Candidate"
    company = data.company or "your team"
    role = data.role or "this role"

    resume_skills = knowledge.extract_skills(resume_text)
    jd_skills = knowledge.extract_skills(jd_text)
    top_skills = (sorted(resume_skills & jd_skills) or sorted(resume_skills))[:3]
    skills_phrase = (
        f"{', '.join(top_skills[:-1])} and {top_skills[-1]}"
        if len(top_skills) >= 2
        else (top_skills[0] if top_skills else "modern software engineering")
    )

    bullets = _extract_bullets(resume_text)
    evidence = bullets[0].lstrip("-•*▪‣◦ ").strip() if bullets else ""

    vault_story_used: str | None = None
    proof_point: str = ""
    if vault_text.strip():
        chosen_story = _pick_vault_cover_letter_story(vault_text, jd_text)
        if chosen_story:
            vault_story_used = chosen_story["summary"]
            proof_point = chosen_story["text"].rstrip(".")
    if not proof_point and evidence:
        proof_point = evidence.rstrip(".")
    if not proof_point:
        proof_point = f"built production-ready systems using {skills_phrase}"

    # 1. LinkedIn connection note: strictly <= 300 characters
    if recipient_role == "hiring_manager":
        note = f"Hi, noticed your engineering team at {company} is hiring for {role}. I recently {proof_point[:85].strip()}. Just applied and would love to connect!"
    elif recipient_role == "alumni_peer":
        note = f"Hi, came across your work at {company} while exploring the {role} opening. I specialize in {skills_phrase[:70]}. Would love to connect and follow your team's updates!"
    else:  # recruiter
        note = f"Hi, saw you lead hiring at {company} for {role}. My background centers on {skills_phrase[:70]}. I just submitted my application and would love to connect!"

    if len(note) > 300:
        note = note[:297].rstrip() + "..."

    # 2. LinkedIn InMail / Short DM (under 100 words)
    if recipient_role == "hiring_manager":
        inmail = (
            f"Hi [Name],\n\n"
            f"Noticed you are leading the team for the {role} position at {company}. "
            f"My technical background centers on {skills_phrase}, and I recently {proof_point}.\n\n"
            f"I just applied through the portal. Would you be open to a 5-minute chat this week on what your team is prioritizing?"
        )
    elif recipient_role == "alumni_peer":
        inmail = (
            f"Hi [Name],\n\n"
            f"I came across your profile while researching the {role} role at {company}. "
            f"I've been working extensively with {skills_phrase} and recently {proof_point}.\n\n"
            f"Would you be open to sharing a quick tip on what makes an engineer thrive on your team?"
        )
    else:
        inmail = (
            f"Hi [Name],\n\n"
            f"I saw you are recruiting for the {role} role at {company}. "
            f"My experience directly matches your core stack ({skills_phrase}), and I recently {proof_point}.\n\n"
            f"I've submitted my application online. Would you be open to a quick 5-minute conversation to see if my background fits your current pipeline?"
        )

    # 3. Email Subject
    email_subject = f"Application follow-up: {role} - {name}"

    # 4. Cold Email Body
    cold_email = (
        f"Hi [Name],\n\n"
        f"I recently applied for the {role} position at {company} and wanted to reach out directly. "
        f"With hands-on experience in {skills_phrase}, I've focused on shipping reliable software that drives measurable results:\n\n"
        f"- {proof_point}\n\n"
        f"I've attached my resume for your convenience. Would you be open to a brief 5-minute call this Thursday or Friday to discuss how I can contribute to {company}?\n\n"
        f"Best regards,\n{name}"
    )

    # 5. Follow-Up Email Body (3-5 days later)
    follow_up = (
        f"Hi [Name],\n\n"
        f"Following up briefly on my note below regarding the {role} opening at {company}. "
        f"I remain very interested in the team's work with {skills_phrase} and would love to connect if my background aligns with your current hiring priorities.\n\n"
        f"Thanks again for your time and consideration,\n{name}"
    )

    # 6. LinkedIn search query
    company_query = company if company != "your team" else "tech"
    role_query = role if role != "this role" else "software engineer"
    search_query = f'site:linkedin.com/in "{company_query}" recruiter OR "talent acquisition" "{role_query}"'

    return {
        "linkedin_connection_note": note,
        "linkedin_inmail": inmail,
        "email_subject": email_subject,
        "cold_email_body": cold_email,
        "follow_up_email_body": follow_up,
        "search_query_linkedin": search_query,
        "vault_story_used": vault_story_used,
    }


class MockProvider(LLMProvider):
    name = "mock"

    async def analyze(self, data: AnalysisInput) -> dict:
        return analyze(data)

    async def review_resume(self, data: AnalysisInput) -> dict:
        return review(data)

    async def generate_cover_letter(self, data: AnalysisInput, *, tone: str, length: str) -> dict:
        return cover_letter(data, tone=tone, length=length)

    async def generate_outreach_kit(self, data: AnalysisInput, *, recipient_role: str = "recruiter") -> dict:
        return outreach_kit(data, recipient_role=recipient_role)

    async def evaluate_suggestions(self, data: AnalysisInput, suggestions: list[dict]) -> dict | None:
        """Deterministic local evaluator for zero-key development and tests.

        Production Azure evaluation adds a second independent model check. This
        fallback deliberately returns conservative scores and no document text.
        """
        evaluations = []
        for suggestion in suggestions:
            evidence = suggestion.get("evidence") or []
            has_resume_or_jd_evidence = any(
                item.get("source") in {"resume", "job_description"}
                for item in evidence
                if isinstance(item, dict)
            )
            evaluations.append({
                "id": suggestion.get("id", ""),
                "groundedness": 90 if has_resume_or_jd_evidence else 35,
                "role_relevance": 88 if data.jd_text.strip() else 20,
                "actionability": 82,
                "clarity": 86,
                "hallucination_risk": 15 if has_resume_or_jd_evidence else 55,
                "passed": has_resume_or_jd_evidence and bool(data.jd_text.strip()),
                "flags": [] if has_resume_or_jd_evidence and data.jd_text.strip() else ["needs_source_review"],
                "explanation": (
                    "Rule-based evaluation found source evidence and a target job description."
                    if has_resume_or_jd_evidence and data.jd_text.strip()
                    else "Rule-based evaluation could not verify the source evidence."
                ),
            })
        return {"evaluations": evaluations}

    async def upgrade_resume_with_vault(
        self,
        *,
        resume_data: dict,
        vault_text: str,
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Deterministic vault upgrade engine for local testing and development."""
        return upgrade_resume_from_vault_mock(
            resume_data=resume_data,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=jd_text,
        )

    async def polish_career_vault(
        self,
        *,
        vault_text: str,
    ) -> dict:
        """Deterministic vault noise stripper and markdown formatter for local testing."""
        return polish_career_vault_mock(vault_text)

    async def generate_resume_from_vault(
        self,
        *,
        vault_text: str,
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Deterministic resume synthesis engine from Career Vault for testing and development."""
        return generate_resume_from_vault_mock(
            vault_text=vault_text,
            target_role=target_role,
            jd_text=jd_text,
        )

    async def rewrite_bullet_inline(
        self,
        *,
        bullet_text: str,
        action: str,
        section: str = "experience",
        entry_title: str | None = None,
        entry_subtitle: str | None = None,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Deterministic single-bullet inline rewrite for local development and tests."""
        return rewrite_bullet_inline_mock(
            bullet_text=bullet_text,
            action=action,
            section=section,
            entry_title=entry_title,
            entry_subtitle=entry_subtitle,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=jd_text,
        )

    async def draft_summary_inline(
        self,
        *,
        resume_data: dict,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
        tone: str = "concise",
    ) -> dict:
        """Deterministic 2 to 3 line summary drafter for local development and tests."""
        return draft_summary_inline_mock(
            resume_data=resume_data,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=jd_text,
            tone=tone,
        )

    async def trim_long_bullets(
        self,
        *,
        bullets: list[dict],
        vault_text: str = "",
    ) -> dict:
        """Deterministic 1-page bullet condenser that removes filler while keeping every metric."""
        return trim_long_bullets_mock(bullets=bullets, vault_text=vault_text)

    async def suggest_skills_inline(
        self,
        *,
        resume_data: dict,
        vault_text: str = "",
        target_role: str | None = None,
        jd_text: str | None = None,
    ) -> dict:
        """Deterministic skills organizer and verified Career Vault skill extractor."""
        return suggest_skills_inline_mock(
            resume_data=resume_data,
            vault_text=vault_text,
            target_role=target_role,
            jd_text=jd_text,
        )

    async def enrich_vault_metric_bullet(
        self,
        *,
        original_bullet: str,
        answers: list[dict[str, str]],
        section_title: str | None = None,
    ) -> dict:
        """Deterministic Google XYZ synthesizer combining original vault bullet with user metric answers."""
        return enrich_vault_metric_bullet_mock(
            original_bullet=original_bullet,
            answers=answers,
            section_title=section_title,
        )


def generate_resume_from_vault_mock(
    *,
    vault_text: str,
    target_role: str | None = None,
    jd_text: str | None = None,
) -> dict:
    from app.services import knowledge

    name = _guess_name(vault_text) or "Alex Candidate"
    email_match = re.search(r"[\w\.-]+@[\w\.-]+\.\w+", vault_text)
    email = email_match.group(0) if email_match else "alex.candidate@example.com"

    phone_match = re.search(r"(\+?\d[\d\s\-\(\)]{8,16}\d)", vault_text)
    phone = phone_match.group(0).strip() if phone_match else None

    location_match = re.search(r"(?:Location|Based in|City):\s*([^\n]+)", vault_text, re.IGNORECASE)
    location = location_match.group(1).strip() if location_match else "Seattle, WA"

    links = []
    linkedin_match = re.search(r"(https?://(?:www\.)?linkedin\.com/in/[\w\-]+)", vault_text, re.IGNORECASE)
    if linkedin_match:
        links.append({"id": "link-linkedin", "label": "LinkedIn", "url": linkedin_match.group(0)})

    github_match = re.search(r"(https?://(?:www\.)?github\.com/[\w\-]+)", vault_text, re.IGNORECASE)
    if github_match:
        links.append({"id": "link-github", "label": "GitHub", "url": github_match.group(0)})

    extracted_bullets = _extract_bullets(vault_text)
    if not extracted_bullets:
        extracted_bullets = [
            "Architected and deployed distributed cloud microservices with 99.99% availability.",
            "Engineered transactional pipelines in PostgreSQL, reducing query latency by 45%.",
            "Spearheaded automated CI/CD deployment pipelines using Docker and Kubernetes.",
        ]

    role_title = target_role or "Senior Software Engineer"
    exp_bullets = [
        {"id": f"b-{i+1}", "text": b.lstrip("-•*▪‣◦ ").strip()}
        for i, b in enumerate(extracted_bullets[:6])
    ]

    experiences = [
        {
            "id": "exp-1",
            "organization": "Enterprise Engineering Corp",
            "title": role_title,
            "title_bold": False,
            "location": location,
            "start_date": "2021",
            "end_date": "Present",
            "bullets": exp_bullets,
        }
    ]

    vault_skills = list(knowledge.extract_skills(vault_text))
    if not vault_skills:
        vault_skills = ["Python", "Go", "Docker", "Kubernetes", "PostgreSQL", "AWS"]

    skill_groups = [
        {
            "id": "sg-1",
            "label": "Core Technologies",
            "skills": vault_skills[:6],
        }
    ]
    if len(vault_skills) > 6:
        skill_groups.append({
            "id": "sg-2",
            "label": "Tools & Infrastructure",
            "skills": vault_skills[6:12],
        })

    education = [
        {
            "id": "edu-1",
            "institution": "University of Technology",
            "credential": "B.S. in Computer Science",
            "location": location,
            "start_date": "2017",
            "end_date": "2021",
            "gpa": None,
            "honors": [],
            "coursework": [],
            "links": [],
            "details": [],
        }
    ]

    missing_fields = []
    if not phone:
        missing_fields.append("phone")
    if not linkedin_match:
        missing_fields.append("linkedin")

    matched_competencies = []
    if jd_text:
        jd_skills = list(knowledge.extract_skills(jd_text))
        matched_competencies = [s for s in jd_skills if s in vault_skills][:5]
    if not matched_competencies:
        matched_competencies = ["Distributed Systems & Reliability", "Cloud Architecture"]

    resume_dict = {
        "schema_version": "2",
        "contact": {
            "full_name": name,
            "email": email,
            "phone": phone,
            "location": location,
            "links": links,
        },
        "summary": f"Results-driven {role_title} with proven track record of shipping resilient, high-scale systems and driving measurable business impact.",
        "experience": experiences,
        "education": education,
        "projects": [],
        "achievements": [],
        "skills": skill_groups,
        "section_order": ["summary", "education", "experience", "projects", "achievements", "skills"],
    }

    return {
        "resume": resume_dict,
        "missing_fields": missing_fields,
        "matched_competencies": matched_competencies,
        "vault_bullets_used": len(exp_bullets),
    }




def _synthesize_vault_bullet(original: str, vault_match: str) -> str:
    orig = original.lstrip("-•*▪‣◦ ").strip().rstrip(".")
    match = vault_match.lstrip("-•*▪‣◦ ").strip().rstrip(".")
    orig_lower = orig.lower()

    weak_prefixes = [
        ("worked on", "Engineered"),
        ("responsible for", "Spearheaded"),
        ("helped with", "Collaborated to architect"),
        ("assisted with", "Implemented"),
        ("helped", "Co-engineered"),
        ("assisted", "Co-developed"),
        ("handled", "Managed and scaled"),
        ("participated in", "Contributed to engineering"),
    ]
    for weak, strong in weak_prefixes:
        if orig_lower.startswith(weak):
            orig = strong + orig[len(weak):]
            break

    if match and match[0].isupper() and len(match.split()) >= 3:
        first_word = match.split()[0].lower()
        if first_word in ACTION_VERBS or first_word.endswith("ed") or first_word.endswith("ing"):
            return f"{orig}, {match[0].lower() + match[1:]}."
    return f"{orig} by integrating {match[0].lower() + match[1:]}."


def _simple_stem(w: str) -> str:
    w = w.lower()
    if w.endswith("ies") and len(w) > 5:
        return w[:-3] + "y"
    for s in ("ing", "ed", "es", "s"):
        if w.endswith(s) and len(w) > len(s) + 2:
            return w[:-len(s)]
    return w


def upgrade_resume_from_vault_mock(
    *,
    resume_data: dict,
    vault_text: str,
    target_role: str | None = None,
    jd_text: str | None = None,
) -> dict:
    if not vault_text or not vault_text.strip():
        return {
            "upgrades": [],
            "recommended_additions": [],
            "metric_prompts": [],
        }

    vault_clean = vault_text.strip()
    vault_sentences = [s.strip() for s in re.split(r"[.\n;]+", vault_clean) if len(s.strip()) > 8]

    metric_pattern = re.compile(
        r"(\$?\d+(?:\.\d+)?(?:%|ms|s|k|M|B|x|\+)?\s*(?:MAU|DAU|QPS|users|reduction|increase|queries|revenue|cost|speedup|team)?|\d+\+?)",
        re.IGNORECASE,
    )
    metric_sentences = [s for s in vault_sentences if metric_pattern.search(s)]

    upgrades = []
    used_sentences = set()

    raw_jd_keywords = set(re.findall(r"\b[A-Za-z]{4,}\b", f"{target_role or ''} {jd_text or ''}".lower()))
    jd_keywords = {_simple_stem(w) for w in raw_jd_keywords}

    experiences = resume_data.get("experience") or []
    for exp_idx, exp in enumerate(experiences):
        if not isinstance(exp, dict):
            continue
        company = exp.get("organization") or exp.get("company") or "Experience"
        bullets = exp.get("bullets") or []
        for bullet_idx, bullet in enumerate(bullets):
            bullet_text = bullet.get("text", "") if isinstance(bullet, dict) else str(bullet)
            if not bullet_text.strip():
                continue

            bullet_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", bullet_text)}
            best_match = None
            best_score = 0
            for s in metric_sentences:
                if s in used_sentences:
                    continue
                s_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", s)}
                overlap = len(bullet_words & s_words)
                # Primary match is semantic topic overlap with the candidate's bullet;
                # JD overlap acts as the relevance tie-breaker/booster
                jd_overlap = len(jd_keywords & s_words)
                total_score = (overlap * 10) + jd_overlap
                if total_score > best_score:
                    best_score = total_score
                    best_match = s

            if not best_match and metric_sentences:
                for s in metric_sentences:
                    if s not in used_sentences:
                        best_match = s
                        break

            if best_match:
                used_sentences.add(best_match)
                metrics_found = [m.group(0).strip() for m in metric_pattern.finditer(best_match) if m.group(0).strip()]
                improved = _synthesize_vault_bullet(bullet_text, best_match)
                bullet_id = bullet.get("id") if isinstance(bullet, dict) else f"exp-{exp_idx}-bullet-{bullet_idx}"

                # Compute matched requirement title
                matching_kws = [kw.capitalize() for kw in raw_jd_keywords if kw in best_match.lower()][:2]
                if matching_kws:
                    matched_req = f"{' & '.join(matching_kws)} Experience"
                elif target_role:
                    matched_req = f"{target_role} Core Competency"
                else:
                    matched_req = "High-Impact Production Engineering"

                upgrades.append({
                    "bullet_id": bullet_id,
                    "section": "experience",
                    "entry_title": company,
                    "original": bullet_text,
                    "improved": improved,
                    "metrics_added": metrics_found or ["quantifiable impact from vault"],
                    "matched_jd_requirement": matched_req,
                    "jd_alignment_reason": f"Directly proves {matched_req.lower()} required for {target_role or 'the target role'}.",
                    "vault_source_excerpt": best_match,
                })
                if len(upgrades) >= 3:
                    break
        if len(upgrades) >= 3:
            break

    additions = []
    unused_metric_sentences = [s for s in metric_sentences if s not in used_sentences]
    if unused_metric_sentences:
        candidate_s = unused_metric_sentences[0].lstrip("-•*▪‣◦ ").strip().rstrip(".")
        first_word = candidate_s.split()[0].lower() if candidate_s.split() else ""
        if first_word in ACTION_VERBS or first_word.endswith("ed"):
            formatted_bullet = candidate_s[0].upper() + candidate_s[1:] + "."
        else:
            formatted_bullet = f"Spearheaded {candidate_s[0].lower() + candidate_s[1:]}."

        matching_kws = [kw.capitalize() for kw in raw_jd_keywords if kw in candidate_s.lower()][:2]
        addition_req = f"{' & '.join(matching_kws)} Initiative" if matching_kws else (f"{target_role} Skill" if target_role else "Production Initiative")

        additions.append({
            "section": "projects",
            "entry_title": "Key Vault Initiative",
            "bullet": formatted_bullet,
            "matched_jd_requirement": addition_req,
            "reason": f"High-impact quantified accomplishment mined from Career Vault that substantiates {addition_req.lower()}.",
        })

    prompts = []
    non_metric_sentences = [s for s in vault_sentences if not metric_pattern.search(s) and len(s) > 20]
    if non_metric_sentences:
        snippet = non_metric_sentences[0].lstrip("-•*▪‣◦ ").strip()
        proj_title = snippet[:36].rstrip(",.- ") + ("..." if len(snippet) > 36 else "")
        prompts.append({
            "project_name": proj_title,
            "question": f"For your work on '{proj_title}': What was the measurable impact? (e.g. latency/runtime reduction, user/query scale, or infrastructure cost savings)",
            "suggested_metric_types": [
                "Latency / runtime reduction (ms or %)",
                "System throughput / scale (QPS or DAU)",
                "Cost / infrastructure savings ($)",
                "Defect / incident reduction (%)",
            ],
        })

    return {
        "upgrades": upgrades,
        "recommended_additions": additions,
        "metric_prompts": prompts,
    }


def polish_career_vault_mock(vault_text: str) -> dict:
    """Deterministic vault noise stripper and markdown formatter for local testing."""
    import re

    if not vault_text or not vault_text.strip():
        return {
            "polished_content": "",
            "removed_code_blocks_count": 0,
            "summary": "Vault content was empty.",
        }

    text = vault_text.strip()
    removed_count = 0

    # 1. Strip fenced code blocks ``` ... ```
    fenced_blocks = re.findall(r"```[\w]*\n?[\s\S]*?```", text)
    if fenced_blocks:
        removed_count += len(fenced_blocks)
        text = re.sub(r"```[\w]*\n?[\s\S]*?```", "", text)

    # 2. Filter line by line
    lines = text.split("\n")
    kept_lines: list[str] = []
    in_stack_trace = False

    code_keywords = (
        "def ", "class ", "import ", "from ", "export ", "const ", "let ", "var ",
        "function(", "function ", "SELECT ", "INSERT INTO ", "UPDATE ", "DELETE FROM ",
        "CREATE TABLE ", "curl ", "http://", "https://localhost", "{\"error\":",
    )

    for line in lines:
        stripped = line.strip()
        if not stripped:
            if kept_lines and kept_lines[-1] != "":
                kept_lines.append("")
            continue

        # Detect stack trace start
        if any(tr in stripped for tr in ("Traceback (most recent call last):", "Exception in thread", "Caused by:")):
            in_stack_trace = True
            removed_count += 1
            continue
        if in_stack_trace:
            if stripped.startswith("File \"") or stripped.startswith("at ") or "Error:" in stripped:
                continue
            else:
                in_stack_trace = False

        # Detect terminal commands / log lines
        if stripped.startswith(("$ ", ">>> ", "> git ", "npm run ", "docker run ", "kubectl ")):
            removed_count += 1
            continue

        # Detect pure code lines
        if any(stripped.startswith(kw) for kw in code_keywords) and not stripped.startswith("-"):
            removed_count += 1
            continue

        kept_lines.append(line)

    cleaned_text = "\n".join(kept_lines).strip()

    # Format into standard section headings if none exist
    if "## " in cleaned_text or "### " in cleaned_text:
        polished_markdown = cleaned_text
    else:
        bullets = []
        for line in cleaned_text.splitlines():
            line_str = line.strip()
            if not line_str:
                continue
            if line_str.startswith("#"):
                bullets.append(line_str)
            else:
                clean_bullet = line_str.lstrip("-•*▪‣◦ ").strip()
                bullets.append(f"- {clean_bullet}")

        polished_markdown = (
            "## 🏢 Experience & Engineering Highlights\n\n"
            "### 🚀 Architecture & Impact\n"
            + "\n".join(bullets)
        )

    summary = (
        f"Removed {removed_count} code block(s) and technical trace(s); organized notes into clean markdown."
        if removed_count > 0
        else "Formatted and polished notes into clean markdown."
    )

    return {
        "polished_content": polished_markdown,
        "removed_code_blocks_count": removed_count,
        "summary": summary,
    }


def _strengthen_verb(text: str) -> str:
    clean = text.lstrip("-•*▪‣◦ ").strip()
    lower = clean.lower()
    weak_prefixes = [
        ("worked on", "Engineered"),
        ("responsible for", "Spearheaded"),
        ("helped with", "Collaborated to architect"),
        ("assisted with", "Implemented"),
        ("helped", "Co-engineered"),
        ("assisted", "Co-developed"),
        ("handled", "Owned and scaled"),
        ("participated in", "Contributed to"),
        ("maintained", "Hardened and maintained"),
        ("used", "Leveraged"),
    ]
    for weak, strong in weak_prefixes:
        if lower.startswith(weak):
            return strong + clean[len(weak):]
    if clean and not clean[0].isupper():
        return clean[0].upper() + clean[1:]
    return clean


def rewrite_bullet_inline_mock(
    *,
    bullet_text: str,
    action: str,
    section: str = "experience",
    entry_title: str | None = None,
    entry_subtitle: str | None = None,
    vault_text: str = "",
    target_role: str | None = None,
    jd_text: str | None = None,
) -> dict:
    original = bullet_text.strip()
    metric_pattern = re.compile(
        r"(\$?\d+(?:\.\d+)?(?:%|ms|s|k|M|B|x|\+)?\s*(?:MAU|DAU|QPS|users|reduction|increase|queries|revenue|cost|speedup|team)?|\d+\+?)",
        re.IGNORECASE,
    )

    vault_clean = (vault_text or "").strip()
    vault_sentences = [s.strip() for s in re.split(r"[.\n;]+", vault_clean) if len(s.strip()) > 8]
    metric_sentences = [s for s in vault_sentences if metric_pattern.search(s)]

    context_words = {
        _simple_stem(w)
        for w in re.findall(r"\b[A-Za-z]{4,}\b", f"{original} {entry_title or ''} {entry_subtitle or ''}")
    }
    best_vault_match = None
    best_score = -1
    for sentence in metric_sentences:
        s_words = {_simple_stem(w) for w in re.findall(r"\b[A-Za-z]{4,}\b", sentence)}
        score = len(context_words & s_words)
        if score > best_score:
            best_score = score
            best_vault_match = sentence

    if action == "vault_metric":
        if best_vault_match:
            metrics_found = [m.group(0).strip() for m in metric_pattern.finditer(best_vault_match) if m.group(0).strip()]
            improved = _synthesize_vault_bullet(original, best_vault_match)
            return {
                "improved": improved,
                "reason": "Wove verified metrics from your Career Vault directly into this bullet.",
                "vault_excerpt": best_vault_match,
                "metrics_added": metrics_found[:4],
                "used_vault": True,
            }
        improved = _strengthen_verb(original)
        if not improved.endswith("."):
            improved += "."
        return {
            "improved": improved,
            "reason": (
                "No matching numeric metric was found in your Career Vault for this item. "
                "Strengthened the opening verb without inventing numbers."
            ),
            "vault_excerpt": "",
            "metrics_added": [],
            "used_vault": False,
        }

    if action == "shorten":
        tight = _strengthen_verb(original)
        for filler in (
            r"\bin order to\b",
            r"\beffectively\b",
            r"\bsuccessfully\b",
            r"\bvarious\b",
            r"\bmultiple different\b",
            r"\bthat was responsible for\b",
        ):
            tight = re.sub(filler, "", tight, flags=re.IGNORECASE)
        tight = re.sub(r"\s{2,}", " ", tight).strip().rstrip(".,;")
        words = tight.split()
        if len(words) > 18:
            tight = " ".join(words[:17]).rstrip(",;:-")
        if not tight.endswith("."):
            tight += "."
        return {
            "improved": tight,
            "reason": "Trimmed filler wording so the bullet fits cleanly on one line while preserving core facts.",
            "vault_excerpt": "",
            "metrics_added": [],
            "used_vault": False,
        }

    if action == "tailor":
        jd_skills = sorted(knowledge.extract_skills(f"{target_role or ''} {jd_text or ''}"))
        bullet_lower = original.lower()
        vault_lower = vault_clean.lower()
        # Only weave a JD skill if it already appears in the candidate's Vault (never fabricate).
        grounded_skill = next(
            (skill for skill in jd_skills if skill.lower() not in bullet_lower and skill.lower() in vault_lower),
            None,
        )
        strengthened = _strengthen_verb(original).rstrip(".")
        if grounded_skill and best_vault_match:
            improved = f"{strengthened} using {grounded_skill}, aligned with {target_role or 'the target role'}."
            return {
                "improved": improved,
                "reason": f"Highlighted verified {grounded_skill} experience from your Career Vault to match the job description.",
                "vault_excerpt": best_vault_match,
                "metrics_added": [],
                "used_vault": True,
            }
        if best_vault_match and best_score > 0:
            improved = _synthesize_vault_bullet(original, best_vault_match)
            metrics_found = [m.group(0).strip() for m in metric_pattern.finditer(best_vault_match) if m.group(0).strip()]
            return {
                "improved": improved,
                "reason": f"Aligned wording and verified Career Vault outcomes with {target_role or 'the target role'}.",
                "vault_excerpt": best_vault_match,
                "metrics_added": metrics_found[:4],
                "used_vault": True,
            }
        improved = f"{strengthened}."
        return {
            "improved": improved,
            "reason": f"Refined ownership phrasing for {target_role or 'the target role'} without adding unverified claims.",
            "vault_excerpt": "",
            "metrics_added": [],
            "used_vault": False,
        }

    # Default: "sharpen"
    improved = _strengthen_verb(original).rstrip(".")
    if improved.lower() == original.lower().rstrip("."):
        improved = f"Delivered {improved[0].lower() + improved[1:]}" if len(improved) > 1 else improved
    improved = improved.rstrip(".") + "."
    return {
        "improved": improved,
        "reason": "Upgraded opening verb and phrasing for stronger ownership and recruiter clarity.",
        "vault_excerpt": "",
        "metrics_added": [],
        "used_vault": False,
    }


def draft_summary_inline_mock(
    *,
    resume_data: dict,
    vault_text: str = "",
    target_role: str | None = None,
    jd_text: str | None = None,
    tone: str = "concise",
) -> dict:
    experiences = resume_data.get("experience") or []
    skills_groups = resume_data.get("skills") or []
    projects = resume_data.get("projects") or []

    first_title = next(
        (str(exp.get("title") or "").strip() for exp in experiences if isinstance(exp, dict) and str(exp.get("title") or "").strip()),
        "",
    )
    role_label = (target_role or "").strip() or first_title or "Software Engineer"

    skills: list[str] = []
    for group in skills_groups:
        if isinstance(group, dict):
            for skill in group.get("skills") or []:
                s = str(skill).strip()
                if s and s not in skills:
                    skills.append(s)
    if not skills:
        for proj in projects:
            if isinstance(proj, dict):
                for tech in proj.get("technologies") or []:
                    t = str(tech).strip()
                    if t and t not in skills:
                        skills.append(t)

    top_skills = ", ".join(skills[:4]) if skills else "production software systems"
    metric_pattern = re.compile(r"(\$?\d+(?:\.\d+)?(?:%|ms|s|k|M|B|x|\+))", re.IGNORECASE)

    vault_clean = (vault_text or "").strip()
    vault_highlight = ""
    if vault_clean:
        for sentence in re.split(r"[.\n;]+", vault_clean):
            s = sentence.strip().lstrip("-•*▪‣◦ ").strip()
            if len(s) > 16 and metric_pattern.search(s):
                vault_highlight = s
                break

    resume_metric_bullet = ""
    for exp in experiences:
        if not isinstance(exp, dict):
            continue
        for b in exp.get("bullets") or []:
            txt = (b.get("text") if isinstance(b, dict) else str(b)).strip()
            if txt and metric_pattern.search(txt):
                resume_metric_bullet = txt
                break
        if resume_metric_bullet:
            break

    highlights_used: list[str] = []
    used_vault = False
    if vault_highlight:
        highlights_used.append(vault_highlight)
        used_vault = True
    if resume_metric_bullet:
        highlights_used.append(resume_metric_bullet)
    if skills:
        highlights_used.append(f"Core stack: {top_skills}")

    if tone == "technical":
        summary = (
            f"{role_label} focused on building reliable systems with {top_skills}. "
            + (
                f"Proven track record delivering measurable performance gains, including {vault_highlight[0].lower() + vault_highlight[1:].rstrip('.')}."
                if vault_highlight
                else "Experienced in taking production architectures from design through observable, high-availability delivery."
            )
        )
        reason = "Emphasized technical depth, core stack, and verified system outcomes."
    elif tone == "leadership":
        summary = (
            f"{role_label} known for end-to-end technical ownership across {top_skills}. "
            + (
                f"Partnered across engineering teams to ship high-impact work, including {vault_highlight[0].lower() + vault_highlight[1:].rstrip('.')}."
                if vault_highlight
                else "Combines architectural judgment with hands-on delivery to improve system reliability and team velocity."
            )
        )
        reason = "Highlighted ownership, cross-team impact, and delivery outcomes."
    else:
        summary = (
            f"{role_label} specializing in {top_skills} with a focus on measurable product and systems impact. "
            + (
                f"Track record includes {vault_highlight[0].lower() + vault_highlight[1:].rstrip('.')}."
                if vault_highlight
                else "Experienced shipping reliable, well-tested software end to end."
            )
        )
        reason = (
            "Drafted a crisp 2 to 3 line summary grounded in your active resume and Career Vault."
            if used_vault
            else "Drafted a crisp 2 to 3 line summary grounded in your active resume."
        )

    return {
        "summary": summary.strip(),
        "reason": reason,
        "highlights_used": highlights_used[:3],
        "used_vault": used_vault,
    }


_TRIM_METRIC_RE = re.compile(
    r"(?:\$\d[\d,.]*(?:[kKmMbB])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kKmMbB]\+?\b|\+)|\b\d[\d,]+\+?\b)",
    re.IGNORECASE,
)

_TRIM_FILLER_REPLACEMENTS: list[tuple[str, str]] = [
    (r"\bin order to\b", "to"),
    (r"\bwith the goal of\b", "to"),
    (r"\bthat was responsible for\b", "for"),
    (r"\bwas responsible for\b", "owned"),
    (r"\bresponsible for\b", "owned"),
    (r"\bworked closely with\b", "partnered with"),
    (r"\bcollaborated closely with\b", "partnered with"),
    (r"\bmultiple different\b", "multiple"),
    (r"\bvarious different\b", "various"),
    (r"\ba wide variety of\b", "diverse"),
    (r"\ba variety of\b", "various"),
    (r"\beffectively\s+", ""),
    (r"\bsuccessfully\s+", ""),
    (r"\bsignificantly\s+", ""),
    (r"\bcontinuously\s+", ""),
    (r"\bseamlessly\s+", ""),
    (r"\bcomprehensively\s+", ""),
    (r"\bproactively\s+", ""),
    (r"\bextensively\s+", ""),
    (r"\bleveraged\b", "used"),
    (r"\butilizing\b", "using"),
    (r"\butilized\b", "used"),
    (r"\bimplemented and deployed\b", "shipped"),
    (r"\bdesigned and implemented\b", "built"),
    (r"\bdeveloped and maintained\b", "built"),
    (r"\bend-to-end\s+", ""),
    (r"\bacross the entire\b", "across"),
    (r"\bthroughout the\b", "across"),
    (r"\bresulting in\b", "driving"),
    (r"\bleading to\b", "driving"),
]


def _deterministic_condense_bullet(text: str) -> tuple[str, list[str]]:
    """Trim filler wording from a long bullet while guaranteeing every numeric metric stays intact."""
    metrics = [
        m.group(0).strip()
        for m in _TRIM_METRIC_RE.finditer(text)
        if not re.fullmatch(r"(19|20)\d{2}", m.group(0).strip())
    ]
    dedup_metrics = list(dict.fromkeys(metrics))

    condensed = _strengthen_verb(text)
    for pattern, repl in _TRIM_FILLER_REPLACEMENTS:
        condensed = re.sub(pattern, repl, condensed, flags=re.IGNORECASE)

    condensed = re.sub(r"\s{2,}", " ", condensed).strip()
    condensed = re.sub(r"\s+([,.;:])", r"\1", condensed)

    # If still very long (> 165 chars), drop trailing non-metric parenthetical or secondary clause
    if len(condensed) > 165:
        # Try stripping parentheticals that do not contain any metric
        def _strip_non_metric_parens(match: re.Match[str]) -> str:
            inner = match.group(0)
            if any(m.lower() in inner.lower() for m in dedup_metrics):
                return inner
            return ""

        condensed = re.sub(r"\s*\([^)]{6,80}\)", _strip_non_metric_parens, condensed)
        condensed = re.sub(r"\s{2,}", " ", condensed).strip()

    if len(condensed) > 175:
        # Split on comma/semicolon clauses and keep all clauses containing metrics plus the opening clause
        clauses = [c.strip() for c in re.split(r"(?<=[,;])\s+", condensed) if c.strip()]
        if len(clauses) > 2:
            kept = [clauses[0]]
            for clause in clauses[1:]:
                if any(m.lower() in clause.lower() for m in dedup_metrics):
                    kept.append(clause)
            candidate = " ".join(kept).strip().rstrip(",;:")
            if len(candidate) >= 60 and len(candidate) < len(condensed):
                condensed = candidate

    if len(condensed) > 185:
        # Preserve every metric token while trimming trailing filler words from the end
        words = condensed.split()
        while len(" ".join(words)) > 175 and len(words) > 14:
            candidate_str = " ".join(words[:-1]).rstrip(",;:-")
            if all(m.lower() in candidate_str.lower() for m in dedup_metrics):
                words.pop()
            else:
                break
        condensed = " ".join(words).rstrip(",;:-")

    if condensed and not condensed.endswith((".", "!", "?")):
        condensed += "."

    return condensed, dedup_metrics


def trim_long_bullets_mock(*, bullets: list[dict], vault_text: str = "") -> dict:
    proposals = []
    for item in bullets:
        bullet_id = str(item.get("bullet_id") or "")
        original = str(item.get("original") or "").strip()
        if not bullet_id or not original:
            continue
        trimmed, preserved_metrics = _deterministic_condense_bullet(original)
        if len(trimmed) < len(original) - 8:
            proposals.append({
                "bullet_id": bullet_id,
                "trimmed": trimmed,
                "preserved_metrics": preserved_metrics,
                "reason": (
                    "Removed filler phrasing to recover a line while keeping every verified metric."
                    if preserved_metrics
                    else "Condensed wordy phrasing to fit cleanly on 1 to 2 lines."
                ),
            })
    return {"proposals": proposals}


_SKILL_CATEGORY_MAP: dict[str, str] = {
    "Python": "Languages",
    "C#": "Languages",
    "Java": "Languages",
    "JavaScript": "Languages",
    "TypeScript": "Languages",
    "Go": "Languages",
    "C++": "Languages",
    "Rust": "Languages",
    "React": "Frameworks & Web",
    "Angular": "Frameworks & Web",
    "Vue": "Frameworks & Web",
    "REST APIs": "Frameworks & Web",
    "GraphQL": "Frameworks & Web",
    "gRPC": "Frameworks & Web",
    "Azure": "Cloud & DevOps",
    "AWS": "Cloud & DevOps",
    "GCP": "Cloud & DevOps",
    "Docker": "Cloud & DevOps",
    "Kubernetes": "Cloud & DevOps",
    "CI/CD": "Cloud & DevOps",
    "Terraform": "Cloud & DevOps",
    "Bicep": "Cloud & DevOps",
    "Linux": "Cloud & DevOps",
    "Git": "Cloud & DevOps",
    "Observability": "Cloud & DevOps",
    "SQL": "Databases & Data",
    "NoSQL": "Databases & Data",
    "Redis": "Databases & Data",
    "Kafka": "Databases & Data",
    "RabbitMQ": "Databases & Data",
    "Azure Service Bus": "Databases & Data",
    "Event Hubs": "Databases & Data",
    "Distributed Systems": "Systems & AI",
    "System Design": "Systems & AI",
    "Microservices": "Systems & AI",
    "Scalability": "Systems & AI",
    "Machine Learning": "Systems & AI",
    "LLM/GenAI": "Systems & AI",
    "Testing": "Systems & AI",
    "Algorithms": "Systems & AI",
}


def _classify_skill(skill: str, fallback_category: str = "Technologies") -> str:
    if skill in _SKILL_CATEGORY_MAP:
        return _SKILL_CATEGORY_MAP[skill]
    low = skill.lower().strip()
    for canonical, cat in _SKILL_CATEGORY_MAP.items():
        if canonical.lower() == low:
            return cat
    if any(tok in low for tok in ("postgres", "mysql", "mongo", "dynamo", "redis", "kafka", "spark", "kusto", "sql", "snowflake", "elastic")):
        return "Databases & Data"
    if any(tok in low for tok in ("react", "next", "node", "django", "fastapi", "flask", "spring", "tailwind", "express", "vue", "angular", ".net")):
        return "Frameworks & Web"
    if any(tok in low for tok in ("aws", "azure", "gcp", "docker", "kube", "terraform", "github", "jenkins", "ci/cd", "linux", "helm", "prometheus", "grafana")):
        return "Cloud & DevOps"
    if any(tok in low for tok in ("python", "java", "c++", "c#", "typescript", "javascript", "golang", "rust", "ruby", "kotlin", "swift", "scala", "bash")):
        return "Languages"
    return fallback_category or "Technologies"


def _excerpt_for_skill(text: str, skill: str) -> str:
    if not text:
        return ""
    aliases = knowledge.SKILL_VOCAB.get(skill, [skill.lower()])
    for line in text.splitlines():
        clean = line.strip().lstrip("-•*▪‣◦ ").strip()
        if not clean:
            continue
        low = clean.lower()
        if any(re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", low) for alias in aliases):
            return clean[:140]
    return ""


def suggest_skills_inline_mock(
    *,
    resume_data: dict,
    vault_text: str = "",
    target_role: str | None = None,
    jd_text: str | None = None,
) -> dict:
    existing_groups = resume_data.get("skills") or []
    existing_skills: list[tuple[str, str]] = []
    existing_lower: set[str] = set()
    for group in existing_groups:
        if not isinstance(group, dict):
            continue
        grp_label = str(group.get("label") or "").strip()
        for raw_skill in group.get("skills") or []:
            cleaned = str(raw_skill or "").strip()
            if cleaned and cleaned.lower() not in existing_lower:
                existing_lower.add(cleaned.lower())
                existing_skills.append((cleaned, grp_label))

    # Collect text from experience, projects, summary, and custom sections
    resume_corpus_parts: list[str] = []
    if resume_data.get("summary"):
        resume_corpus_parts.append(str(resume_data["summary"]))
    for exp in resume_data.get("experience") or []:
        if isinstance(exp, dict):
            resume_corpus_parts.append(str(exp.get("title") or ""))
            for b in exp.get("bullets") or []:
                resume_corpus_parts.append(str(b.get("text") if isinstance(b, dict) else b))
    for proj in resume_data.get("projects") or []:
        if isinstance(proj, dict):
            resume_corpus_parts.append(str(proj.get("name") or ""))
            resume_corpus_parts.append(str(proj.get("summary") or ""))
            for tech in proj.get("technologies") or []:
                resume_corpus_parts.append(str(tech))
            for b in proj.get("bullets") or []:
                resume_corpus_parts.append(str(b.get("text") if isinstance(b, dict) else b))
    resume_corpus = "\n".join(p for p in resume_corpus_parts if p)

    vault_clean = (vault_text or "").strip()
    jd_skills = knowledge.extract_skills(f"{target_role or ''} {jd_text or ''}")
    resume_bullet_skills = knowledge.extract_skills(resume_corpus)
    vault_extracted_skills = knowledge.extract_skills(vault_clean) if vault_clean else set()

    # Build organized groups from existing skills (or resume skills if Skills tab is currently empty)
    categorized: dict[str, list[str]] = {}
    category_order = ["Languages", "Frameworks & Web", "Cloud & DevOps", "Databases & Data", "Systems & AI", "Technologies"]
    source_for_groups = existing_skills if existing_skills else [(s, "") for s in sorted(resume_bullet_skills)]
    for skill_name, orig_label in source_for_groups:
        category = _classify_skill(skill_name, orig_label or "Technologies")
        bucket = categorized.setdefault(category, [])
        if skill_name.lower() not in {x.lower() for x in bucket}:
            bucket.append(skill_name)

    suggested_groups = [
        {"label": cat, "skills": categorized[cat]}
        for cat in category_order
        if cat in categorized and categorized[cat]
    ]
    for cat, skills in categorized.items():
        if cat not in category_order and skills:
            suggested_groups.append({"label": cat, "skills": skills})

    # Surface verified skills missing from existing Skills list
    existing_canonical = knowledge.extract_skills(" ".join(s for s, _ in existing_skills))
    missing_candidates: list[dict] = []
    seen_suggested: set[str] = set()

    for skill in sorted(vault_extracted_skills | resume_bullet_skills):
        if skill.lower() in existing_lower or skill in existing_canonical:
            continue
        if skill.lower() in seen_suggested:
            continue
        seen_suggested.add(skill.lower())
        from_vault = skill in vault_extracted_skills
        source = "vault" if from_vault else "resume"
        evidence = _excerpt_for_skill(vault_clean if from_vault else resume_corpus, skill)
        missing_candidates.append({
            "skill": skill,
            "category": _classify_skill(skill),
            "source": source,
            "jd_match": skill in jd_skills,
            "evidence": evidence or (
                f"Found in your Career Vault notes." if from_vault else "Mentioned in your resume bullets."
            ),
        })

    # Prioritize JD matches first, then Career Vault skills
    missing_candidates.sort(key=lambda item: (not item["jd_match"], item["source"] != "vault", item["skill"]))
    vault_skills = missing_candidates[:10]
    used_vault = bool(vault_clean and any(item["source"] == "vault" for item in vault_skills))

    summary_parts: list[str] = []
    if suggested_groups:
        summary_parts.append(f"Organized skills into {len(suggested_groups)} clean categories.")
    if vault_skills:
        vault_count = sum(1 for item in vault_skills if item["source"] == "vault")
        if vault_count:
            summary_parts.append(f"Found {vault_count} verified skill{'s' if vault_count != 1 else ''} in your Career Vault not yet listed.")
        else:
            summary_parts.append(f"Found {len(vault_skills)} skill{'s' if len(vault_skills) != 1 else ''} mentioned in your bullets not yet listed.")
    if not summary_parts:
        summary_parts.append("Your skills are already cleanly organized and match your resume and Career Vault.")

    return {
        "suggested_groups": suggested_groups,
        "vault_skills": vault_skills,
        "used_vault": used_vault,
        "summary": " ".join(summary_parts),
    }


_WEAK_START_UPGRADES: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"^worked on\s+", re.IGNORECASE), "Engineered "),
    (re.compile(r"^helped\s+(?:with\s+|to\s+)?", re.IGNORECASE), "Delivered "),
    (re.compile(r"^assisted\s+(?:with\s+|in\s+)?", re.IGNORECASE), "Implemented "),
    (re.compile(r"^responsible for\s+", re.IGNORECASE), "Owned "),
    (re.compile(r"^tasked with\s+", re.IGNORECASE), "Led "),
    (re.compile(r"^improved\s+", re.IGNORECASE), "Accelerated "),
    (re.compile(r"^refactored\s+", re.IGNORECASE), "Re-architected "),
)


def enrich_vault_metric_bullet_mock(
    *,
    original_bullet: str,
    answers: list[dict[str, str]],
    section_title: str | None = None,
) -> dict:
    base = re.sub(r"^[\s\-•*▪‣◦]+", "", (original_bullet or "").strip()).rstrip(".")
    for pattern, replacement in _WEAK_START_UPGRADES:
        if pattern.match(base):
            base = pattern.sub(replacement, base, count=1)
            break
    if base:
        base = base[0].upper() + base[1:]

    cleaned_answers = [
        str(item.get("answer") or "").strip().rstrip(".")
        for item in answers
        if str(item.get("answer") or "").strip()
    ]
    if not cleaned_answers:
        return {
            "enriched": f"{base}.",
            "metrics_incorporated": [],
            "xyz_breakdown": "No metric answers provided.",
            "reason": "Kept original accomplishment unchanged.",
        }

    metric_clause = ", ".join(cleaned_answers)
    enriched = f"{base}, achieving {metric_clause}."

    metric_tokens = re.findall(
        r"(?:\$\d[\d,.]*(?:[kKmMbB])?|\d+(?:\.\d+)?\s*(?:%|ms|s\b|x\b|[kKmMbB]\+?\b|\+)|\b\d[\d,]+\+?)",
        metric_clause,
    )
    metrics_incorporated = list(dict.fromkeys(m.strip() for m in metric_tokens if m.strip()))[:6] or cleaned_answers[:3]

    return {
        "enriched": enriched,
        "metrics_incorporated": metrics_incorporated,
        "xyz_breakdown": f"X/Z: {base} | Y (Measured impact): {metric_clause}",
        "reason": "Upgraded into Google XYZ format using only your verified metrics.",
    }






