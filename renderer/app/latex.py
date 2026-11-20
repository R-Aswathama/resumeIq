"""Render validated resume data into the fixed application-owned LaTeX template."""
from __future__ import annotations

import re
from pathlib import Path
from urllib.parse import quote, urlsplit

from app.schemas import (
    ResumePresentation,
    ResumeSection,
    ResumeSectionType,
    ResumeStyleOptions,
    ResumeStyleOverrides,
    StructuredResume,
    TemplateVersion,
)


TEMPLATE_DIR = Path(__file__).resolve().parents[1] / "templates"
TEMPLATE_PATHS: dict[TemplateVersion, Path] = {
    "standard-v1": TEMPLATE_DIR / "standard-v1.tex",
    "standard-v2": TEMPLATE_DIR / "standard-v2.tex",
    "compact-v1": TEMPLATE_DIR / "compact-v1.tex",
    "student-v1": TEMPLATE_DIR / "student-v1.tex",
}
PRESENTATION_TEMPLATE_PATHS: dict[tuple[TemplateVersion, str], Path] = {
    ("standard-v2", "professional"): TEMPLATE_DIR / "standard-v2.tex",
    ("compact-v1", "compact"): TEMPLATE_DIR / "compact-v1.tex",
    ("student-v1", "student"): TEMPLATE_DIR / "student-v1.tex",
    ("professional-style-v1", "professional"): TEMPLATE_DIR / "standard-v2.tex",
    ("compact-style-v1", "compact"): TEMPLATE_DIR / "compact-v1.tex",
    ("student-style-v1", "student"): TEMPLATE_DIR / "student-v1.tex",
    ("professional-style-v2", "professional"): TEMPLATE_DIR / "standard-v2.tex",
    ("compact-style-v2", "compact"): TEMPLATE_DIR / "compact-v1.tex",
    ("student-style-v2", "student"): TEMPLATE_DIR / "student-v1.tex",
}

_FONT_PREAMBLES = {
    "lato": r"\usepackage[default]{lato}",
    "source-sans": "\n".join(
        (
            # `sourcesanspro` is the TeX package for the Source Sans Pro family.
            r"\usepackage[default]{sourcesanspro}",
            r"\renewcommand{\familydefault}{\sfdefault}",
        )
    ),
    "libertinus": r"\usepackage{libertinus}",
}
_MARGIN_PREAMBLES = {
    "narrow": r"\usepackage[letterpaper,margin=0.48in]{geometry}",
    "standard": r"\usepackage[letterpaper,margin=0.65in]{geometry}",
}
_ACCENT_COLORS = {
    "black": "0,0,0",
    "navy": "0.122,0.227,0.373",
    "teal": "0.059,0.384,0.400",
    "slate": "0.278,0.333,0.412",
    "forest": "0.106,0.349,0.227",
}
_FONT_SIZE_PT = {
    "small": "10pt",
    "medium": "11pt",
    "large": "12pt",
}
_DOCUMENTCLASS_SIZE_RE = re.compile(r"\\documentclass\[letterpaper,(?:10|11|12)pt\]\{article\}")
_DENSITY_PREAMBLES = {
    "compact": "\n".join(
        (
            r"\renewcommand{\resumeHeaderEndSpacing}{\vspace{-4pt}}",
            r"\titlespacing*{\section}{0pt}{5pt}{2pt}",
            r"\renewcommand{\resumeSubHeadingListStart}{\begin{itemize}[leftmargin=0.15in, label={}, itemsep=2pt, parsep=0pt, topsep=0pt, partopsep=0pt]}",
            r"\renewcommand{\resumeItemListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=0pt, parsep=0pt, topsep=1pt, partopsep=0pt]}",
            r"\renewcommand{\resumeAchievementListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=1pt, parsep=0pt, topsep=1pt, partopsep=0pt]}",
            r"\renewcommand{\resumeSkillsListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=0pt, parsep=0pt, topsep=1pt, partopsep=0pt]}",
        )
    ),
    "balanced": "\n".join(
        (
            r"\renewcommand{\resumeHeaderEndSpacing}{\vspace{-2pt}}",
            r"\titlespacing*{\section}{0pt}{8pt}{4pt}",
            r"\renewcommand{\resumeSubHeadingListStart}{\begin{itemize}[leftmargin=0.15in, label={}, itemsep=5pt, parsep=0pt, topsep=1pt, partopsep=0pt]}",
            r"\renewcommand{\resumeItemListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=2pt, parsep=0pt, topsep=3pt, partopsep=0pt]}",
            r"\renewcommand{\resumeAchievementListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=3pt, parsep=0pt, topsep=3pt, partopsep=0pt]}",
            r"\renewcommand{\resumeSkillsListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=2pt, parsep=0pt, topsep=3pt, partopsep=0pt]}",
        )
    ),
    "spacious": "\n".join(
        (
            r"\renewcommand{\resumeHeaderEndSpacing}{\vspace{2pt}}",
            r"\titlespacing*{\section}{0pt}{11pt}{6pt}",
            r"\renewcommand{\resumeSubHeadingListStart}{\begin{itemize}[leftmargin=0.15in, label={}, itemsep=8pt, parsep=0pt, topsep=3pt, partopsep=0pt]}",
            r"\renewcommand{\resumeItemListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=4pt, parsep=0pt, topsep=5pt, partopsep=0pt]}",
            r"\renewcommand{\resumeAchievementListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=5pt, parsep=0pt, topsep=5pt, partopsep=0pt]}",
            r"\renewcommand{\resumeSkillsListStart}{\begin{itemize}[leftmargin=0.2in, itemsep=4pt, parsep=0pt, topsep=5pt, partopsep=0pt]}",
        )
    ),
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


_BOLD_ITALIC_PATTERN = re.compile(
    r"(?<!\*)\*\*\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*\*\*(?!\*)"
)
_BOLD_PATTERN = re.compile(
    r"(?<!\*)\*\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*\*(?!\*)"
)
_ITALIC_PATTERN = re.compile(
    r"(?<!\*)\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*(?!\*)"
)


def format_latex_text(value: str) -> str:
    """Escapes user input and converts standard Markdown bold and italics to LaTeX."""
    escaped = escape_latex(value)
    escaped = _BOLD_ITALIC_PATTERN.sub(
        lambda m: rf"\textbf{{\textit{{{m.group(1)}}}}}", escaped
    )
    escaped = _BOLD_PATTERN.sub(lambda m: rf"\textbf{{{m.group(1)}}}", escaped)
    escaped = _ITALIC_PATTERN.sub(lambda m: rf"\textit{{{m.group(1)}}}", escaped)
    return escaped


def escape_latex_url(value: str) -> str:
    encoded = quote(value, safe=":/?=&%#@+.,;~-[]!")
    return "".join(_URL_ESCAPES.get(character, character) for character in encoded)


def build_latex(
    document: StructuredResume,
    template_version: TemplateVersion = "standard-v1",
    presentation: ResumePresentation | None = None,
) -> str:
    if presentation is None:
        template_path = TEMPLATE_PATHS[template_version]
    else:
        try:
            template_path = PRESENTATION_TEMPLATE_PATHS[
                (template_version, presentation.template_id)
            ]
        except KeyError as exc:
            raise ValueError("unsupported resume presentation") from exc
    template = template_path.read_text(encoding="utf-8")
    styled_options = (
        presentation.style_options
        if presentation is not None and presentation.style_options.style_revision == "style-v1"
        else None
    )
    if styled_options is not None:
        template = template.replace(
            r"\begin{document}",
            _style_preamble(styled_options, presentation.template_id) + "\n\n" + r"\begin{document}",
            1,
        )
    header = (
        _header(document)
        if styled_options is None
        else _header(
            document,
            contact_icons=styled_options.contact_icons,
            styled=True,
        )
    )
    if presentation is not None and isinstance(presentation.style_options, ResumeStyleOverrides):
        overrides = presentation.style_options
        if overrides.font_size is not None:
            target_pt = _FONT_SIZE_PT[overrides.font_size]
            template = _DOCUMENTCLASS_SIZE_RE.sub(
                rf"\\documentclass[letterpaper,{target_pt}]{{article}}",
                template,
                count=1,
            )
        preamble = _style_overrides_preamble(overrides, presentation.template_id)
        if preamble:
            template = template.replace(
                r"\begin{document}", preamble + "\n\n" + r"\begin{document}", 1,
            )
        if overrides.contact_icons is not None or overrides.header_alignment is not None:
            header = _header(
                document,
                contact_icons=True if overrides.contact_icons is None else overrides.contact_icons,
                alignment=overrides.header_alignment or "center",
            )
    if document.schema_version == "2":
        body = _flexible_sections(document)
        return template.replace("%%RESUME_HEADER%%", header).replace("%%RESUME_SECTIONS%%", body)

    sections = {
        ResumeSection.SUMMARY: _summary_section(document),
        ResumeSection.EDUCATION: _education_section(document),
        ResumeSection.EXPERIENCE: _experience_section(document),
        ResumeSection.PROJECTS: _projects_section(document),
        ResumeSection.ACHIEVEMENTS: _achievements_section(document),
        ResumeSection.SKILLS: _skills_section(document),
    }
    body = "\n\n".join(sections[section] for section in document.section_order if sections[section])
    return template.replace("%%RESUME_HEADER%%", header).replace("%%RESUME_SECTIONS%%", body)


def _style_preamble(styles: ResumeStyleOptions, template_id: str) -> str:
    heading_size = r"\normalsize" if template_id == "compact" else r"\large"
    if styles.heading_style == "ruled":
        heading_face = r"\bfseries"
        heading_rule = r"[\titleline{\color{ResumeAccent}\titlerule}]"
    else:
        heading_face = r"\bfseries"
        heading_rule = ""
    heading = "\n".join(
        (
            r"\titleformat{\section}{",
            rf"  \color{{ResumeAccent}}{heading_face}\raggedright{heading_size}",
            rf"}}{{}}{{0em}}{{}}{heading_rule}",
        )
    )
    accent = _ACCENT_COLORS[styles.accent_color]
    return "\n".join(
        (
            "% ResumeIQ style-v1",
            _FONT_PREAMBLES[styles.font_family],
            _MARGIN_PREAMBLES[styles.margin],
            rf"\definecolor{{ResumeAccent}}{{rgb}}{{{accent}}}",
            r"\hypersetup{colorlinks=true,urlcolor=ResumeAccent,linkcolor=ResumeAccent}",
            heading,
            _DENSITY_PREAMBLES[styles.density],
        )
    )


def _style_overrides_preamble(styles: ResumeStyleOverrides, template_id: str) -> str:
    fragments: list[str] = []
    if styles.font_family is not None:
        fragments.append(_FONT_PREAMBLES[styles.font_family])
    if styles.margin is not None:
        fragments.append(_MARGIN_PREAMBLES[styles.margin])
    if styles.accent_color is not None:
        accent = _ACCENT_COLORS[styles.accent_color]
        fragments.extend((
            rf"\definecolor{{ResumeAccent}}{{rgb}}{{{accent}}}",
            r"\hypersetup{colorlinks=true,urlcolor=ResumeAccent,linkcolor=ResumeAccent}",
        ))
    if styles.heading_style is not None or styles.accent_color is not None:
        # Keep each layout's existing heading face and size, even for accent-only edits.
        face = r"\bfseries" if template_id == "student" else r"\scshape"
        size = r"\normalsize" if template_id == "compact" else r"\large"
        color = "ResumeAccent" if styles.accent_color is not None else "black"
        heading_color = rf"\color{{{color}}}" if styles.accent_color is not None else ""
        rule = "" if styles.heading_style == "clean" else rf"[\titleline{{\color{{{color}}}\titlerule}}]"
        fragments.append("\n".join((
            r"\titleformat{\section}{",
            f"  {heading_color}{face}\\raggedright{size}",
            rf"}}{{}}{{0em}}{{}}{rule}",
        )))
    if styles.density is not None:
        fragments.append(_DENSITY_PREAMBLES[styles.density])
    return "\n".join(fragments)


def _flexible_sections(document: StructuredResume) -> str:
    custom_sections = {section.id: section for section in document.custom_sections}
    built_in_renderers = {
        ResumeSectionType.SUMMARY: _summary_section,
        ResumeSectionType.EDUCATION: _education_section,
        ResumeSectionType.EXPERIENCE: _experience_section,
        ResumeSectionType.PROJECTS: _projects_section,
        ResumeSectionType.ACHIEVEMENTS: _achievements_section,
        ResumeSectionType.SKILLS: _skills_section,
    }
    rendered: list[str] = []
    for item in document.section_layout:
        if not item.visible:
            continue
        if item.section_type == ResumeSectionType.CUSTOM:
            section = custom_sections[item.section_id]
            content = _custom_section(item.title, section.entries)
        else:
            content = built_in_renderers[item.section_type](document, item.title)
        if content:
            rendered.append(content)
    return "\n\n".join(rendered)


def _header(
    document: StructuredResume,
    *,
    contact_icons: bool = True,
    styled: bool = False,
    alignment: str = "center",
) -> str:
    contact = document.contact
    details: list[str] = []
    if contact.email:
        email_href = escape_latex_url(f"mailto:{contact.email}")
        email = escape_latex(contact.email)
        email_link = rf"\href{{{email_href}}}{{\underline{{{email}}}}}"
        details.append(rf"\faIcon{{envelope}} {email_link}" if contact_icons else email_link)
    if contact.phone:
        phone = escape_latex(contact.phone)
        details.append(rf"\faIcon{{phone-square-alt}} {phone}" if contact_icons else phone)
    if contact.location:
        location = escape_latex(contact.location)
        details.append(rf"\faIcon{{map-marker-alt}} {location}" if contact_icons else location)
    for link in contact.links:
        details.append(_link(link.label, str(link.url), show_icon=contact_icons))

    detail_line = " ~\n    ".join(details)
    if detail_line:
        detail_line = rf"\small {detail_line}"
    name_style = r"\Huge\bfseries" if styled else r"\Huge \scshape"
    env = "flushleft" if alignment == "left" else "center"
    return (
        f"\\begin{{{env}}}\n"
        rf"    {{{name_style} {escape_latex(contact.full_name)}}} \\ \vspace{{4pt}}"
        "\n"
        rf"    {detail_line}"
        f"\n\\end{{{env}}}\\resumeHeaderEndSpacing"
    )


def _link(label: str, url: str, *, show_icon: bool = True) -> str:
    host = (urlsplit(url).hostname or "").lower()
    icon = "linkedin" if "linkedin" in host else "github" if "github" in host else "link"
    link = rf"\href{{{escape_latex_url(url)}}}{{\underline{{{escape_latex(label)}}}}}"
    return rf"\faIcon{{{icon}}} {link}" if show_icon else link


def _date_range(start_date: str | None, end_date: str | None) -> str:
    if start_date and end_date:
        return f"{escape_latex(start_date)} -- {escape_latex(end_date)}"
    return escape_latex(start_date or end_date or "")


def _section_header(title: str) -> str:
    cleaned = title.strip()
    return rf"\section{{{escape_latex(cleaned)}}}" + "\n" if cleaned else ""


def _summary_section(document: StructuredResume, title: str = "Summary") -> str:
    if not document.summary:
        return ""
    return _section_header(title) + rf"\small{{{format_latex_text(document.summary)}}}"


def _education_section(document: StructuredResume, title: str = "Education") -> str:
    if not document.education:
        return ""
    entries = []
    for entry in document.education:
        institution = escape_latex(entry.institution)
        if entry.links:
            institution += " " + " ".join(_link(link.label, str(link.url)) for link in entry.links)
        lines = [
            "\\resumeSubheading",
            rf"    {{{institution}}}{{{escape_latex(entry.location or '')}}}",
            rf"    {{{escape_latex(entry.credential)}}}{{{_date_range(entry.start_date, entry.end_date)}}}",
        ]
        details = []
        if entry.gpa:
            details.append(f"GPA: {entry.gpa}")
        if entry.honors:
            details.append(f"Honors: {', '.join(entry.honors)}")
        if entry.coursework:
            details.append(f"Coursework: {', '.join(entry.coursework)}")
        details.extend(detail.text for detail in entry.details)
        if details:
            lines.append(_bullet_list(details))
        entries.append("\n".join(lines))
    return _section_header(title) + "\\resumeSubHeadingListStart\n" + "\n".join(entries) + "\n\\resumeSubHeadingListEnd"


def _experience_section(document: StructuredResume, title: str = "Experience") -> str:
    if not document.experience:
        return ""
    entries = []
    for entry in document.experience:
        rendered_title = escape_latex(entry.title)
        if entry.organization:
            if entry.title_bold:
                rendered_title = rf"\textup{{\textbf{{{rendered_title}}}}}"
            lines = [
                "\\resumeSubheading",
                rf"    {{{escape_latex(entry.organization)}}}{{{escape_latex(entry.location or '')}}}",
                rf"    {{{rendered_title}}}{{{_date_range(entry.start_date, entry.end_date)}}}",
            ]
        else:
            if entry.title_bold:
                rendered_title = rf"\textup{{\small {rendered_title}}}"
            else:
                rendered_title = rf"\textit{{\small {rendered_title}}}"
                rendered_title = rf"\textnormal{{{rendered_title}}}"
            lines = [
                "\\resumeSubheading" if entry.location else "\\resumeSingleSubheading",
                rf"    {{{rendered_title}}}{{{_date_range(entry.start_date, entry.end_date)}}}",
            ]
            if entry.location:
                lines.append(rf"    {{{escape_latex(entry.location)}}}{{}}")
        if entry.bullets:
            lines.append(_bullet_list([bullet.text for bullet in entry.bullets]))
        entries.append("\n".join(lines))
    return _section_header(title) + "\\resumeSubHeadingListStart\n" + "\n".join(entries) + "\n\\resumeSubHeadingListEnd"


def _projects_section(document: StructuredResume, title: str = "Projects") -> str:
    if not document.projects:
        return ""
    entries = []
    for project in document.projects:
        heading = escape_latex(project.name)
        if project.links:
            heading += " " + " ".join(_link(link.label, str(link.url)) for link in project.links)
        date_range = _date_range(project.start_date, project.end_date)
        if project.subtitle or (project.location and date_range):
            lines = [
                "\\resumeSubheading",
                rf"    {{{heading}}}{{{escape_latex(project.location or '')}}}",
                rf"    {{{format_latex_text(project.subtitle or '')}}}{{{date_range}}}",
            ]
        elif project.location or date_range:
            lines = [rf"\resumeSingleSubheading{{{heading}}}{{{escape_latex(project.location or '') or date_range}}}"]
        else:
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
    return _section_header(title) + "\\resumeSubHeadingListStart\n" + "\n".join(entries) + "\n\\resumeSubHeadingListEnd"


def _achievements_section(document: StructuredResume, title: str = "Achievements") -> str:
    if not document.achievements:
        return ""
    items = []
    for achievement in document.achievements:
        content = format_latex_text(achievement.text)
        if achievement.url:
            content += rf" \href{{{escape_latex_url(str(achievement.url))}}}{{\faIcon{{link}}}}"
        items.append(rf"    \item \small{{{content}}}")
    return (
        _section_header(title)
        + "\\resumeAchievementListStart\n"
        + "\n".join(items)
        + "\n\\resumeAchievementListEnd"
    )


def _skills_section(document: StructuredResume, title: str = "Skills") -> str:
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
        _section_header(title)
        + "\\resumeSkillsListStart\n"
        + "\n".join(items)
        + "\n\\resumeSkillsListEnd"
    )


def _custom_section(title: str, entries) -> str:
    rendered_entries: list[str] = []
    for entry in entries:
        heading = escape_latex(entry.heading or entry.subheading or "")
        if entry.links:
            heading += " " + " ".join(_link(link.label, str(link.url)) for link in entry.links)
        subheading = escape_latex(entry.subheading or "") if entry.heading else ""
        date_range = _date_range(entry.start_date, entry.end_date)
        lines: list[str] = []
        if heading:
            if subheading or (entry.location and date_range):
                lines.extend(
                    [
                        "\\resumeSubheading",
                        rf"    {{{heading}}}{{{escape_latex(entry.location or '')}}}",
                        rf"    {{{subheading}}}{{{date_range}}}",
                    ]
                )
            elif entry.location or date_range:
                lines.append(rf"\resumeSingleSubheading{{{heading}}}{{{escape_latex(entry.location or '') or date_range}}}")
            else:
                lines.append(rf"\resumeProjectHeading{{{heading}}}")
        details = []
        if entry.description:
            details.append(entry.description)
        details.extend(bullet.text for bullet in entry.bullets)
        if details:
            lines.append(_bullet_list(details))
        if heading:
            rendered_entries.append(
                "\\resumeSubHeadingListStart\n"
                + "\n".join(lines)
                + "\n\\resumeSubHeadingListEnd"
            )
        elif lines:
            rendered_entries.append("\n".join(lines))
    if not rendered_entries:
        return ""
    return _section_header(title) + "\n".join(rendered_entries)


def _bullet_list(items: list[str]) -> str:
    rendered = "\n".join(rf"    \resumePlainItem{{{format_latex_text(item)}}}" for item in items)
    return "\\resumeItemListStart\n" + rendered + "\n\\resumeItemListEnd"


def contains_unescaped_control_sequence(latex: str, command: str) -> bool:
    """Test helper for detecting a user-supplied command in rendered output."""
    return re.search(rf"(?<!textbackslash\{{\}})\\{re.escape(command)}\b", latex) is not None
