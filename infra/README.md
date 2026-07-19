# ResumeIQ Infrastructure

## Durable data platform

`postgres.platform.bicep` is the readable source for ResumeIQ's reusable
PostgreSQL and Key Vault deployment. It creates a dedicated data resource group
and then deploys the resource-group-scoped `postgres.bicep` module into it.

For the decisions, recovery steps, and verification lessons behind the deployed
production design, see [PostgreSQL cutover learnings](../docs/postgresql-cutover-learnings.md).

`arm/resumeiq-data-platform.json` is the generated ARM JSON artifact used by
the deployment runner. Generate it after changing either Bicep file:

```bash
./infra/build-arm-template.sh
```

The production names live in
`parameters/resumeiq-production-data.parameters.json`. That file deliberately
contains no passwords, principal IDs, or connection strings. A deployment
supplies those sensitive/runtime values separately.

| Name | Purpose |
| --- | --- |
| `resumeiq-rg` | Existing production application resources: Container App, OpenAI, and ACR. |
| `resumeiq-prod-data-rg` | Durable production data resources: PostgreSQL and Key Vault. |
| `resumeiq-prod-postgres-central-rs` | Globally unique Central US PostgreSQL Flexible Server for ResumeIQ production data. |
| `resumeiq-prod-kv-rs` | Globally unique Key Vault holding ResumeIQ production database secrets. |
| `resumeiq_app` | ResumeIQ's application database and least-privilege PostgreSQL role. |

`rs` is a stable owner qualifier required for Azure's globally unique server
and Key Vault names; it is not generated at deployment time. To deploy another
environment, copy the parameter file, choose descriptive and globally unique
server/Key Vault names, and pass the new file through `PARAMETERS_FILE`.

The resource-group location, Key Vault location, and PostgreSQL location are
separate parameters. This allows PostgreSQL to move regions without replacing a
purge-protected Key Vault. Production retains the existing East US 2 Key Vault
and runs PostgreSQL in Central US, where PostgreSQL 16 and `Standard_B1ms` are
available to this subscription.

Before any apply, run the non-destructive preflight:

```bash
DEPLOYMENT_MODE=what-if ./infra/deploy-postgres.sh
```

Applying creates billable resources and begins a clean PostgreSQL report store:

```bash
./infra/deploy-postgres.sh
```

The deployed production topology has been verified: the Container App reads the
`database-url` Key Vault secret, PostgreSQL migrations run at revision startup,
and a report survived a controlled restart of the active Container App revision.

## Hosted Authentication Activation

The Container App template supports hosted Microsoft Entra External ID sign-in,
but defaults to `authEnforcementMode=disabled`. It does not create an Entra
tenant or application registration.

After the customer tenant exists, create these secrets in `resumeiq-prod-kv-rs`:

| Secret | Value |
| --- | --- |
| `auth-client-secret` | Confidential-client secret from the Entra External ID application registration. |
| `auth-transaction-encryption-key` | A generated Fernet key used only to encrypt short-lived OIDC code-flow transactions in PostgreSQL. |

Then pass the authority, expected issuer, client ID, canonical callback URI,
Key Vault resource group/name, and versionless URLs for both secrets to
`infra/deploy-app.sh`. The template deploys a resource-group-scoped module that
grants the Container App identity `Key Vault Secrets User` only on these two
secrets. Run a safe `what-if` first, then deploy in `observe` mode before
switching to `required` after the announced private-report cutover.

When rotating a Key Vault-backed secret such as `auth-client-secret`, updating
the secret value alone may not refresh the running Container App revision.
After creating the new Key Vault secret version, force a fresh Container App
revision or restart path so the app resolves the latest secret value before
testing sign-in again. A no-op update like
`az containerapp update --resource-group <rg> --name <app> --set-env-vars FORCE_RESTART_TS=$(date +%s)`
is sufficient when you need an immediate refresh.

For the customer tenant, Google/email provider, Key Vault, ARM preview, and
observe-mode verification steps, see [Entra External ID activation guide](../docs/entra-external-id-activation.md).

## Temporary Test Container

The test environment creates only `resumeiq-test-app` in the existing
`resumeiq-env-cglvcn` Container Apps environment. It reuses the existing ACR,
Azure OpenAI, Key Vault, log workspace, managed identity, and database secret,
as explicitly selected by the operator. It never binds `tryresumeiq.com`.

```bash
DEPLOYMENT_MODE=what-if ./infra/deploy-test-app.sh bootstrap
./infra/deploy-test-app.sh bootstrap
./infra/configure-test-auth-callback.sh
DEPLOYMENT_MODE=what-if ./infra/deploy-test-app.sh observe
./infra/deploy-test-app.sh observe
```

Use `BUILD_IMAGE=false` to reuse a test image that a prior bootstrap already
pushed to ACR.

The test app therefore uses the same database and credentials as production.
Do not use it for destructive or untrusted PR testing. Remove the test app and
its callback URI when testing is complete.

After `resumeiq-test-app` is healthy, remove the obsolete random-named test
stack without touching production resources:

```bash
./infra/cleanup-legacy-test-stack.sh
```