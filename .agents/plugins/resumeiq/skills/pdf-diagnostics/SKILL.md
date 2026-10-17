---
name: pdf-diagnostics
description: >-
  Guidelines and code recipes for inspecting, analyzing, and validating PDF outputs in ResumeIQ.
  Use when diagnosing LaTeX compilation outputs, detecting page count and widow/overflow lines,
  extracting text and bounding boxes from uploaded candidate resumes, or verifying visual PDF regressions.
---

# PDF Diagnostics & Verification in ResumeIQ

ResumeIQ compiles candidate resumes into high-fidelity PDFs via Tectonic LaTeX in `renderer/` and parses uploaded resumes in `backend/app/services/resume_extraction.py`. This skill provides standardized techniques for inspecting and verifying PDF documents.

---

## 1. Fast Page Count & Overflow Inspection

When diagnosing whether a resume fits on 1 page or overflows onto page 2:

```python
from pypdf import PdfReader

reader = PdfReader("resume.pdf")
total_pages = len(reader.pages)

# Extract text per page to check for dangling / widow lines on page 2
for i, page in enumerate(reader.pages):
    page_text = page.extract_text() or ""
    lines = [l.strip() for l in page_text.splitlines() if l.strip()]
    print(f"Page {i + 1}: {len(lines)} lines")
```

### Widow-Line Detection Heuristic
If `total_pages == 2` and `len(lines) <= 5`:
- The resume has a **widow overflow** (a dangling 2nd page with only 1–5 lines).
- Candidates almost certainly want to compact this into a single page.
- Potential levers: section margins, line-height, or tightening the 2 longest bullet points.

---

## 2. Text & Structural Extraction (`pdfplumber`)

To inspect bounding boxes, fonts, and layout coordinates:

```python
import pdfplumber

with pdfplumber.open("resume.pdf") as pdf:
    for page_idx, page in enumerate(pdf.pages):
        # Extract words with bounding box (x0, top, x1, bottom) and font name
        words = page.extract_words(extra_attrs=["fontname", "size"])
        print(f"Page {page_idx + 1} has {len(words)} words")
        
        # Check vertical height of bottom-most text element
        if words:
            max_bottom = max(w["bottom"] for w in words)
            page_height = page.height
            margin_bottom = page_height - max_bottom
            print(f"Page bottom margin remaining: {margin_bottom:.1f}pt / {page_height:.1f}pt")
```

---

## 3. Visual PDF Snapshot Testing (`pdftoppm`)

When verifying that a LaTeX template modification or style change did not distort layout:

```bash
# Convert PDF pages into 150 DPI PNG images
pdftoppm -png -r 150 /path/to/resume.pdf /tmp/resume_preview

# Inspect generated images: resume_preview-1.png, resume_preview-2.png
```

---

## 4. Key Rules for ResumeIQ PDF Engine

1. **In-Memory Caching**: Always respect `_PDF_CACHE` and `_CLIENT_PDF_CACHE` SHA-256 caching.
2. **Never Persist Preview Blobs**: Ephemeral live previews during typing must never be written to PostgreSQL.
3. **ETag & 304 Handling**: PDF live-preview requests must pass `If-None-Match` with the latest ETag.
4. **PII Redaction**: Never write candidate resume text, phone numbers, or emails into server log outputs during PDF parsing or diagnostic runs.
