# ResumeIQ — Azure Deployment Plan

Status: **PostgreSQL cutover prepared; not yet validated or deployed**

Current live app: https://tryresumeiq.com. It continues to use the interim local SQLite store until the gated cutover runs.

## Decision summary (chosen autonomously; optimize for simple + cheap + secure)

| Area | Decision | Why |
|---|---|---|
| Hosting | **Azure Container Apps** — a SINGLE app | FastAPI serves the built React SPA, so there is one URL, no CORS, no cross-service wiring (the #1 first-deploy failure). Scales to zero. |
| Frontend | Served by the backend (FastAPI `StaticFiles` + SPA fallback) | Client already defaults to relative `/api`; nothing to rewire. |
| AI | **Reuse the existing** Azure OpenAI (`resumeiq-openai-…`) | Already provisioned + working. |
| Auth to OpenAI | **Managed identity** (system-assigned) + `Cognitive Services OpenAI User` role | Keyless in the cloud — no keys anywhere. |
| Database | **Target: Azure Database for PostgreSQL Flexible Server** | PostgreSQL 16 on `Standard_B1ms` with 32 GiB Premium LRS storage holds report records durably across revisions. Current production remains on interim local SQLite until cutover. |
| Database region | **East US 2** | Azure currently restricts new PostgreSQL provisioning in East US; East US 2 supports PostgreSQL 16 and `Standard_B1ms`. |
| Secret delivery | **Azure Key Vault + app managed identity** | The app reads only the `database-url` secret through `Key Vault Secrets User`; administrator and app passwords are never placed in source control or the container image. |
| Image registry | **Azure Container Registry (Basic)** | Holds the app image the Container App pulls. |
| Region | `eastus` | Same region as the OpenAI resource. |
| IaC | Bicep (`infra/app.bicep`) + a `deploy-app.sh` runner | Matches the existing `infra/deploy.sh` style; no azd restructuring of the working OpenAI bicep. |

**Cost posture:** Container Apps remains a single 0.5 vCPU / 1 GiB replica, ACR remains Basic, and the cutover adds the East US 2 PostgreSQL `Standard_B1ms` server with 32 GiB storage plus Key Vault operations. Confirm current regional pricing before approving the billable cutover.

## Security (pre-push audit — DONE)

- No git history yet → no secret history.
- `.env` (holds the endpoint, **no API key** — keyless) and `resumeiq.db` are **gitignored**.
- No hardcoded keys / subscription / tenant IDs in tracked code. The GUID in `infra/main.bicep` is the public built-in role ID for "Cognitive Services OpenAI User".
- Hardened: dev Postgres password in `docker-compose.yml` is now `${POSTGRES_PASSWORD:-resumeiq}` (local-dev-only); removed dead `STORAGE_*` vars.
- Prod hardening applied in code: Swagger `/docs`, `/redoc`, `/openapi.json` are disabled when `ENVIRONMENT=production`.
- In Azure, secrets stay out of the image: the OpenAI endpoint is an app env var; auth is via managed identity.
- The prepared database connection string is stored only in Key Vault, requires TLS (`sslmode=require`), and is delivered to Container Apps as a Key Vault-backed secret reference.

## Required app changes (DONE in this prep)

1. `backend/app/main.py` — serves the SPA from `backend/static` when present, disables API docs in production, uses zero-setup SQLite locally, and runs Alembic on PostgreSQL startup.
2. `backend/alembic/` + `backend/app/migrations.py` — versioned schema migrations protected by a PostgreSQL advisory lock.
3. `backend/app/bootstrap_postgres.py` — creates or rotates a least-privilege app role which owns only the ResumeIQ database/schema so it can run migrations.
4. `infra/postgres.bicep` — AVM-based Key Vault and PostgreSQL Flexible Server foundation; `infra/app.bicep` receives the database secret reference without embedding credentials.
5. `infra/deploy-postgres.sh` — controlled one-time cutover with a temporary deployer-IP firewall rule, revision readiness checks, health checks, and custom-domain rebinding.

## Controlled cutover (after Azure validation)

```bash
# This creates billable resources and starts a clean report store.
./infra/deploy-postgres.sh
```

Do not run this until the Azure validation workflow has set this plan to `Validated`. Existing SQLite report links are intentionally not migrated and will no longer resolve after cutover.

## Verification done during prep
- Backend: `27 passed` against SQLite and against PostgreSQL 16 with the limited application role.
- Alembic: fresh SQLite and PostgreSQL migrations create `analyses` and `ix_analyses_created_at`; the app's advisory-lock runner succeeds.
- Role bootstrap: the application role is verified as no-superuser/no-create/no-replication/no-bypass-RLS and can still migrate.
- Frontend: `npm run build` passes. The GitHub Actions workflow now runs the PostgreSQL migration and backend tests before a production image rollout.
- Bicep: both templates compile; ARM `what-if` shows the expected PostgreSQL, Key Vault, secrets, and Container App secret-reference changes. The only diagnostic is ARM `what-if`'s known inability to predict the nested secret-scope role assignment.

## Done — deployed & verified
- `./infra/deploy-app.sh` provisioned ACR, Log Analytics, Container Apps env + app, user-assigned identity, and role assignments; built & pushed the image.
- Live URL: **https://resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io**
- Smoke-tested in production: `/api/health` OK (`llm_provider: azure_openai`, keyless Entra ID), a real resume-vs-JD analysis returned `overall: 89` from `gpt-5.4-mini`, the shareable report link fetches, and unknown/expired IDs 404.
- Code pushed to https://github.com/R-Aswathama/resumeIq.git.

### Current interim state (SQLite on Azure Files → local disk)
The first revision crashed at startup with `sqlite3.OperationalError: database is locked` while creating tables. Root cause: SQLite needs POSIX byte-range file locks that Azure Files (SMB) does not support. The app currently runs SQLite on the container's own disk with `minReplicas: 1 / maxReplicas: 1`; reports are therefore ephemeral across redeploys.

### Prepared PostgreSQL cutover
The prepared cutover replaces that interim database with durable PostgreSQL, preserves the existing one-replica limit because rate limiting is still in-memory, and validates that the newly deployed revision is ready, uses keyless Azure OpenAI, and serves `/api/health` before verifying custom-domain bindings. It has not provisioned any PostgreSQL or Key Vault resources yet.
