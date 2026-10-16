"""Request-local lexical evidence mapping; relevance is never proof of experience."""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
import json
import re
from typing import Literal

from app.schemas.evidence import DocumentSource, RequirementEvidence, RequirementEvidenceReport, SourcePassage
from app.services import knowledge
from app.services.sanitize import MAX_PROMPT_CHARS, sanitize_for_prompt


MAX_PASSAGES = 80
MAX_REQUIREMENTS = 24
_WORDS = re.compile(r"[^\W_]+(?:[+#]+|[./-][^\W_]+)*", re.UNICODE)
_STOP = set("a an the and or for of in to with by on at is as be are this that your you our we "
            "resume candidate job role requirement requirements required preferred experience skill skills "
            "add use using have has had if only should could will would from it its before after "
            "demonstrate describe include mention related relevant recommendation improve section".split())
_HEADINGS = {
    "summary": "Summary", "profile": "Summary", "professional summary": "Summary",
    "experience": "Experience", "work experience": "Experience", "employment": "Experience",
    "professional experience": "Experience", "projects": "Projects", "selected work": "Projects",
    "education": "Education", "skills": "Skills", "technical skills": "Skills",
    "certifications": "Certifications", "achievements": "Achievements",
    "requirements": "Requirements", "qualifications": "Requirements",
    "minimum qualifications": "Required qualifications", "required qualifications": "Required qualifications",
    "basic qualifications": "Required qualifications", "key qualifications": "Required qualifications",
    "minimum requirements": "Required qualifications", "job requirements": "Required qualifications",
    "required skills": "Required skills", "preferred qualifications": "Preferred qualifications",
    "preferred skills": "Preferred skills", "preferred": "Preferred qualifications",
    "desired qualifications": "Preferred qualifications", "desired skills": "Preferred qualifications",
    "required": "Required qualifications", "nice to have": "Preferred qualifications",
    "nice to haves": "Preferred qualifications", "nice-to-have": "Preferred qualifications",
    "nice-to-haves": "Preferred qualifications", "bonus": "Preferred qualifications",
    "bonus points": "Preferred qualifications", "must have": "Required qualifications",
    "must haves": "Required qualifications", "must-have": "Required qualifications",
    "must-haves": "Required qualifications",
    "what you bring": "Required qualifications", "what you'll bring": "Required qualifications",
    "what you will bring": "Required qualifications",
    "what we are looking for": "Required qualifications", "what we're looking for": "Required qualifications",
    "who you are": "Required qualifications",
    "responsibilities": "Responsibilities", "what you will do": "Responsibilities",
    "what you'll do": "Responsibilities", "what you will be doing": "Responsibilities",
    "what you'll be doing": "Responsibilities", "key responsibilities": "Responsibilities",
    "core responsibilities": "Responsibilities", "role responsibilities": "Responsibilities",
    "job responsibilities": "Responsibilities", "duties": "Responsibilities",
    "job duties": "Responsibilities", "duties and responsibilities": "Responsibilities",
    "role description": "Responsibilities", "about the role": "Responsibilities",
    "the role": "Responsibilities", "position overview": "Responsibilities",
    "technical requirements": "Requirements", "technologies": "Skills",
    "about us": "Company information", "about the company": "Company information",
    "benefits": "Benefits", "what we offer": "Benefits", "compensation": "Benefits",
    "how to apply": "Application information", "equal opportunity": "Application information",
}
_BULLET = re.compile(r"^\s*(?:[-*•]|\d+[.)])\s+")
_REQUIREMENT = re.compile(
    r"\b(?:must|required|preferred|proficiency|knowledge|ability|experience|qualifications|"
    r"design|build|develop|maintain|operate|manage|deliver|support|lead)\b", re.I,
)
_NOT_REQUIRED = re.compile(r"\b(?:not (?:required|necessary)|no .{0,50} required|not a requirement)\b", re.I)
_UNCERTAIN = re.compile(
    r"\b(?:no (?:[\w-]+ ){0,3}experience|never (?:used|worked)|not (?:used|worked)|"
    r"learning|coursework|course|tutorial|studying|plan to|planning|familiarity|beginner)\b", re.I,
)
_IMPORTANCE = {"required": 0, "unspecified": 1, "preferred": 2}
_REQUIREMENT_SECTIONS = {
    "Requirements", "Required qualifications", "Required skills", "Preferred qualifications",
    "Preferred skills", "Responsibilities", "Skills",
}
_NON_REQUIREMENT_SECTIONS = {"Company information", "Benefits", "Application information"}


def tokens(text: str) -> set[str]:
    return {word.lower() for word in _WORDS.findall(text) if word.lower() not in _STOP and len(word) > 1}


def relevance(query: str, passage: SourcePassage) -> float:
    query_tokens = tokens(query)
    if not query_tokens:
        return 0
    passage_tokens = tokens(passage.text)
    query_skills = knowledge.extract_skills(query)
    common_skills = query_skills & knowledge.extract_skills(passage.text)
    overlap = query_tokens & passage_tokens
    phrase = re.search(r"(?<!\w)" + re.escape(" ".join(query.split())) + r"(?!\w)", " ".join(passage.text.split()), re.I)
    # A single technical requirement must not match merely related technology.
    if query_skills and len(query_tokens) <= 2 and not common_skills:
        return 0
    coverage = len(overlap) / len(query_tokens)
    if not phrase and not common_skills and (coverage < 0.4 or not overlap):
        return 0
    return (8 if phrase else 0) + 4 * len(common_skills) + 3 * coverage + min(len(overlap), 8)


def _span(text: str, start: int, end: int, source: DocumentSource, version: str, locator: str) -> SourcePassage:
    return SourcePassage(
        passage_id=f"{source}-{version[:16]}-{start}-{end}",
        document_version=version,
        source=source,
        start=start, end=end,
        line_start=len(re.findall(r"\r\n|\r|\n", text[:start])) + 1,
        line_end=len(re.findall(r"\r\n|\r|\n", text[:end - 1])) + 1,
        locator=locator[:160],
        text=text[start:end],
    )


def index_passages(text: str, source: DocumentSource) -> tuple[tuple[SourcePassage, ...], bool]:
    version = sha256(text.encode()).hexdigest()
    window = text[:MAX_PROMPT_CHARS]
    passages: list[SourcePassage] = []
    line_pattern = r"[^\r\n;]+?(?:(?<=[.!?])(?=[ \t]+[A-Z])|(?=[;\r\n])|$)" if source == "job_description" else r"[^\r\n]+"
    lines = list(re.finditer(line_pattern, window))
    section = "Resume" if source == "resume" else "Job description"
    context = ""
    index = 0
    while index < len(lines):
        match = lines[index]
        raw = match.group()
        content = raw.strip()
        heading = content.rstrip(":").lower()
        if not content:
            index += 1
            continue
        if heading in _HEADINGS:
            section, context = _HEADINGS[heading], ""
            index += 1
            continue
        prefix, separator, _ = content.partition(":")
        if separator and prefix.lower() in _HEADINGS:
            section, context = _HEADINGS[prefix.lower()], ""
        start = match.start() + len(raw) - len(raw.lstrip())
        end = match.start() + len(raw.rstrip())
        bullet = _BULLET.match(window[start:end])
        is_bullet = bullet is not None
        if bullet is not None:
            start += bullet.end()
            # Preserve wrapped bullets as contiguous source spans, not reconstructed quotes.
            while index + 1 < len(lines):
                following = lines[index + 1]
                if not following.group().startswith(("  ", "\t")) or _BULLET.match(following.group()):
                    break
                if window[end:following.start()].count("\n") > 1:
                    break
                index += 1
                end = following.start() + len(following.group().rstrip())
        locator = section + (f" / {context}" if context else "")
        while start < end:
            stop = min(start + 500, end)
            if stop < end:
                boundary = window.rfind(" ", start + 250, stop)
                if boundary > start:
                    stop = boundary
            piece_end = stop
            while piece_end > start and window[piece_end - 1].isspace():
                piece_end -= 1
            if piece_end > start:
                passages.append(_span(text, start, piece_end, source, version, locator))
            start = stop
            while start < end and window[start].isspace():
                start += 1
            if len(passages) >= MAX_PASSAGES:
                return tuple(passages), start < end or index + 1 < len(lines) or len(text) > len(window)
        if source == "resume" and not is_bullet and section in {"Experience", "Projects", "Education"}:
            if len(content) <= 100 and not content.endswith((".", ";")):
                context = content
        index += 1
    return tuple(passages), len(text) > len(window)


def _importance(passage: SourcePassage) -> Literal["required", "preferred", "unspecified"]:
    for text in (passage.text.lower(), passage.locator.lower()):
        preferred = re.search(r"\b(?:preferred|nice.to.have|bonus|desirable)\b", text)
        required = re.search(r"\b(?:must|required|requirements|minimum|essential)\b", text)
        if preferred and required:
            return "unspecified"
        if preferred:
            return "preferred"
        if required:
            return "required"
    return "unspecified"


def uncertain(passage: SourcePassage) -> bool:
    return passage.locator.startswith(("Skills", "Education")) or bool(_UNCERTAIN.search(passage.text))


@dataclass(frozen=True)
class EvidenceContext:
    resume_text: str
    job_description_text: str
    passages: tuple[SourcePassage, ...]
    report: RequirementEvidenceReport

    def rank(self, query: str, source: DocumentSource, limit: int = 2) -> list[SourcePassage]:
        scored = [(relevance(query, passage), passage) for passage in self.passages if passage.source == source]
        scored.sort(key=lambda item: (-item[0], uncertain(item[1]), item[1].start))
        return [passage for score, passage in scored if score > 0][:limit]

    def resolve(self, passage_id: str) -> SourcePassage | None:
        return next((passage for passage in self.passages if passage.passage_id == passage_id), None)

    def original_bullet(self, original: str) -> SourcePassage | None:
        words = original.split()
        if not words:
            return None
        match = re.search(r"(?<!\w)" + r"\s+".join(map(re.escape, words)) + r"(?!\w)", self.resume_text, re.I)
        if match is None or match.start() >= MAX_PROMPT_CHARS:
            return None
        parent = next((passage for passage in self.passages if passage.source == "resume" and passage.start <= match.start() < passage.end), None)
        if parent is None:
            return None
        return _span(self.resume_text, match.start(), min(match.end(), match.start() + 500, MAX_PROMPT_CHARS),
                     "resume", self.report.resume_version, parent.locator)

    def matching_requirements(self, query: str) -> list[RequirementEvidence]:
        skills = knowledge.extract_skills(query)
        ranked = sorted(self.report.requirements, key=lambda item: (
            -relevance(query, item.requirement), _IMPORTANCE[item.importance], item.requirement.start,
        ))
        return [item for item in ranked if relevance(query, item.requirement) > 0
                and (item.topic not in knowledge.SKILL_VOCAB or item.topic in skills)][:3]

    def prompt_data(self) -> str:
        data = {
            "method": self.report.method,
            "coverage": {
                "resume_truncated": self.report.resume_truncated,
                "job_description_truncated": self.report.job_description_truncated,
                "requirements_truncated": self.report.requirements_truncated,
            },
            "sources": [
                {"id": passage.passage_id, "source": passage.source,
                 "locator": sanitize_for_prompt(passage.locator, 160),
                 "text": sanitize_for_prompt(passage.text, 500)}
                for passage in self.passages
            ],
            "requirements": [
                {"id": item.id, "topic": sanitize_for_prompt(item.topic, 500), "importance": item.importance,
                 "source_id": item.requirement.passage_id,
                 "candidate_source_ids": [passage.passage_id for passage in item.resume_evidence],
                 "match_status": item.match_status}
                for item in self.report.requirements
            ],
        }
        return json.dumps(data, ensure_ascii=False)


def build_evidence_context(resume_text: str, jd_text: str) -> EvidenceContext:
    resume, resume_truncated = index_passages(resume_text, "resume")
    job, job_truncated = index_passages(jd_text, "job_description")
    report = RequirementEvidenceReport(
        resume_version=sha256(resume_text.encode()).hexdigest(),
        job_description_version=sha256(jd_text.encode()).hexdigest(),
        resume_truncated=resume_truncated, job_description_truncated=job_truncated,
    )
    context = EvidenceContext(resume_text, jd_text, resume + job, report)
    for passage in job:
        if passage.locator in _NON_REQUIREMENT_SECTIONS or _NOT_REQUIRED.search(passage.text):
            continue
        skills = sorted(knowledge.extract_skills(passage.text))
        if passage.locator not in _REQUIREMENT_SECTIONS and not _REQUIREMENT.search(passage.text):
            continue
        if not tokens(passage.text):
            continue
        topics = [passage.text] if len(skills) > 1 and re.search(r"\bor\b", passage.text, re.I) else skills or [passage.text]
        for topic in topics:
            if len(report.requirements) >= MAX_REQUIREMENTS:
                report.requirements_truncated = True
                return context
            matches = context.rank(topic, "resume")
            report.requirements.append(RequirementEvidence(
                id=f"requirement-{passage.document_version[:16]}-{passage.start}-{sha256(topic.encode()).hexdigest()[:8]}",
                topic=topic, importance=_importance(passage), requirement=passage,
                resume_evidence=matches,
                match_status=("needs_clarification" if all(uncertain(item) for item in matches) else "potential_support")
                if matches else "not_found",
            ))
    return context
