# ResumeIQ — Azure Deployment Plan

Status: **Deployed & live** · https://resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io

## Decision summary (chosen autonomously; optimize for simple + cheap + secure)

| Area | Decision | Why |
|---|---|---|
| Hosting | **Azure Container Apps** — a SINGLE app | FastAPI serves the built React SPA, so there is one URL, no CORS, no cross-service wiring (the #1 first-deploy failure). Scales to zero. |
| Frontend | Served by the backend (FastAPI `StaticFiles` + SPA fallback) | Client already defaults to relative `/api`; nothing to rewire. |
| AI | **Reuse the existing** Azure OpenAI (`resumeiq-openai-…`) | Already provisioned + working. |
| Auth to OpenAI | **Managed identity** (system-assigned) + `Cognitive Services OpenAI User` role | Keyless in the cloud — no keys anywhere. |
| Database | **SQLite on the container's local disk, single always-on replica** | SQLite can't run on Azure Files — SMB lacks the byte-range file locks SQLite needs (`database is locked` at startup). A single `minReplicas: 1` replica keeps one shared SQLite alive while the app runs. Reports survive restarts of the running replica but are cleared on redeploy. Swap to Azure Database for PostgreSQL for durable, multi-replica storage. |
| Image registry | **Azure Container Registry (Basic)** | Holds the app image the Container App pulls. |
| Region | `eastus` | Same region as the OpenAI resource. |
| IaC | Bicep (`infra/app.bicep`) + a `deploy-app.sh` runner | Matches the existing `infra/deploy.sh` style; no azd restructuring of the working OpenAI bicep. |

**Rough cost:** Container Apps single 0.5 vCPU / 1 GiB replica always on ~$15–20/mo (no scale-to-zero, needed so the local SQLite stays alive) · ACR Basic ~$5/mo · OpenAI ~$0.005/analysis. ≈ **$20–30/mo** light use (covered by Visual Studio Enterprise credits).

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
3. `infra/app.bicep` — Container Apps env, Log Analytics, ACR, the app (user-assigned managed identity, local-disk SQLite, single always-on replica), and role assignments granting the app's identity `AcrPull` on the registry and `Cognitive Services OpenAI User` on the existing OpenAI account.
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

## Done — deployed & verified
- `./infra/deploy-app.sh` provisioned ACR, Log Analytics, Container Apps env + app, user-assigned identity, and role assignments; built & pushed the image.
- Live URL: **https://resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io**
- Smoke-tested in production: `/api/health` OK (`llm_provider: azure_openai`, keyless Entra ID), a real resume-vs-JD analysis returned `overall: 89` from `gpt-5.4-mini`, the shareable report link fetches, and unknown/expired IDs 404.
- Code pushed to https://github.com/R-Aswathama/resumeIq.git.

### Post-deploy fix (SQLite on Azure Files → local disk)
The first revision crashed at startup with `sqlite3.OperationalError: database is locked` while creating tables. Root cause: SQLite needs POSIX byte-range file locks that Azure Files (SMB) does not support. Fix: removed the Azure Files storage/volume, run SQLite on the container's own disk, and set `minReplicas: 1 / maxReplicas: 1` so one replica owns the DB. Trade-off: reports are ephemeral across redeploys — move to Azure Database for PostgreSQL for durability.
