# TryResumeIQ

TryResumeIQ is an open-source resume builder for students and early-career job seekers. Save project notes and achievements in **Career Vault**, compare your experience with a job description, and see which lines of your resume support an AI suggestion.

[Project website](https://tryresumeiq.com) · [Run locally](#run-locally) · [Contribute](#contribute) · [MIT license](LICENSE)

## What you can do

| Goal | How TryResumeIQ helps |
| --- | --- |
| Build a first resume | Start from scratch as a guest, edit guided sections, preview the layout, and download a PDF. Sign in to import an existing resume or save a draft to your account. |
| Keep a record of your work | Use Career Vault to collect project notes, achievements, and coding-profile activity. Bring relevant details into a resume as you apply for different roles. |
| Tailor a resume | Compare a resume with a job description. Review suggested edits alongside supporting passages, see which requirements need more evidence, and decide what to change. |
| Prepare for a conversation | Practice interview questions based on the resume and role, draft a cover letter, or write a short recruiter outreach message. |

For example, a resume might say “built a dashboard,” while a student's project notes explain that they added a database index to speed up a slow query. For a role that calls for SQL, that detail gives the student a specific contribution to describe in a bullet and discuss in an interview.

Career Vault and AI tools require sign-in. The guest builder and PDF export require the editor and renderer to be enabled on the deployment.

## How the AI uses evidence

Before generating job-specific feedback, the backend matches job requirements to passages in the resume using phrases, keywords, and known skill aliases. The model can cite those passages by ID. The backend checks the IDs and retrieves the original quotes so a candidate can inspect a suggestion. A skill mentioned only in a course or skills list can be flagged for clarification. [How requirement-to-evidence mapping works](docs/requirement-evidence.md)

## Run locally

For a first look at the frontend and API, start the Compose stack from the repository root with Docker running. It starts React, FastAPI, and PostgreSQL. The PDF renderer, sign-in, and Azure OpenAI each need separate configuration.

```bash
docker compose up --build
```

Open the [local app](http://localhost:8080), [API health endpoint](http://localhost:8000/api/health), or [interactive API docs](http://localhost:8000/docs).

### Development setup

Use Python 3.12 and Node.js 24 to match CI. Start the backend from the repository root in one terminal. The example configuration uses SQLite, and the API applies migrations on startup.

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt -r requirements-dev.txt
cp -n .env.example .env
LLM_PROVIDER=mock uvicorn app.main:app --reload --port 8000
```

Start the frontend from the repository root in a second terminal. Vite proxies API requests to port 8000.

```bash
cd frontend
npm ci
npm run dev
```

Open the [development app](http://localhost:5173). The explicit `mock` setting selects the offline provider for development. Account features still require sign-in.

### Enable local PDF preview and export

With the backend running on your host, build and run the Tectonic renderer from the repository root in another terminal. The image includes the resume templates and warms the compiler cache during the build.

```bash
docker build -f renderer/Dockerfile -t resumeiq-renderer .
docker run --rm -p 127.0.0.1:8081:8080 resumeiq-renderer
```

Set these values in `backend/.env`, restart the backend, and open the [local guest editor](http://localhost:5173/resume-editor/guest) to create a resume and download a PDF.

```dotenv
RESUME_EDITOR_ENABLED=true
RESUME_RENDERER_URL=http://127.0.0.1:8081
```

### Enable sign-in and Azure OpenAI

- **Accounts.** Configure Microsoft Entra External ID and the callback for your environment. Sign-in enables private drafts, reports, Career Vault, and revocable report sharing. [Entra setup guide](docs/entra-external-id-activation.md)
- **AI provider.** For the local backend, set `AZURE_OPENAI_ENDPOINT` and `AZURE_OPENAI_DEPLOYMENT` in `backend/.env`. Start it with `LLM_PROVIDER=azure_openai` in place of `mock`. Both `auto` and `azure_openai` need a configured endpoint to run model-backed analysis. [Provider selection](backend/app/ai/factory.py)
- **Model credentials.** For local keyless access, run `az login` with an identity that has the **Cognitive Services OpenAI User** role on the resource. API-key authentication is also supported via `AZURE_OPENAI_API_KEY`. To make a test call, run `LLM_PROVIDER=azure_openai python -m scripts.check_azure_openai` from `backend/` with the virtual environment active.
- **Other settings.** The environment example lists database, origin, template, style, evidence-mapping, and rate-limit settings. [Backend configuration](backend/.env.example)

## Contribute

Pick an [open issue](https://github.com/R-Aswathama/resumeIq/issues) or report a reproducible problem. For parsing, matching, or PDF bugs, a small fictional resume, the expected result, and the observed result help others reproduce the issue while keeping applicant details private.

| Directory | What lives there |
| --- | --- |
| [frontend/](frontend/) | React, TypeScript, and Tailwind pages for the builder, Career Vault, and reports |
| [backend/](backend/) | FastAPI routes, account storage, document parsing, evidence matching, and AI providers |
| [renderer/](renderer/) | Isolated LaTeX-to-PDF service, templates, and render tests |
| [infra/](infra/) | Azure infrastructure and deployment scripts |

After installing the development dependencies above, run the checks relevant to your change from the repository root.

```bash
backend/.venv/bin/pytest backend/tests/
PYTHONPATH=renderer backend/.venv/bin/pytest renderer/tests/
(cd frontend && npm test -- --run)
(cd frontend && npm run build)
```

For changes to PDF rendering, run both Python suites. [Repository guidelines](AGENTS.md) · [Template and styling contract](docs/resume-style-foundation.md) · [Cover letter system](docs/cover-letter-system.md)

## Operations

- **Authentication and storage.** SQLite supports local development. The Compose stack and production use PostgreSQL. Alembic manages schema migrations. [Authentication and data model](docs/authentication-foundation-explained.md) · [PostgreSQL migration notes](docs/postgresql-cutover-learnings.md)
- **Feedback.** Review submissions in the protected `feedback_submissions` table. The `status` field tracks reviewed entries. Signed-in feedback is deleted with the account.
- **Monitoring.** Request IDs connect API responses to structured logs. Set `APPLICATIONINSIGHTS_CONNECTION_STRING` to enable Azure Application Insights. [Monitoring guide](MONITORING_GUIDE.md)
- **Security.** Follow the project's reporting process for security issues. [Security policy](docs/SECURITY.md)

## License

TryResumeIQ is available under the [MIT license](LICENSE).
