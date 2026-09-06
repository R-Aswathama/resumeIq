"""Extract plain text from uploaded resume files (PDF / DOCX / TXT)."""
from __future__ import annotations

import io

SUPPORTED_EXTENSIONS = {"pdf", "docx", "txt", "md"}


class UnsupportedResumeError(ValueError):
    pass


def _ext(filename: str) -> str:
    return filename.lower().rsplit(".", 1)[-1] if "." in filename else ""


def extract_text(filename: str, data: bytes) -> str:
    ext = _ext(filename)
    if ext not in SUPPORTED_EXTENSIONS:
        raise UnsupportedResumeError(
            "Unsupported file type. Upload a PDF, DOCX, TXT, or MD resume."
        )

    try:
        if ext == "pdf":
            text = _from_pdf(data)
        elif ext == "docx":
            text = _from_docx(data)
        else:
            text = data.decode("utf-8", errors="ignore")
    except Exception as exc:
        raise UnsupportedResumeError(
            "Could not read this resume. Upload a valid, text-based PDF, DOCX, TXT, or MD file."
        ) from exc

    text = text.strip()
    if len(text) < 30:
        raise UnsupportedResumeError(
            "Could not read meaningful text from the resume. If it's a scanned PDF, upload a text-based file."
        )
    return text


def _from_pdf(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def _from_docx(data: bytes) -> str:
    from docx import Document

    doc = Document(io.BytesIO(data))
    parts = [p.text for p in doc.paragraphs]
    for table in doc.tables:
        for row in table.rows:
            parts.append(" ".join(cell.text for cell in row.cells))
    return "\n".join(parts)
