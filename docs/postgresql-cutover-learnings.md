# PostgreSQL Cutover Learnings

This document captures what ResumeIQ learned while moving production report
storage from SQLite on Azure Container Apps to Azure Database for PostgreSQL.
It is a learning record, not the deployment runbook. For the current operating
configuration, see [the Azure deployment plan](../.azure/deployment-plan.md) and
[the infrastructure guide](../infra/README.md).

## The Core Lesson

Putting the React frontend and FastAPI API in one Container App is a sensible
MVP architecture. Putting durable application data on that container's local
disk is not.

Container Apps can replace a revision during a deployment, restart, platform
maintenance event, or scale action. A local SQLite file disappears with that
container. The correct persistence boundary is an external database.

```mermaid
flowchart LR
    Browser --> App[ResumeIQ Container App]
    App --> API[FastAPI API and React SPA]
    API --> KV[Azure Key Vault]
    KV --> PG[Azure Database for PostgreSQL]
    API --> AOAI[Azure OpenAI through managed identity]
```

SQLite remains useful for zero-setup local development. PostgreSQL is the
production source of truth for reports and future user-owned data.

## Final Production Design

| Concern | Decision | Reason |
| --- | --- | --- |
| App hosting | One Azure Container App | One deployment, same-origin API, and a simple MVP boundary. |
| Durable storage | PostgreSQL 16 Flexible Server | Supports concurrent writes, reliable transactions, migrations, and persistent report links. |
| PostgreSQL region | Central US | The subscription was offer-restricted in East US and East US 2. Central US exposed PostgreSQL 16 and `Standard_B1ms`. |
| Secrets | Azure Key Vault in East US 2 | Passwords and the connection URL stay out of source, images, and command history. |
| App-to-Key-Vault access | User-assigned managed identity | The app has `Key Vault Secrets User` only on the `database-url` secret. |
| Schema changes | Alembic plus PostgreSQL advisory lock | Migrations are versioned and concurrent revision startups cannot race. |
| Database role | `resumeiq_app` | A restricted role owns only the ResumeIQ database/schema so it can apply migrations. |
| Container scale | One replica for now | The rate limiter is still in-memory. PostgreSQL itself is ready for multiple replicas once rate limiting is shared. |

## What Failed and Why

### SQLite on Azure Files

The original shared-volume approach failed with:

```text
sqlite3.OperationalError: database is locked
```

SQLite depends on POSIX-style byte-range locking. Azure Files uses SMB/CIFS
semantics that do not provide the locking behavior SQLite needs. Moving SQLite
to container-local disk avoided that immediate startup failure, but made reports
ephemeral across revisions. It was an interim workaround, not a durable design.

**Learning:** Do not use SQLite on Azure Files for a Container Apps production
database. Do not treat container-local disk as durable storage.

### Region Availability Is Subscription-Specific

The first PostgreSQL deployment targeted East US 2 and failed with:

```text
LocationIsOfferRestricted
```

Generic Azure service availability and a provider being registered do not prove
that a specific subscription can create a particular SKU in a region. Azure's
PostgreSQL capability response was the useful source of truth: it showed the
offer restriction in East US 2 and exposed PostgreSQL 16 plus `Standard_B1ms` in
Central US.

**Learning:** Before applying infrastructure, query the actual subscription and
region capability for the exact service, version, and SKU. A generic quota API
can be incomplete or return `BadRequest` for PostgreSQL.

### Partial ARM Deployments Need Recovery Planning

The initial deployment created the data resource group and the purge-protected
Key Vault before PostgreSQL failed. Purge protection meant that deleting and
recreating the vault would be the wrong recovery response.

The recovery design separated three locations:

- Resource-group/deployment metadata location
- Key Vault location
- PostgreSQL location

That allowed the existing Key Vault to remain in East US 2 while PostgreSQL was
deployed in Central US. The Central US server name includes its region:
`resumeiq-prod-postgres-central-rs`.

**Learning:** Treat resource locations as independent when the platform permits
it. Use meaningful names that include a stable environment and, when useful, a
region. Do not rely on generated subscription suffixes as the only identity.

### Full Container App IaC Deployments Can Reset Domains

A full `infra/app.bicep` deployment replaced ingress configuration and removed
the custom-domain bindings, even though normal image-only CI updates preserve
them.

The idempotent [domain rebind script](../infra/rebind-domains.sh) restores the
apex and `www` bindings and verifies that both end in `SniEnabled`.

**Learning:** Either declare every desired ingress setting in IaC or run an
idempotent reconciliation step after a full deployment. Verify the live binding
state; do not assume certificates survived.

### Client Wait Failures Are Not Always Deployment Failures

The CLI wait for the Container App ARM deployment was cancelled, but Azure had
already completed the resource-group deployment. The new revision was healthy,
had applied the Alembic migration, and used the Key Vault secret.

**Learning:** When a local command stops unexpectedly, inspect the authoritative
Azure state before retrying:

```bash
az deployment group list -g resumeiq-rg -o table
az containerapp revision list -g resumeiq-rg -n resumeiq-app-cglvcn -o table
az containerapp logs show -g resumeiq-rg -n resumeiq-app-cglvcn --tail 100
```

Avoid blindly replaying a deployment that may already have succeeded.

## Security Practices That Held Up

- Database credentials were generated at deploy time and stored in Key Vault.
- The Container App receives a Key Vault-backed `database-url` secret, not a
  literal connection string in Bicep or an image environment file.
- The database URL requires TLS with `sslmode=require`.
- The application role is explicitly reset to no-superuser, no-createdb,
  no-createrole, no-replication, no-bypass-RLS, and login only.
- The temporary developer-IP firewall rule used during role bootstrap was
  removed after bootstrap.
- The application continues to use managed identity for Azure OpenAI; no OpenAI
  API key was introduced for this cutover.
- Production checks used synthetic, non-personal resumes rather than a real
  candidate resume.

## Validation That Matters

Template compilation alone is insufficient. The cutover was validated at four
levels.

### 1. Local code and schema

```bash
cd backend
PYTHONPATH=. .venv/bin/python -m pytest -q

DATABASE_URL='postgresql+psycopg2://<local-app-role>:<password>@localhost:5432/<database>?sslmode=disable' \
  LLM_PROVIDER=mock PYTHONPATH=. .venv/bin/python -m pytest -q
```

The backend suite passed against both SQLite and the limited local PostgreSQL
application role. The frontend production build also passed.

### 2. IaC and ARM validation

```bash
./infra/build-arm-template.sh
DEPLOYMENT_MODE=what-if ./infra/deploy-postgres.sh
```

The deployment runner checks the requested PostgreSQL version and SKU before
building an image. The ARM `what-if` is the final non-destructive check of the
actual subscription, names, RBAC, and resource graph.

### 3. Service health after cutover

```bash
curl -fsS https://tryresumeiq.com/api/health

az containerapp show -g resumeiq-rg -n resumeiq-app-cglvcn \
  --query '{latest:properties.latestRevisionName,ready:properties.latestReadyRevisionName}'
```

Check that the latest revision equals the ready revision, the health response is
`ok`, and Azure OpenAI remains in `entra_id` mode.

### 4. Persistence, not just startup

The decisive test is behavioral:

1. Create a synthetic report through the canonical production domain.
2. Retrieve the report by ID.
3. Restart the active revision and retrieve it again.
4. Roll a new revision and retrieve it from that revision again.

ResumeIQ passed all four checks. This proves the report is in PostgreSQL rather
than on a specific container's filesystem.

## Repeatable Deployment Checklist

1. Keep Bicep readable and use it as the source of truth.
2. Regenerate the checked-in ARM JSON after Bicep changes.
3. Put environment names, locations, and resource names in a non-secret
   parameters file.
4. Pass passwords, principal IDs, and connection strings only at runtime.
5. Check the exact PostgreSQL region/version/SKU capability before apply.
6. Run ARM validation and `what-if` before creating resources.
7. Use a temporary, narrowly scoped firewall rule only for bootstrap work and
   verify its removal afterward.
8. Verify revision health, Key Vault secret references, managed TLS bindings,
   and canonical-domain behavior after deployment.
9. Prove data persistence across a restart and a new revision.
10. Commit the final IaC and deployment record so `main` matches production.

## What Comes Next

The durable database is the foundation for the next privacy milestone:
[user accounts, authentication, and authorization](https://github.com/R-Aswathama/resumeIq/issues/2).

That work should make reports private by default, attach ownership to every
record, enforce authorization in backend queries, and replace bearer-style
report access with explicit, revocable sharing controls.