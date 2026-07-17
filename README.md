# ResumeIQ

**Increase your interview chances.** ResumeIQ analyzes your resume against a specific job description and tells you exactly what to improve — scores, missing skills, a learning roadmap, company-specific fit, a referral recommendation, and interview questions generated from *your* resume.

This is an **Interview & Referral Readiness Platform**, not just a resume analyzer. The MVP focuses on a single high-quality flow:

> Upload resume → paste job description → get a polished, shareable readiness report.

## Features (MVP)

- **Resume + JD intake** — upload PDF / DOCX / TXT, paste JD text or a job link.
- **Readiness report** — resume score, ATS score, experience match, overall match, interview probability & risk.
- **Actionable gaps** — strengths, missing skills, missing projects, bullet rewrites.
- **Learning roadmap** — each missing skill mapped to a resource, time estimate, and match-score gain.
- **Company-specific scoring** — tuned dimensions for Microsoft, Google, Amazon, Meta, Netflix.
- **Interview questions** — generated from the candidate's actual resume and the JD.
- **Shareable report** — every analysis gets a URL (`/report/:id`) you can send to anyone.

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
 └─ transient resume/JD processing + report TTL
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
| `CORS_ORIGINS` | `http://localhost:5173` | comma-separated allowed origins |

## Connect Azure OpenAI

By default ResumeIQ runs on a built-in heuristic analyzer (no keys needed). To use a real model, point it at an Azure OpenAI deployment. Keyless **Microsoft Entra ID** auth is the default — no API key is stored. Provider selection is `LLM_PROVIDER=auto` (Azure OpenAI when an endpoint is set, otherwise the mock).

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

## Observability

Every request gets an `X-Request-ID` and a structured log line (method, path, status, latency), and unhandled errors return a generic 500 (no stack traces leaked). To ship telemetry to **Azure Application Insights**, set `APPLICATIONINSIGHTS_CONNECTION_STRING` in `backend/.env` — the app then auto-instruments FastAPI, outbound HTTP, and logs via `azure-monitor-opentelemetry`. Create the resource with [infra/monitoring.bicep](infra/monitoring.bicep):

```bash
az deployment group create -g resumeiq-rg -f infra/monitoring.bicep \
  --query properties.outputs.connectionString.value -o tsv
```

Without a connection string it's a no-op — local structured logs still work.

## Roadmap (post-MVP)

Resume version control (diffs), cover-letter generation, mock interviews, coding/system-design readiness, application tracker, salary estimator. See the vision in the project brief.

> Schema management: SQLite uses `Base.metadata.create_all` for zero-setup local development. PostgreSQL deployments use Alembic migrations, guarded by a PostgreSQL advisory lock so concurrent revisions cannot race schema changes.
