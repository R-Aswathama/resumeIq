# Cover Letter System Architecture & Storage Model

This document outlines the architecture, entry points, and storage lifecycle of the Cover Letter generation and editing system in TryResumeIQ.

---

## 1. Overview & User Flows

Users can access, generate, and edit tailored cover letters through three primary surfaces:

1. **ATS Report Review (`/report/:id` or transient review)**:
   - Header button: **"✉ Write tailored cover letter"**.
   - Review footer banner: **"Ready to apply for this role? Generate your tailored cover letter"**.
   - Hands off the active job description (text or URL), target role, company, and report ID to the Cover Letter Studio.
2. **Resume Editor (`/resume/:id` or `/report/:id/resume`)**:
   - Located in **Resume tools → Cover letter** (or **Saved cover letter** when already generated).
   - Opens an in-editor modal allowing live generation, direct text editing, and manual saving back to the resume.
3. **Dedicated Cover Letter Studio (`/cover-letter`)**:
   - Supports selecting from **Report**, **Existing saved resumes**, or a **Fresh file upload**.
   - Allows fine-tuning **Tone** (`formal` vs `conversational`) and **Length** (`short`, `medium`, `long`).
   - Supports instant Copy, PDF (`.pdf`), Word Document (`.docx`), Plain Text (`.txt`), and Markdown (`.md`) exports.

---

## 2. Storage Model & Data Lifecycle

### Database Persistence
- **Table**: `resume_documents`
- **Column**: `cover_letter` (`TEXT`, nullable)
- **Model**: `ResumeDocument` in `backend/app/models/resume_document.py`
- **Migration**: `20260815_0010_add_cover_letter.py`

### 1-to-1 Relationship & Overwrite Behavior
- Each resume document has a **single** `cover_letter` slot.
- **Overwrites on New Generation / Save**: Generating or saving a new cover letter for a given report or resume **replaces the previous letter** stored in `resume_documents.cover_letter`. There is no multi-version archive or array of cover letters per resume.
- **Per-Report Isolation**: Because each analyzed ATS report possesses its own unique `analysis_id` and linked `ResumeDocument`, each application report maintains its own independent cover letter.

### Session Storage (Transient Hand-Off Only)
- The letter body itself is **never** stored in browser `sessionStorage` or `localStorage`.
- Only the **job description context** (pasted JD text or URL) is temporarily stored in tab-scoped `sessionStorage` via `analysisJdStorage.ts` (`analysis_jd_context`) to seamlessly pre-populate the field when transitioning from the ATS analysis review to the Cover Letter Studio.

---

## 3. Backend Endpoints

| Endpoint | Method | Description | Persistence Behavior |
| :--- | :--- | :--- | :--- |
| `/api/reports/{report_id}/cover-letter` | `POST` | Generates a tailored cover letter using the report's target role, company, JD, and resume. | **Auto-persists**: writes `result.body` to `resume_doc.cover_letter` upon completion. |
| `/api/resumes/{resume_id}/cover-letter` | `POST` | Generates a cover letter for a standalone resume document. | **In-memory**: returns the generated letter without auto-saving. |
| `/api/resumes/{resume_id}/cover-letter` | `PUT` | Explicitly saves an edited cover letter body to a resume document. | **Persists**: updates `stored.cover_letter` in the database. |

### Fallback Synthesis
If a report in the database does not have an attached `ResumeDocument` row (e.g. legacy report or transient import), the backend automatically synthesizes structured resume context directly from `AnalysisResult` (candidate name, strengths, bullet improvements, and target role/company). This guarantees cover letter generation always succeeds without requiring a fresh file re-upload.

---

## 4. Client-Side Exports

The Cover Letter Studio and editor modal support:
- **One-click Copy**: Copies clean markdown/plain text to clipboard.
- **PDF Document (.pdf)**: Client-side generation using `jspdf` with standard US Letter dimensions (8.5" x 11"), 0.75" margins, clean professional Helvetica typography, automatic multi-page overflow, and zero server roundtrip/PII exposure.
- **Word Document (.docx)**: Client-side generation using `docx` with standard margins, professional typography, and paragraph spacing.
- **Plain Text (.txt)**: Downloads UTF-8 text file.
- **Markdown (.md)**: Downloads formatted Markdown file.
