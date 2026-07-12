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

RG="${RG:-resumeiq-rg}"
APP_LOCATION="${APP_LOCATION:-eastus}"
POSTGRES_LOCATION="${POSTGRES_LOCATION:-eastus2}"
NAME_PREFIX="${NAME_PREFIX:-resumeiq}"
IMAGE="${IMAGE:-resumeiq:latest}"
DATABASE_NAME="${DATABASE_NAME:-resumeiq}"
APP_DATABASE_ROLE="${APP_DATABASE_ROLE:-resumeiq_app}"
ADMIN_LOGIN="${POSTGRES_ADMIN_LOGIN:-resumeiqadmin}"

command -v az >/dev/null || { echo "Azure CLI (az) not found." >&2; exit 1; }
command -v curl >/dev/null || { echo "curl not found." >&2; exit 1; }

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
SUB_SUFFIX="$(printf '%s' "$SUB" | tr -d '-' | cut -c1-12)"
ACR_NAME="${ACR_NAME:-resumeiqacr${SUB_SUFFIX}}"
KEY_VAULT_NAME="${KEY_VAULT_NAME:-resumeiqkv${SUB_SUFFIX}}"
POSTGRES_SERVER_NAME="${POSTGRES_SERVER_NAME:-resumeiqpg${SUB_SUFFIX}}"
APP_NAME="${APP_NAME:-$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)}"
APP_IDENTITY_NAME="${APP_IDENTITY_NAME:-$(az identity list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-id-')].name | [0]" -o tsv)}"
DEPLOYER_PRINCIPAL_ID="$(az ad signed-in-user show --query id -o tsv)"

if [ -z "$APP_NAME" ] || [ -z "$APP_IDENTITY_NAME" ] || [ -z "$DEPLOYER_PRINCIPAL_ID" ]; then
  echo "Could not resolve the existing Container App, app identity, or signed-in user." >&2
  exit 1
fi

generate_password() {
  python3 -c 'import secrets; print(secrets.token_urlsafe(32))'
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

  latest_revision="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.latestRevisionName -o tsv)"
  ready_revision="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.latestReadyRevisionName -o tsv)"
  app_fqdn="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"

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

if az postgres flexible-server show -g "$RG" -n "$POSTGRES_SERVER_NAME" >/dev/null 2>&1; then
  POSTGRES_ADMIN_PASSWORD="${POSTGRES_ADMIN_PASSWORD:-$(az keyvault secret show --vault-name "$KEY_VAULT_NAME" --name postgres-admin-password --query value -o tsv)}"
  POSTGRES_APP_PASSWORD="${POSTGRES_APP_PASSWORD:-$(az keyvault secret show --vault-name "$KEY_VAULT_NAME" --name postgres-app-password --query value -o tsv)}"
else
  POSTGRES_ADMIN_PASSWORD="${POSTGRES_ADMIN_PASSWORD:-$(generate_password)}"
  POSTGRES_APP_PASSWORD="${POSTGRES_APP_PASSWORD:-$(generate_password)}"
fi

echo "Building production image in ACR..."
az acr build --registry "$ACR_NAME" -t "$IMAGE" -f Dockerfile . -o none

echo "Provisioning PostgreSQL and Key Vault foundation in $POSTGRES_LOCATION..."
OUTPUTS="$(az deployment group create \
  -g "$RG" \
  -f infra/postgres.bicep \
  -p location="$POSTGRES_LOCATION" appIdentityName="$APP_IDENTITY_NAME" \
     keyVaultName="$KEY_VAULT_NAME" postgresServerName="$POSTGRES_SERVER_NAME" \
     deployerPrincipalId="$DEPLOYER_PRINCIPAL_ID" \
     postgresAdminPassword="$POSTGRES_ADMIN_PASSWORD" postgresAppPassword="$POSTGRES_APP_PASSWORD" \
     databaseName="$DATABASE_NAME" appDatabaseRole="$APP_DATABASE_ROLE" \
  --query properties.outputs -o json)"

DATABASE_SECRET_KEYVAULT_URL="$(printf '%s' "$OUTPUTS" | python3 -c 'import json,sys; print(json.load(sys.stdin)["databaseSecretKeyVaultUrl"]["value"])')"
POSTGRES_FQDN="$(printf '%s' "$OUTPUTS" | python3 -c 'import json,sys; print(json.load(sys.stdin)["postgresFqdn"]["value"])')"

BOOTSTRAP_IP="$(curl -fsS https://api.ipify.org)"
BOOTSTRAP_RULE="ResumeIQBootstrap"
cleanup_firewall() {
  az postgres flexible-server firewall-rule delete -g "$RG" -n "$POSTGRES_SERVER_NAME" --rule-name "$BOOTSTRAP_RULE" --yes -o none 2>/dev/null || true
}
trap cleanup_firewall EXIT

echo "Temporarily allowing this deployer IP to bootstrap the limited database role..."
az postgres flexible-server firewall-rule create \
  -g "$RG" -n "$POSTGRES_SERVER_NAME" --rule-name "$BOOTSTRAP_RULE" \
  --start-ip-address "$BOOTSTRAP_IP" --end-ip-address "$BOOTSTRAP_IP" -o none

POSTGRES_ADMIN_URL="postgresql://${ADMIN_LOGIN}:${POSTGRES_ADMIN_PASSWORD}@${POSTGRES_FQDN}:5432/postgres?sslmode=require"
echo "Bootstrapping the limited PostgreSQL application role..."
POSTGRES_ADMIN_URL="$POSTGRES_ADMIN_URL" \
POSTGRES_APP_PASSWORD="$POSTGRES_APP_PASSWORD" \
POSTGRES_APP_ROLE="$APP_DATABASE_ROLE" \
POSTGRES_DATABASE="$DATABASE_NAME" \
PYTHONPATH=backend backend/.venv/bin/python -m app.bootstrap_postgres

OPENAI_NAME="$(az cognitiveservices account list -g "$RG" --query "[?kind=='OpenAI'].name | [0]" -o tsv)"
OPENAI_DEPLOYMENT="${OPENAI_DEPLOYMENT:-$(az cognitiveservices account deployment list -g "$RG" -n "$OPENAI_NAME" --query "[0].name" -o tsv)}"

echo "Switching the Container App to the Key Vault-backed PostgreSQL connection..."
az deployment group create \
  -g "$RG" \
  -f infra/app.bicep \
  -p acrName="$ACR_NAME" imageName="$IMAGE" \
     openAiAccountName="$OPENAI_NAME" openAiDeploymentName="$OPENAI_DEPLOYMENT" \
     databaseSecretKeyVaultUrl="$DATABASE_SECRET_KEYVAULT_URL" location="$APP_LOCATION" \
  -o none

verify_latest_revision

cleanup_firewall
trap - EXIT
./infra/rebind-domains.sh
verify_health_endpoint "https://tryresumeiq.com/api/health"

echo "PostgreSQL cutover is healthy. Create a fresh report, roll a new revision, and confirm the same link still resolves before sharing it."