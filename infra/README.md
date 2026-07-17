# ResumeIQ Infrastructure

## Durable data platform

`postgres.platform.bicep` is the readable source for ResumeIQ's reusable
PostgreSQL and Key Vault deployment. It creates a dedicated data resource group
and then deploys the resource-group-scoped `postgres.bicep` module into it.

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