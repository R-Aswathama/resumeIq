#!/usr/bin/env bash
set -euo pipefail

# One-time durable database cutover for ResumeIQ.
#
# 1. Provision PostgreSQL Flexible Server + Key Vault.
# 2. Temporarily allow only this deployer's public IP to bootstrap the limited
#    app role. The firewall rule is removed on every exit path.
# 3. Switch Container Apps to the Key Vault-backed PostgreSQL connection string.
#
# Existing production SQLite reports are ephemeral and cannot be migrated from
# the running Container Apps replica. This starts the durable report store clean.

APP_RESOURCE_GROUP="${APP_RESOURCE_GROUP:-resumeiq-rg}"
APP_LOCATION="${APP_LOCATION:-eastus}"
NAME_PREFIX="${NAME_PREFIX:-resumeiq}"
IMAGE="${IMAGE:-resumeiq:latest}"
ADMIN_LOGIN="${POSTGRES_ADMIN_LOGIN:-resumeiqadmin}"
DATA_PARAMETERS_FILE="${PARAMETERS_FILE:-infra/parameters/resumeiq-production-data.parameters.json}"
ARM_TEMPLATE="${ARM_TEMPLATE:-infra/arm/resumeiq-data-platform.json}"
DEPLOYMENT_MODE="${DEPLOYMENT_MODE:-apply}"
REBIND_CUSTOM_DOMAINS="${REBIND_CUSTOM_DOMAINS:-true}"
CANONICAL_DOMAIN="${CANONICAL_DOMAIN:-tryresumeiq.com}"

command -v az >/dev/null || { echo "Azure CLI (az) not found." >&2; exit 1; }
command -v curl >/dev/null || { echo "curl not found." >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 not found." >&2; exit 1; }

if [ ! -f "$DATA_PARAMETERS_FILE" ]; then
  echo "Data-platform parameters file not found: $DATA_PARAMETERS_FILE" >&2
  exit 1
fi
if [ ! -f "$ARM_TEMPLATE" ]; then
  echo "ARM template not found: $ARM_TEMPLATE. Run ./infra/build-arm-template.sh first." >&2
  exit 1
fi
if [ "$DEPLOYMENT_MODE" != "apply" ] && [ "$DEPLOYMENT_MODE" != "what-if" ]; then
  echo "DEPLOYMENT_MODE must be apply or what-if." >&2
  exit 1
fi

parameter_value() {
  local parameter_name="$1"
  python3 - "$DATA_PARAMETERS_FILE" "$parameter_name" <<'PY'
import json
import sys

parameters_file, parameter_name = sys.argv[1:]
with open(parameters_file, encoding="utf-8") as file:
    document = json.load(file)

try:
    value = document["parameters"][parameter_name]["value"]
except KeyError as error:
    raise SystemExit(f"Missing {parameter_name!r} in {parameters_file}") from error

if not isinstance(value, str) or not value:
    raise SystemExit(f"{parameter_name!r} must be a non-empty string in {parameters_file}")

print(value)
PY
}

WORKLOAD_NAME="$(parameter_value workloadName)"
ENVIRONMENT_NAME="$(parameter_value environmentName)"
DATA_RESOURCE_GROUP="$(parameter_value dataResourceGroupName)"
DATA_LOCATION="$(parameter_value dataLocation)"
KEY_VAULT_LOCATION="$(parameter_value keyVaultLocation)"
POSTGRES_LOCATION="$(parameter_value postgresLocation)"
KEY_VAULT_NAME="$(parameter_value keyVaultName)"
POSTGRES_SERVER_NAME="$(parameter_value postgresServerName)"
DATABASE_NAME="$(parameter_value databaseName)"
APP_DATABASE_ROLE="$(parameter_value appDatabaseRole)"
DEPLOYMENT_NAME="${DEPLOYMENT_NAME:-${WORKLOAD_NAME}-${ENVIRONMENT_NAME}-data-platform}"

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

for provider in Microsoft.App Microsoft.ContainerRegistry Microsoft.DBforPostgreSQL Microsoft.KeyVault; do
  if [ "$(az provider show -n "$provider" --query registrationState -o tsv 2>/dev/null)" != "Registered" ]; then
    echo "Registering provider $provider (one-time)..."
    az provider register -n "$provider" --wait -o none
  fi
done

SUB="$(az account show --query id -o tsv)"
ACR_NAME="${ACR_NAME:-$(az acr list -g "$APP_RESOURCE_GROUP" --query "[?starts_with(name, '${NAME_PREFIX}acr')].name | [0]" -o tsv)}"
APP_NAME="${APP_NAME:-$(az containerapp list -g "$APP_RESOURCE_GROUP" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)}"
APP_IDENTITY_NAME="${APP_IDENTITY_NAME:-$(az identity list -g "$APP_RESOURCE_GROUP" --query "[?starts_with(name, '${NAME_PREFIX}-id-')].name | [0]" -o tsv)}"
DEPLOYER_PRINCIPAL_ID="$(az ad signed-in-user show --query id -o tsv)"
APP_MANAGED_IDENTITY_PRINCIPAL_ID="${APP_MANAGED_IDENTITY_PRINCIPAL_ID:-$(az identity show -g "$APP_RESOURCE_GROUP" -n "$APP_IDENTITY_NAME" --query principalId -o tsv)}"

if [ -z "$ACR_NAME" ] || [ -z "$APP_NAME" ] || [ -z "$APP_IDENTITY_NAME" ] || [ -z "$APP_MANAGED_IDENTITY_PRINCIPAL_ID" ] || [ -z "$DEPLOYER_PRINCIPAL_ID" ]; then
  echo "Could not resolve the existing Container App, ACR, app identity, identity principal ID, or signed-in user." >&2
  exit 1
fi

generate_password() {
  python3 -c 'import secrets; print(secrets.token_urlsafe(32))'
}

verify_postgres_region() {
  local capabilities

  capabilities="$(az postgres flexible-server list-skus --location "$POSTGRES_LOCATION" -o json)"
  POSTGRES_CAPABILITIES="$capabilities" POSTGRES_LOCATION="$POSTGRES_LOCATION" python3 -c '
import json
import os

capability = json.loads(os.environ["POSTGRES_CAPABILITIES"])[0]
location = os.environ["POSTGRES_LOCATION"]
reason = capability.get("reason")
if reason:
    raise SystemExit(f"PostgreSQL is unavailable in {location}: {reason}")

versions = {version.get("name") for version in capability.get("supportedServerVersions", [])}
if "16" not in versions:
    raise SystemExit(f"PostgreSQL 16 is unavailable in {location}.")

burstable = next(
    (edition for edition in capability.get("supportedServerEditions", []) if edition.get("name") == "Burstable"),
    {},
)
skus = {sku.get("name") for sku in burstable.get("supportedServerSkus", [])}
if "Standard_B1ms" not in skus:
    raise SystemExit(f"Standard_B1ms is unavailable in {location}.")
'
  echo "Verified PostgreSQL 16 / Standard_B1ms availability in $POSTGRES_LOCATION."
}

verify_server_name_location() {
  local existing_location

  if ! az postgres flexible-server show -g "$DATA_RESOURCE_GROUP" -n "$POSTGRES_SERVER_NAME" >/dev/null 2>&1; then
    return
  fi

  existing_location="$(az postgres flexible-server show -g "$DATA_RESOURCE_GROUP" -n "$POSTGRES_SERVER_NAME" --query location -o tsv)"
  if [ "$existing_location" != "$POSTGRES_LOCATION" ]; then
    echo "PostgreSQL server name $POSTGRES_SERVER_NAME is already reserved in $existing_location, but this deployment targets $POSTGRES_LOCATION. Choose a new descriptive server name in $DATA_PARAMETERS_FILE." >&2
    exit 1
  fi
}

verify_health_endpoint() {
  local endpoint="$1"
  local health

  # Retry only while the endpoint is unavailable; this waits for actual app
  # readiness rather than relying on an arbitrary delay.
  health="$(curl --fail --silent --show-error \
    --connect-timeout 5 --max-time 15 \
    --retry 24 --retry-all-errors --retry-delay 5 \
    "$endpoint")"
  HEALTH_RESPONSE="$health" python3 -c '
import json
import os

health = json.loads(os.environ["HEALTH_RESPONSE"])
assert health.get("status") == "ok", health
assert health.get("llm_provider") == "azure_openai", health
assert health.get("azure_openai", {}).get("auth_mode") == "entra_id", health
'
  echo "Verified healthy keyless Azure OpenAI app at $endpoint"
}

verify_latest_revision() {
  local latest_revision
  local ready_revision
  local app_fqdn

  latest_revision="$(az containerapp show -g "$APP_RESOURCE_GROUP" -n "$APP_NAME" --query properties.latestRevisionName -o tsv)"
  ready_revision="$(az containerapp show -g "$APP_RESOURCE_GROUP" -n "$APP_NAME" --query properties.latestReadyRevisionName -o tsv)"
  app_fqdn="$(az containerapp show -g "$APP_RESOURCE_GROUP" -n "$APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"

  if [ -z "$latest_revision" ] || [ "$latest_revision" != "$ready_revision" ]; then
    echo "The newest Container App revision is not ready: latest=${latest_revision:-missing}, ready=${ready_revision:-missing}." >&2
    return 1
  fi
  if [ -z "$app_fqdn" ]; then
    echo "Container App ingress FQDN is unavailable." >&2
    return 1
  fi

  verify_health_endpoint "https://${app_fqdn}/api/health"
}

verify_postgres_region
verify_server_name_location

if az keyvault secret show --vault-name "$KEY_VAULT_NAME" --name postgres-admin-password --query value -o tsv >/dev/null 2>&1; then
  POSTGRES_ADMIN_PASSWORD="${POSTGRES_ADMIN_PASSWORD:-$(az keyvault secret show --vault-name "$KEY_VAULT_NAME" --name postgres-admin-password --query value -o tsv)}"
  POSTGRES_APP_PASSWORD="${POSTGRES_APP_PASSWORD:-$(az keyvault secret show --vault-name "$KEY_VAULT_NAME" --name postgres-app-password --query value -o tsv)}"
else
  POSTGRES_ADMIN_PASSWORD="${POSTGRES_ADMIN_PASSWORD:-$(generate_password)}"
  POSTGRES_APP_PASSWORD="${POSTGRES_APP_PASSWORD:-$(generate_password)}"
fi

if [ "$DEPLOYMENT_MODE" = "what-if" ]; then
  echo "Running non-destructive what-if for $DEPLOYMENT_NAME..."
  az deployment sub what-if \
    --name "$DEPLOYMENT_NAME" \
    --location "$DATA_LOCATION" \
    --template-file "$ARM_TEMPLATE" \
    --parameters "@$DATA_PARAMETERS_FILE" \
      appManagedIdentityPrincipalId="$APP_MANAGED_IDENTITY_PRINCIPAL_ID" \
      deployerPrincipalId="$DEPLOYER_PRINCIPAL_ID" \
      postgresAdminPassword="$POSTGRES_ADMIN_PASSWORD" \
      postgresAppPassword="$POSTGRES_APP_PASSWORD"
  exit 0
fi

echo "Building production image in ACR..."
az acr build --registry "$ACR_NAME" -t "$IMAGE" -f Dockerfile . -o none

echo "Provisioning Key Vault in $KEY_VAULT_LOCATION and PostgreSQL in $POSTGRES_LOCATION within $DATA_RESOURCE_GROUP..."
OUTPUTS="$(az deployment sub create \
  --name "$DEPLOYMENT_NAME" \
  --location "$DATA_LOCATION" \
  --template-file "$ARM_TEMPLATE" \
  --parameters "@$DATA_PARAMETERS_FILE" \
     appManagedIdentityPrincipalId="$APP_MANAGED_IDENTITY_PRINCIPAL_ID" \
     deployerPrincipalId="$DEPLOYER_PRINCIPAL_ID" \
     postgresAdminPassword="$POSTGRES_ADMIN_PASSWORD" postgresAppPassword="$POSTGRES_APP_PASSWORD" \
  --query properties.outputs -o json)"

DATABASE_SECRET_KEYVAULT_URL="$(printf '%s' "$OUTPUTS" | python3 -c 'import json,sys; print(json.load(sys.stdin)["databaseSecretKeyVaultUrl"]["value"])')"
POSTGRES_FQDN="$(printf '%s' "$OUTPUTS" | python3 -c 'import json,sys; print(json.load(sys.stdin)["postgresFqdn"]["value"])')"

BOOTSTRAP_IP="$(curl -fsS https://api.ipify.org)"
BOOTSTRAP_RULE="ResumeIQBootstrap"
cleanup_firewall() {
  az postgres flexible-server firewall-rule delete -g "$DATA_RESOURCE_GROUP" -n "$POSTGRES_SERVER_NAME" --rule-name "$BOOTSTRAP_RULE" --yes -o none 2>/dev/null || true
}
trap cleanup_firewall EXIT

echo "Temporarily allowing this deployer IP to bootstrap the limited database role..."
az postgres flexible-server firewall-rule create \
  -g "$DATA_RESOURCE_GROUP" -n "$POSTGRES_SERVER_NAME" --rule-name "$BOOTSTRAP_RULE" \
  --start-ip-address "$BOOTSTRAP_IP" --end-ip-address "$BOOTSTRAP_IP" -o none

POSTGRES_ADMIN_URL="postgresql://${ADMIN_LOGIN}:${POSTGRES_ADMIN_PASSWORD}@${POSTGRES_FQDN}:5432/postgres?sslmode=require"
echo "Bootstrapping the limited PostgreSQL application role..."
POSTGRES_ADMIN_URL="$POSTGRES_ADMIN_URL" \
POSTGRES_APP_PASSWORD="$POSTGRES_APP_PASSWORD" \
POSTGRES_APP_ROLE="$APP_DATABASE_ROLE" \
POSTGRES_DATABASE="$DATABASE_NAME" \
PYTHONPATH=backend backend/.venv/bin/python -m app.bootstrap_postgres

OPENAI_NAME="$(az cognitiveservices account list -g "$APP_RESOURCE_GROUP" --query "[?kind=='OpenAI'].name | [0]" -o tsv)"
OPENAI_DEPLOYMENT="${OPENAI_DEPLOYMENT:-$(az cognitiveservices account deployment list -g "$APP_RESOURCE_GROUP" -n "$OPENAI_NAME" --query "[0].name" -o tsv)}"

echo "Switching the Container App to the Key Vault-backed PostgreSQL connection..."
az deployment group create \
  -g "$APP_RESOURCE_GROUP" \
  -f infra/app.bicep \
  -p acrName="$ACR_NAME" imageName="$IMAGE" \
     openAiAccountName="$OPENAI_NAME" openAiDeploymentName="$OPENAI_DEPLOYMENT" \
     databaseSecretKeyVaultUrl="$DATABASE_SECRET_KEYVAULT_URL" location="$APP_LOCATION" \
  -o none

verify_latest_revision

cleanup_firewall
trap - EXIT
if [ "$REBIND_CUSTOM_DOMAINS" = "true" ]; then
  RG="$APP_RESOURCE_GROUP" APP_NAME="$APP_NAME" ./infra/rebind-domains.sh
  verify_health_endpoint "https://${CANONICAL_DOMAIN}/api/health"
fi

echo "PostgreSQL cutover is healthy. Create a fresh report, roll a new revision, and confirm the same link still resolves before sharing it."