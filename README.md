# TryResumeIQ

**Know what to improve before you apply.** TryResumeIQ compares your resume with a real job description and gives you job-specific match signals, missing skills, evidence-based improvements, and focused interview preparation.

This is an **Interview & Referral Readiness Platform**, not just a resume analyzer. The MVP focuses on a single high-quality flow:

> Upload resume → paste job description → get an immediate readiness review. Sign in to save, share, edit, and download your work.

## Features (MVP)

- **Resume + JD intake** — upload PDF / DOCX / TXT / MD and paste JD text or a job link, with immediate file checks, specific input guidance, accessible waiting feedback, and input-preserving retries.
- **Readiness report** — resume quality, estimated ATS alignment, experience match, overall match, interview readiness estimate, and risk.
- **Priority-first overview** — up to three existing, source-backed recommendations with reasons, relevant sections, verification labels, and direct evidence review. Rejected and unverified suggestions stay out of the shortlist; full report details remain available.
- **Traceable recommendations** — requirement-to-evidence mapping before analysis, enabled by default, with versioned source passages and “Why this suggestion?” details. Uses lexical and skill-alias matching by default; set `REQUIREMENT_EVIDENCE_ENABLED=false` to disable. See [the evidence contract](docs/requirement-evidence.md).
- **Hybrid evidence matching (opt-in)** — combines lexical/alias retrieval with bounded in-memory semantic matching. Starts off; shadow mode compares without changing advice, and active semantic candidates remain subject to citation and factual checks. Includes a 50-case labeled benchmark and [complete flowchart](docs/hybrid-evidence.md).
- **Focused resume editing** — clear save/download actions, quieter resume tools, explicit preview freshness and save feedback, responsive editing/preview panes, and guarded saves that preserve edits made while a request is running.
- **Actionable gaps** — strengths, missing skills, missing projects, bullet rewrites.
- **Learning roadmap** — each missing skill mapped to a resource, time estimate, and match-score gain.
- **Company-specific scoring** — tuned dimensions for Microsoft, Google, Amazon, Meta, Netflix.
- **Interview questions** — generated from the candidate's actual resume and the JD.
- **Free guest review** — anyone can receive an immediate resume-vs-JD review in the active browser session without an account.
- **Account upgrades** — signed-in candidates save private reports and create explicit revocable share links. A truthful resume editor with exact PDF downloads is implemented behind a default-off staged rollout flag.
- **Product feedback** — guests and members can submit an idea, problem, or other feedback without attaching resume or job-description content.

## Architecture

```
React + Tailwind (Vite)
        │  /api
        ▼
FastAPI backend
 ├─ resume parser (pdf/docx/txt)
 ├─ jd parser (text / URL, SSRF-guarded)
 ├─ AI engine (provider-agnostic)
 │    ├─ Azure OpenAI   (production)
 │    └─ Heuristic mock (runs with zero keys)
 └─ transient guest review + private account reports
   │
   ▼
SQLite (local development)  |  PostgreSQL (production analysis records)
```

The AI engine is abstracted behind `LLMProvider`. With `LLM_PROVIDER=auto` (default) it uses Azure OpenAI when credentials are present, otherwise a deterministic heuristic analyzer — so the app is fully runnable before you wire up any model.

## Project layout

```
backend/    FastAPI service (app/ package)
frontend/   React + Vite + Tailwind SPA
docker-compose.yml   Postgres + backend + frontend
```

The analysis, report, and resume editor screens use opt-in `journey-*` styles in
[index.css](frontend/src/index.css) for shared controls, typography, spacing, and
focus states. Editor panes switch between a single view and a split layout based
on available space and text size. PDF templates and rendering stay separate from
these application styles. Account saving remains an explicit action, not autosave.
New resume-design customizations override only the chosen settings; **Layout
default** preserves all others. Existing default and `style-v1` designs retain
their original rendering. See [the style contract](docs/resume-style-foundation.md)
for the versioned renderer deployment and compatibility requirements.

## Quick start (Docker)

```bash
docker compose up --build
# frontend  -> http://localhost:8080
# backend   -> http://localhost:8000/api/health  (docs at /docs)
```

To enable Azure OpenAI, export the vars before `docker compose up` (see `backend/.env.example`):

```bash
export AZURE_OPENAI_ENDPOINT="https://<resource>.openai.azure.com"
export AZURE_OPENAI_API_KEY="<key>"
export AZURE_OPENAI_DEPLOYMENT="gpt-4o"
```

## Local dev (no Docker)

**Backend** (defaults to SQLite + heuristic analyzer, so it runs immediately):

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

**Frontend**:

```bash
cd frontend
npm install
npm run dev   # http://localhost:5173  (proxies /api to :8000)
```

## Configuration

See [backend/.env.example](backend/.env.example). Key settings:

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./resumeiq.db` | SQLite for quick local runs; production receives a Key Vault-backed PostgreSQL URL with TLS required |
| `LLM_PROVIDER` | `auto` | `auto` \| `azure_openai` \| `mock` |
| `REQUIREMENT_EVIDENCE_ENABLED` | `true` | builds a bounded requirement/source map before analysis and validates returned citation IDs; set `false` to disable mapping and hybrid retrieval; the default lexical mode needs no extra model calls |
| `HYBRID_EVIDENCE_MODE` | `off` | `off`, `shadow` (compare only), or `active`; requires requirement evidence mapping |
| `AZURE_OPENAI_EMBEDDING_DEPLOYMENT` | empty | dedicated embedding deployment on the existing Azure OpenAI resource; no embedding calls when hybrid mode is off |
| `HYBRID_EVIDENCE_TIMEOUT_SECONDS` | `8` | embedding batch timeout, bounded to 30 seconds |
| `HYBRID_EVIDENCE_MIN_SIMILARITY` | `0.65` | experimental cosine retrieval floor; calibrate against labels, never present as candidate confidence |
| `CORS_ORIGINS` | `http://localhost:5173` | comma-separated allowed origins |
| `AUTH_ENFORCEMENT_MODE` | `disabled` | `disabled` \| `observe` \| `required`; keep disabled until Entra External ID is configured and verified |
| `RESUME_EDITOR_ENABLED` | `false` | exposes owner-only editing only after the internal renderer is verified |
| `FLEXIBLE_RESUME_BUILDER_ENABLED` | `false` | exposes schema-v2 section and entry controls after staged verification |
| `RESUME_TEMPLATE_GALLERY_ENABLED` | `false` | exposes Professional, Compact, and Student selection after renderer rollout |
| `RESUME_STYLE_PANEL_ENABLED` | `false` | exposes bounded style controls only after styled renderer compatibility is deployed |
| `RESUME_RENDERER_URL` | empty | localhost in development or the internal Azure Container Apps HTTPS URL in production |
| `FEEDBACK_RATE_LIMIT_MAX` | `5` | feedback submissions allowed per client in one window |
| `FEEDBACK_RATE_LIMIT_WINDOW_SECONDS` | `3600` | per-client feedback throttle window |

## Connect Azure OpenAI

By default TryResumeIQ runs on a built-in heuristic analyzer (no keys needed). To use a real model, point it at an Azure OpenAI deployment. Keyless **Microsoft Entra ID** auth is the default — no API key is stored. Provider selection is `LLM_PROVIDER=auto` (Azure OpenAI when an endpoint is set, otherwise the mock).

**Option A — use an existing resource**

1. In `backend/.env` set:
   ```
   AZURE_OPENAI_ENDPOINT=https://<your-resource>.openai.azure.com
   AZURE_OPENAI_DEPLOYMENT=<your-deployment-name>
   ```
2. Authenticate (keyless): run `az login` and ensure your identity has the **Cognitive Services OpenAI User** role on the resource. _(Prefer a key? Put it in `AZURE_OPENAI_API_KEY` instead.)_
3. Verify the connection:
   ```bash
   cd backend && source .venv/bin/activate && python -m scripts.check_azure_openai
   ```
   Or check the API: `curl localhost:8000/api/health` → `"llm_provider": "azure_openai"`.

**Option B — create the resource with Bicep**

```bash
az login
./infra/deploy.sh   # creates RG + Azure OpenAI + a current GA model deployment + role, then updates backend/.env
```

Then run the verify command above. Infra lives in `infra/main.bicep`. Swap or add providers in `backend/app/ai/factory.py`.

## Feedback Operations

Feedback is stored in `feedback_submissions`; signed-in entries are owner-linked and are deleted with the account. Dynamic report, resume, and share identifiers are reduced to route templates before storage. Until TryResumeIQ has an administrator role, review feedback directly through the protected database rather than exposing a public list endpoint:

```sql
SELECT id, category, message, contact_email, page_path, status, created_at
FROM feedback_submissions
ORDER BY created_at DESC;

UPDATE feedback_submissions SET status = 'reviewed' WHERE id = '<feedback-id>';
```

## Observability

Every request gets an `X-Request-ID` and a structured log line (method, path, status, latency), and unhandled errors return a generic 500 (no stack traces leaked). To ship telemetry to **Azure Application Insights**, set `APPLICATIONINSIGHTS_CONNECTION_STRING` in `backend/.env` — the app then auto-instruments FastAPI, outbound HTTP, and logs via `azure-monitor-opentelemetry`. Create the resource with [infra/monitoring.bicep](infra/monitoring.bicep):

```bash
az deployment group create -g resumeiq-rg -f infra/monitoring.bicep \
  --query properties.outputs.connectionString.value -o tsv
```

Without a connection string it's a no-op — local structured logs still work.

## Authentication Rollout

The repository contains the account/privacy foundation, but production sign-in
is **not enabled yet**. The application currently keeps `AUTH_ENFORCEMENT_MODE`
at `disabled` until a Microsoft Entra External ID customer tenant is configured.

The implemented design keeps the first resume-vs-JD review free and transient
for guests. A guest result remains only in the active browser session: it has no
saved report ID, history entry, share link, draft, or download. Hosted OIDC
sign-in unlocks opaque server-side PostgreSQL sessions, private persisted
reports, expiring revocable share tokens, report history, resume
editing/downloads, and account deletion. It does not store custom passwords or
long-lived browser tokens.

Before activation, create the Entra External ID application, register
`https://tryresumeiq.com/api/auth/callback`, store `auth-client-secret` and
`auth-transaction-encryption-key` in Key Vault, then deploy the optional auth
parameters through [infra/app.bicep](infra/app.bicep). See
[issue #2](https://github.com/R-Aswathama/resumeIq/issues/2) for the staged
rollout and privacy cutover criteria.

For a beginner-oriented explanation of OAuth/OIDC, Entra identities, sessions,
authorization, database design, sharing, and IaC as implemented here, read
[Authentication foundation explained](docs/authentication-foundation-explained.md).

## Roadmap (post-MVP)

Resume version control (diffs), cover-letter generation, mock interviews, coding/system-design readiness, application tracker, salary estimator. See the vision in the project brief.

> Schema management: both local SQLite and PostgreSQL use Alembic migrations. The local SQLite runner safely stamps and upgrades the older `create_all` schema; PostgreSQL uses an advisory lock so concurrent revisions cannot race schema changes.
