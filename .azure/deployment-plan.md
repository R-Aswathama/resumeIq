# ResumeIQ — Azure Deployment Plan

Status: **PostgreSQL cutover deployed and verified**

Current live app: https://tryresumeiq.com. It uses durable PostgreSQL for report records.

## Decision summary (chosen autonomously; optimize for simple + cheap + secure)

| Area | Decision | Why |
|---|---|---|
| Hosting | **Azure Container Apps** — a SINGLE app | FastAPI serves the built React SPA, so there is one URL, no CORS, no cross-service wiring (the #1 first-deploy failure). Scales to zero. |
| Frontend | Served by the backend (FastAPI `StaticFiles` + SPA fallback) | Client already defaults to relative `/api`; nothing to rewire. |
| AI | **Reuse the existing** Azure OpenAI (`resumeiq-openai-…`) | Already provisioned + working. |
| Auth to OpenAI | **Managed identity** (system-assigned) + `Cognitive Services OpenAI User` role | Keyless in the cloud — no keys anywhere. |
| Database | **Azure Database for PostgreSQL Flexible Server** | PostgreSQL 16 on `Standard_B1ms` with 32 GiB Premium LRS storage holds report records durably across revisions. |
| Database region | **Central US** | East US and East US 2 are offer-restricted for new PostgreSQL provisioning in this subscription. Central US supports PostgreSQL 16 and `Standard_B1ms`. |
| Key Vault region | **East US 2** | The Key Vault was successfully created during the initial attempt and is retained; Key Vault can securely serve the cross-region Container App database secret. |
| Secret delivery | **Azure Key Vault + app managed identity** | The app reads only the `database-url` secret through `Key Vault Secrets User`; administrator and app passwords are never placed in source control or the container image. |
| Data resource group | **`resumeiq-prod-data-rg`** | Isolates durable production data resources from the existing app/OpenAI resource group, `resumeiq-rg`. |
| Data resource names | **`resumeiq-prod-postgres-central-rs`, `resumeiq-prod-kv-rs`, `resumeiq_app`** | Descriptive, reusable names. The database server includes its deployment region; `rs` is a stable owner qualifier for globally unique names. |
| Image registry | **Azure Container Registry (Basic)** | Holds the app image the Container App pulls. |
| Region | `eastus` | Same region as the OpenAI resource. |
| IaC | Bicep (`infra/app.bicep`) + a `deploy-app.sh` runner | Matches the existing `infra/deploy.sh` style; no azd restructuring of the working OpenAI bicep. |

**Cost posture:** Container Apps remains a single 0.5 vCPU / 1 GiB replica, ACR remains Basic, and the deployed Central US PostgreSQL `Standard_B1ms` server has 32 GiB storage. Key Vault operations are additional consumption. Confirm current regional pricing before any tier change.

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
4. `infra/postgres.platform.bicep` — subscription-scoped reusable entry point that creates the named data resource group; `infra/postgres.bicep` remains the resource-group-scoped Key Vault/PostgreSQL module.
5. `infra/arm/resumeiq-data-platform.json` — generated ARM artifact used for deployment; Bicep remains the source of truth and `infra/build-arm-template.sh` regenerates this file.
6. `infra/parameters/resumeiq-production-data.parameters.json` — non-secret production naming and sizing contract. Other environments copy this file and change descriptive names only.
7. `infra/deploy-postgres.sh` — controlled one-time cutover using the ARM artifact, with a temporary deployer-IP firewall rule, revision readiness checks, health checks, and custom-domain rebinding.

## Repeatable deployment and recovery

```bash
# Rebuild the checked-in ARM artifact after changing its Bicep source.
./infra/build-arm-template.sh

# Safe: shows the exact subscription/resource-group changes without creating them.
DEPLOYMENT_MODE=what-if ./infra/deploy-postgres.sh

# Applies configuration changes or recovers an interrupted deployment.
./infra/deploy-postgres.sh
```

Always run the preflight before a new environment deployment. Existing SQLite reports were intentionally not migrated; new reports are durable in PostgreSQL.

## Verification done during prep
- Backend: `27 passed` against SQLite and against PostgreSQL 16 with the limited application role.
- Alembic: fresh SQLite and PostgreSQL migrations create `analyses` and `ix_analyses_created_at`; the app's advisory-lock runner succeeds.
- Role bootstrap: the application role is verified as no-superuser/no-create/no-replication/no-bypass-RLS and can still migrate.
- Frontend: `npm run build` passes. The GitHub Actions workflow now runs the PostgreSQL migration and backend tests before a production image rollout.
- Bicep: both templates compile; ARM `what-if` shows the expected PostgreSQL, Key Vault, secrets, and Container App secret-reference changes. The only diagnostic is ARM `what-if`'s known inability to predict the nested secret-scope role assignment.
- Reusable ARM data platform: `postgres.platform.bicep` compiled into `arm/resumeiq-data-platform.json`, and the named production parameter file parses cleanly.
- Subscription-level ARM `what-if`: passed with 11 expected creates in `resumeiq-prod-data-rg` — PostgreSQL, `resumeiq_app`, the Azure-services firewall rule, Key Vault, three secrets, and two Key Vault role assignments. No resource was created.
- Recovery validation: the split-region ARM template validated successfully, and a compact ARM `what-if` confirmed the Central US PostgreSQL server plus reuse of the existing East US 2 Key Vault.

## Done — deployed & verified
- `./infra/deploy-app.sh` provisioned ACR, Log Analytics, Container Apps env + app, user-assigned identity, and role assignments; built & pushed the image.
- Live URL: **https://resumeiq-app-cglvcn.agreeablesky-ef13cc27.eastus.azurecontainerapps.io**
- Smoke-tested in production: `/api/health` OK (`llm_provider: azure_openai`, keyless Entra ID), a real resume-vs-JD analysis returned `overall: 89` from `gpt-5.4-mini`, the shareable report link fetches, and unknown/expired IDs 404.
- Code pushed to https://github.com/R-Aswathama/resumeIq.git.

### Prior interim state (SQLite on Azure Files → local disk)
The first revision crashed at startup with `sqlite3.OperationalError: database is locked` while creating tables. Root cause: SQLite needs POSIX byte-range file locks that Azure Files (SMB) does not support. The app previously ran SQLite on the container's own disk with `minReplicas: 1 / maxReplicas: 1`, so reports were ephemeral across redeploys.

### PostgreSQL cutover result
The initial East US 2 PostgreSQL attempt was rejected by Azure with `LocationIsOfferRestricted`; its failed server resource was automatically rolled back. The data resource group and purge-protected Key Vault remained. The recovery deployment retained that Key Vault in East US 2 and provisioned `resumeiq-prod-postgres-central-rs` in Central US.

The Container App now uses the Key Vault `database-url` secret, Alembic applied revision `20260713_0001`, and the temporary deployer firewall rule was removed. The full ARM app deployment reset custom domains, so the idempotent domain-binding script restored both `tryresumeiq.com` and `www.tryresumeiq.com` with `SniEnabled` TLS bindings.

Production health is verified through `https://tryresumeiq.com/api/health` with keyless Azure OpenAI. A synthetic report was created, the active revision was restarted, and the same report remained retrievable afterward. A further same-image rollout created revision `resumeiq-app-cglvcn--pgpersist0718`; that revision became the latest ready revision and directly served the same report. This proves PostgreSQL persistence across both a container restart and an application revision rollout.

### Hosted Authentication Foundation (Not Yet Activated)

The repository now contains the user ownership, opaque PostgreSQL session,
encrypted OIDC transaction, report history, tokenized sharing, and account
deletion foundation for issue #2. `infra/app.bicep` accepts optional hosted-auth
parameters and grants the Container App identity secret-level access to the two
required Key Vault values. Production remains `AUTH_ENFORCEMENT_MODE=disabled`
until a Microsoft Entra External ID customer tenant, application registration,
Google/email provider configuration, callback URI, and Key Vault secrets are
created and validated through a staged `observe` rollout.

The activation policy is guest-friendly: anonymous candidates may run the free
resume-vs-JD review, but the result remains only in their active browser session
and is neither stored nor shareable. A signed-in candidate unlocks private
durable reports, history, explicit revocable share tokens, resume editing, and
approved PDF/DOCX downloads. `required` mode must protect those persisted
account capabilities, not block the transient guest review.

## Test Container Environment (Preparation In Progress)

### Goal

Create an HTTPS-only test Container App for end-to-end ResumeIQ authentication
validation before any production auth rollout. It must not alter the production
Container App, production custom domains, or production report database.

### Proposed Design

| Area | Test decision | Production impact |
| --- | --- | --- |
| App resources | Create `resumeiqtest-*` Container App, managed environment, identity, and logs in `resumeiq-rg`. | No modification to `resumeiq-app-cglvcn`. |
| Image and model | Reuse existing ACR and Azure OpenAI deployment with a test-only image tag. | No new registry or model resource. |
| Database | Use the Container App's local SQLite test database at one replica. | No production PostgreSQL access or report data. |
| Identity | Add the generated test HTTPS callback URI to the existing External ID app registration. | Production registration gains one test callback URI. |
| Secrets | Reuse the existing hosted-authentication secret references from Key Vault. | The test identity receives secret-level access to the same two auth secrets; it receives no database-secret access. |
| Domains | Use only the generated `https://*.azurecontainerapps.io` URL. | Do not run `rebind-domains.sh`; production domains remain unchanged. |
| Rollout mode | `AUTH_ENFORCEMENT_MODE=observe`. | No production auth configuration change. |

### Execution Plan

1. Add test-specific Bicep parameters and a repeatable test deployment runner
	that never calls the production domain rebinding script.
2. Build the current feature-branch image with a test-only tag and deploy the
	test app with authentication disabled to obtain its generated HTTPS FQDN.
3. Add the test app's exact HTTPS callback URI to the existing External ID app
	registration.
4. Redeploy only the test app in `observe` mode with the existing auth secret
	references and test identity's secret-level access.
5. Verify guest review, email/Google sign-in, session persistence, private
	report history, tokenized sharing, logout, account deletion, and health.
6. Run a final Azure `what-if`/resource comparison and remove the test app only
	after the user confirms the results are no longer needed.

### Pull Request Test Deployment

Internal pull requests that change application files run the existing PostgreSQL
backend test suite and frontend build, then build a PR-tagged image in ACR and
update only `resumeiqtest-app-bz2i7l`. The workflow posts or updates one sticky
PR comment with the stable generated test URL. Fork pull requests run tests but
never receive Azure credentials or deploy access.

The PR workflow uses a dedicated `resumeiq-pr-cicd` GitHub OIDC managed identity.
It receives `AcrPush` plus `Container Registry Tasks Contributor` on ACR and
Contributor only on the test Container App. The existing `resumeiq-cicd` identity
remains restricted to `main` branch production deployment.

### Acceptance Gate

Before test resources are created, the Azure `what-if` output must contain only
new `resumeiqtest-*` resources and two secret-scoped test-identity assignments.
It must not modify `resumeiq-app-cglvcn`, `tryresumeiq.com`,
`www.tryresumeiq.com`, or `resumeiq-prod-postgres-central-rs`.
