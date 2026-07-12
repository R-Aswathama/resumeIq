# ResumeIQ — Azure Deployment Plan

Status: **Prepared (not yet deployed)** · Owner action required to provision + push.

## Decision summary (chosen autonomously; optimize for simple + cheap + secure)

| Area | Decision | Why |
|---|---|---|
| Hosting | **Azure Container Apps** — a SINGLE app | FastAPI serves the built React SPA, so there is one URL, no CORS, no cross-service wiring (the #1 first-deploy failure). Scales to zero. |
| Frontend | Served by the backend (FastAPI `StaticFiles` + SPA fallback) | Client already defaults to relative `/api`; nothing to rewire. |
| AI | **Reuse the existing** Azure OpenAI (`resumeiq-openai-…`) | Already provisioned + working. |
| Auth to OpenAI | **Managed identity** (system-assigned) + `Cognitive Services OpenAI User` role | Keyless in the cloud — no keys anywhere. |
| Database | **SQLite on an Azure Files volume** | Cheapest (~free); persists reports across restarts so share links keep working. Swap to Postgres later if needed. |
| Image registry | **Azure Container Registry (Basic)** | Holds the app image the Container App pulls. |
| Region | `eastus` | Same region as the OpenAI resource. |
| IaC | Bicep (`infra/app.bicep`) + a `deploy-app.sh` runner | Matches the existing `infra/deploy.sh` style; no azd restructuring of the working OpenAI bicep. |

**Rough cost:** Container Apps ~$0 idle / a few $/mo light use · ACR Basic ~$5/mo · Azure Files (SQLite) pennies · OpenAI ~$0.005/analysis. ≈ **$5–10/mo** light use.

## Security (pre-push audit — DONE)

- No git history yet → no secret history.
- `.env` (holds the endpoint, **no API key** — keyless) and `resumeiq.db` are **gitignored**.
- No hardcoded keys / subscription / tenant IDs in tracked code. The GUID in `infra/main.bicep` is the public built-in role ID for "Cognitive Services OpenAI User".
- Hardened: dev Postgres password in `docker-compose.yml` is now `${POSTGRES_PASSWORD:-resumeiq}` (local-dev-only); removed dead `STORAGE_*` vars.
- Prod hardening applied in code: Swagger `/docs`, `/redoc`, `/openapi.json` are disabled when `ENVIRONMENT=production`.
- In Azure, secrets stay out of the image: the OpenAI endpoint is an app env var; auth is via managed identity.

## Required app changes (DONE in this prep)

1. `backend/app/main.py` — serve the SPA from `backend/static` when present (prod image only; local dev unaffected) + disable API docs in production.
2. Root `Dockerfile` — multi-stage: build the frontend, then bake `dist` into the Python image and run uvicorn.
3. `infra/app.bicep` + `infra/app.parameters.json` — Container Apps env, Log Analytics, ACR, the app (managed identity + Azure Files volume for SQLite), and a role assignment granting the app's identity `Cognitive Services OpenAI User` on the existing OpenAI account.
4. `infra/deploy-app.sh` — builds/pushes the image and runs the Bicep.

## What YOU run to finish (after `az login`)

```bash
# 1) Deploy the app (provisions ACR + Container Apps + role, builds & pushes the image)
./infra/deploy-app.sh                 # uses RG=resumeiq-rg, LOCATION=eastus by default

# 2) Push the code to GitHub
git remote add origin https://github.com/R-Aswathama/resumeIq.git
git branch -M main
git push -u origin main
```

`deploy-app.sh` prints the app URL at the end. The OpenAI resource is reused (not recreated).

## Verification done during prep
- Backend: 23 pytest tests pass (SPA mount is guarded, so tests/local dev unaffected).
- Frontend: `npm run build` passes.
- `infra/app.bicep`: compiles clean (`az bicep build`).
- Local `git` repo initialized with an initial commit (NOT pushed).

## Not done (needs you — billable / your credentials)
- `./infra/deploy-app.sh` (creates billable resources).
- `git push` to your GitHub remote.
