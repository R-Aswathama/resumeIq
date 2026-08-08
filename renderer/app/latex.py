"""Render validated resume data into the fixed application-owned LaTeX template."""
from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import quote, urlsplit

from app.schemas import ResumeSection, StructuredResume, TemplateVersion


TEMPLATE_DIR = Path(__file__).resolve().parents[1] / "templates"
TEMPLATE_PATHS: dict[TemplateVersion, Path] = {
    "standard-v1": TEMPLATE_DIR / "standard-v1.tex",
    "standard-v2": TEMPLATE_DIR / "standard-v2.tex",
}

_LATEX_ESCAPES = {
    "\\": r"\textbackslash{}",
    "{": r"\{",
    "}": r"\}",
    "$": r"\$",
    "&": r"\&",
    "#": r"\#",
    "%": r"\%",
    "_": r"\_",
    "^": r"\textasciicircum{}",
    "~": r"\textasciitilde{}",
}
_URL_ESCAPES = {
    "\\": "%5C",
    "{": "%7B",
    "}": "%7D",
    "%": r"\%",
    "#": r"\#",
    "&": r"\&",
    "_": r"\_",
}


def escape_latex(value: str) -> str:
    normalized = " ".join(value.replace("\x00", "").split())
    return "".join(_LATEX_ESCAPES.get(character, character) for character in normalized)


def escape_latex_url(value: str) -> str:
    encoded = quote(value, safe=":/?=&%#@+.,;~-[]!")
    return "".join(_URL_ESCAPES.get(character, character) for character in encoded)


def build_latex(
    document: StructuredResume,
    template_version: TemplateVersion = "standard-v1",
) -> str:
    template = TEMPLATE_PATHS[template_version].read_text(encoding="utf-8")
    sections = {
        ResumeSection.SUMMARY: _summary_section(document),
        ResumeSection.EDUCATION: _education_section(document),
        ResumeSection.EXPERIENCE: _experience_section(document),
        ResumeSection.PROJECTS: _projects_section(document),
        ResumeSection.ACHIEVEMENTS: _achievements_section(document),
        ResumeSection.SKILLS: _skills_section(document),
    }
    body = "\n\n".join(sections[section] for section in document.section_order if sections[section])
    return template.replace("%%RESUME_HEADER%%", _header(document)).replace("%%RESUME_SECTIONS%%", body)


def _header(document: StructuredResume) -> str:
    contact = document.contact
    details: list[str] = []
    if contact.email:
        email_href = escape_latex_url(f"mailto:{contact.email}")
        email = escape_latex(contact.email)
        details.append(rf"\faIcon{{envelope}} \href{{{email_href}}}{{\underline{{{email}}}}}")
    if contact.phone:
        details.append(rf"\faIcon{{phone-square-alt}} {escape_latex(contact.phone)}")
    if contact.location:
        details.append(rf"\faIcon{{map-marker-alt}} {escape_latex(contact.location)}")
    for link in contact.links:
        details.append(_link(link.label, str(link.url)))

    detail_line = " ~\n    ".join(details)
    if detail_line:
        detail_line = rf"\small {detail_line}"
    return (
        "\\begin{center}\n"
        rf"    {{\Huge \scshape {escape_latex(contact.full_name)}}} \\ \vspace{{4pt}}"
        "\n"
        rf"    {detail_line}"
        "\n\\end{center}\\resumeHeaderEndSpacing"
    )


def _link(label: str, url: str) -> str:
    host = (urlsplit(url).hostname or "").lower()
    icon = "linkedin" if "linkedin" in host else "github" if "github" in host else "link"
    return rf"\faIcon{{{icon}}} \href{{{escape_latex_url(url)}}}{{\underline{{{escape_latex(label)}}}}}"


def _date_range(start_date: str | None, end_date: str | None) -> str:
    if start_date and end_date:
        return f"{escape_latex(start_date)} -- {escape_latex(end_date)}"
    return escape_latex(start_date or end_date or "")


def _summary_section(document: StructuredResume) -> str:
    if not document.summary:
        return ""
    return "\\section{Summary}\n" + rf"\small{{{escape_latex(document.summary)}}}"


def _education_section(document: StructuredResume) -> str:
    if not document.education:
        return ""
    entries = []
    for entry in document.education:
        lines = [
            "\\resumeSubheading",
            rf"    {{{escape_latex(entry.institution)}}}{{{escape_latex(entry.location or '')}}}",
            rf"    {{{escape_latex(entry.credential)}}}{{{_date_range(entry.start_date, entry.end_date)}}}",
        ]
        if entry.details:
            lines.append(_bullet_list([detail.text for detail in entry.details]))
        entries.append("\n".join(lines))
    return "\\section{Education}\n\\resumeSubHeadingListStart\n" + "\n".join(entries) + "\n\\resumeSubHeadingListEnd"


def _experience_section(document: StructuredResume) -> str:
    if not document.experience:
        return ""
    entries = []
    for entry in document.experience:
        title = escape_latex(entry.title)
        if entry.organization:
            if entry.title_bold:
                title = rf"\textup{{\textbf{{{title}}}}}"
            lines = [
                "\\resumeSubheading",
                rf"    {{{escape_latex(entry.organization)}}}{{{escape_latex(entry.location or '')}}}",
                rf"    {{{title}}}{{{_date_range(entry.start_date, entry.end_date)}}}",
            ]
        else:
            if entry.title_bold:
                title = rf"\textup{{\small {title}}}"
            else:
                title = rf"\textit{{\small {title}}}"
                title = rf"\textnormal{{{title}}}"
            lines = [
                "\\resumeSubheading" if entry.location else "\\resumeSingleSubheading",
                rf"    {{{title}}}{{{_date_range(entry.start_date, entry.end_date)}}}",
            ]
            if entry.location:
                lines.append(rf"    {{{escape_latex(entry.location)}}}{{}}")
        if entry.bullets:
            lines.append(_bullet_list([bullet.text for bullet in entry.bullets]))
        entries.append("\n".join(lines))
    return "\\section{Experience}\n\\resumeSubHeadingListStart\n" + "\n".join(entries) + "\n\\resumeSubHeadingListEnd"


def _projects_section(document: StructuredResume) -> str:
    if not document.projects:
        return ""
    entries = []
    for project in document.projects:
        heading = escape_latex(project.name)
        if project.links:
            heading += " " + " ".join(_link(link.label, str(link.url)) for link in project.links)
        lines = [rf"\resumeProjectHeading{{{heading}}}"]
        bullets = []
        if project.summary:
            bullets.append(project.summary)
        bullets.extend(bullet.text for bullet in project.bullets)
        if project.technologies:
            technologies = ", ".join(project.technologies)
            bullets.append(f"Tech Stack: {technologies}")
        if bullets:
            lines.append(_bullet_list(bullets))
        entries.append("\n".join(lines))
    return "\\section{Projects}\n\\resumeSubHeadingListStart\n" + "\n".join(entries) + "\n\\resumeSubHeadingListEnd"


def _achievements_section(document: StructuredResume) -> str:
    if not document.achievements:
        return ""
    items = []
    for achievement in document.achievements:
        content = escape_latex(achievement.text)
        if achievement.url:
            content += rf" \href{{{escape_latex_url(str(achievement.url))}}}{{\faIcon{{link}}}}"
        items.append(rf"    \item \small{{{content}}}")
    return (
        "\\section{Achievements}\n"
        "\\resumeAchievementListStart\n"
        + "\n".join(items)
        + "\n\\resumeAchievementListEnd"
    )


def _skills_section(document: StructuredResume) -> str:
    if not document.skills:
        return ""
    items = [
        rf"    \item \small{{\textbf{{{escape_latex(group.label)}:}} {escape_latex(', '.join(group.skills))}.}}"
        for group in document.skills
        if group.skills
    ]
    if not items:
        return ""
    return (
        "\\section{Skills}\n"
        "\\resumeSkillsListStart\n"
        + "\n".join(items)
        + "\n\\resumeSkillsListEnd"
    )


def _bullet_list(items: list[str]) -> str:
    rendered = "\n".join(rf"    \resumePlainItem{{{escape_latex(item)}}}" for item in items)
    return "\\resumeItemListStart\n" + rendered + "\n\\resumeItemListEnd"


def contains_unescaped_control_sequence(latex: str, command: str) -> bool:
    """Test helper for detecting a user-supplied command in rendered output."""
    return re.search(rf"(?<!textbackslash\{{\}})\\{re.escape(command)}\b", latex) is not None
