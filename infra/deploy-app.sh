#!/usr/bin/env bash
# Deploy the ResumeIQ app (React SPA + FastAPI, one image) to Azure Container Apps,
# reusing the existing Azure OpenAI resource. Run from the repo root after `az login`.
#
#   ./infra/deploy-app.sh
#
# Override defaults with env vars, e.g.:
#   RG=my-rg LOCATION=westus ACR_NAME=myacr ./infra/deploy-app.sh
set -euo pipefail

RG="${RG:-resumeiq-rg}"
LOCATION="${LOCATION:-eastus}"
IMAGE="${IMAGE:-resumeiq:latest}"
NAME_PREFIX="${NAME_PREFIX:-resumeiq}"
DATA_PARAMETERS_FILE="${PARAMETERS_FILE:-infra/parameters/resumeiq-production-data.parameters.json}"
AUTH_ENFORCEMENT_MODE="${AUTH_ENFORCEMENT_MODE:-}"
AUTH_AUTHORITY="${AUTH_AUTHORITY:-}"
AUTH_EXPECTED_ISSUER="${AUTH_EXPECTED_ISSUER:-}"
AUTH_CLIENT_ID="${AUTH_CLIENT_ID:-}"
AUTH_REDIRECT_URI="${AUTH_REDIRECT_URI:-}"
AUTH_KEYVAULT_RESOURCE_GROUP="${AUTH_KEYVAULT_RESOURCE_GROUP:-}"
AUTH_KEYVAULT_NAME="${AUTH_KEYVAULT_NAME:-}"
AUTH_CLIENT_SECRET_KEYVAULT_URL="${AUTH_CLIENT_SECRET_KEYVAULT_URL:-}"
AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL="${AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL:-}"

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

# Ensure the resource providers a Bicep deploy needs are registered (ARM does not auto-register).
for p in Microsoft.App Microsoft.OperationalInsights Microsoft.ContainerRegistry Microsoft.KeyVault; do
  if [ "$(az provider show -n "$p" --query registrationState -o tsv 2>/dev/null)" != "Registered" ]; then
    echo "Registering provider $p (one-time)..."
    az provider register -n "$p" --wait -o none
  fi
done

SUB="$(az account show --query id -o tsv)"
ACR_NAME="${ACR_NAME:-resumeiqacr$(printf '%s' "$SUB" | tr -d '-' | cut -c1-12)}"

echo "Subscription:    $SUB"
echo "Resource group:  $RG ($LOCATION)"
echo "Container reg:    $ACR_NAME"

az group create -n "$RG" -l "$LOCATION" -o none

# 1) Ensure the container registry exists.
if ! az acr show -n "$ACR_NAME" -g "$RG" >/dev/null 2>&1; then
  echo "Creating ACR $ACR_NAME (Basic)..."
  az acr create -n "$ACR_NAME" -g "$RG" --sku Basic -o none
fi

# 2) Build the combined image in the cloud (ACR Tasks — no local Docker needed) and push it.
echo "Building image in ACR (this can take a few minutes)..."
az acr build --registry "$ACR_NAME" -t "$IMAGE" -f Dockerfile . -o none

# 3) Find the EXISTING Azure OpenAI account + deployment in this resource group.
OPENAI_NAME="$(az cognitiveservices account list -g "$RG" --query "[?kind=='OpenAI'].name | [0]" -o tsv)"
if [ -z "$OPENAI_NAME" ]; then
  echo "No Azure OpenAI account found in $RG. Provision it first with ./infra/deploy.sh" >&2
  exit 1
fi
OPENAI_DEPLOYMENT="${OPENAI_DEPLOYMENT:-$(az cognitiveservices account deployment list -g "$RG" -n "$OPENAI_NAME" --query "[0].name" -o tsv)}"
echo "OpenAI:          $OPENAI_NAME (deployment: $OPENAI_DEPLOYMENT)"

# 4) Keep the current database mode. After deploy-postgres.sh succeeds, the
# app's existing DATABASE_URL secret reference selects the named Key Vault URL.
DATABASE_SECRET_KEYVAULT_URL="${DATABASE_SECRET_KEYVAULT_URL:-}"
APP_NAME="$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv 2>/dev/null || true)"
if [ -z "$DATABASE_SECRET_KEYVAULT_URL" ] && [ -n "$APP_NAME" ]; then
  CURRENT_DATABASE_SECRET="$(az containerapp show -g "$RG" -n "$APP_NAME" --query "properties.template.containers[0].env[?name=='DATABASE_URL'].secretRef | [0]" -o tsv 2>/dev/null || true)"
  if [ "$CURRENT_DATABASE_SECRET" = "database-url" ]; then
    if [ ! -f "$DATA_PARAMETERS_FILE" ]; then
      echo "Database parameters file not found: $DATA_PARAMETERS_FILE. Set DATABASE_SECRET_KEYVAULT_URL explicitly." >&2
      exit 1
    fi
    KEY_VAULT_NAME="$(python3 - "$DATA_PARAMETERS_FILE" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as file:
    print(json.load(file)["parameters"]["keyVaultName"]["value"])
PY
)"
    DATABASE_SECRET_KEYVAULT_URL="https://${KEY_VAULT_NAME}.vault.azure.net/secrets/database-url"
  fi
fi

# Preserve hosted-authentication settings across full Bicep deployments unless
# the caller explicitly overrides them. Image-only CI deployments already leave
# this configuration untouched.
if [ -n "$APP_NAME" ]; then
  current_auth_env() {
    local name="$1"
    az containerapp show -g "$RG" -n "$APP_NAME" --query "properties.template.containers[0].env[?name=='${name}'].value | [0]" -o tsv 2>/dev/null || true
  }
  current_auth_secret_url() {
    local name="$1"
    az containerapp show -g "$RG" -n "$APP_NAME" --query "properties.configuration.secrets[?name=='${name}'].keyVaultUrl | [0]" -o tsv 2>/dev/null || true
  }
  AUTH_ENFORCEMENT_MODE="${AUTH_ENFORCEMENT_MODE:-$(current_auth_env AUTH_ENFORCEMENT_MODE)}"
  AUTH_AUTHORITY="${AUTH_AUTHORITY:-$(current_auth_env AUTH_AUTHORITY)}"
  AUTH_EXPECTED_ISSUER="${AUTH_EXPECTED_ISSUER:-$(current_auth_env AUTH_EXPECTED_ISSUER)}"
  AUTH_CLIENT_ID="${AUTH_CLIENT_ID:-$(current_auth_env AUTH_CLIENT_ID)}"
  AUTH_REDIRECT_URI="${AUTH_REDIRECT_URI:-$(current_auth_env AUTH_REDIRECT_URI)}"
  AUTH_CLIENT_SECRET_KEYVAULT_URL="${AUTH_CLIENT_SECRET_KEYVAULT_URL:-$(current_auth_secret_url auth-client-secret)}"
  AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL="${AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL:-$(current_auth_secret_url auth-transaction-encryption-key)}"
fi
AUTH_ENFORCEMENT_MODE="${AUTH_ENFORCEMENT_MODE:-disabled}"

if [[ "$AUTH_ENFORCEMENT_MODE" != "disabled" && "$AUTH_ENFORCEMENT_MODE" != "observe" && "$AUTH_ENFORCEMENT_MODE" != "required" ]]; then
  echo "AUTH_ENFORCEMENT_MODE must be disabled, observe, or required." >&2
  exit 1
fi

AUTH_CONFIG_VALUES=(
  "$AUTH_AUTHORITY"
  "$AUTH_EXPECTED_ISSUER"
  "$AUTH_CLIENT_ID"
  "$AUTH_REDIRECT_URI"
  "$AUTH_CLIENT_SECRET_KEYVAULT_URL"
  "$AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL"
)
AUTH_CONFIGURED=true
AUTH_CONFIG_VALUE_COUNT=0
for value in "${AUTH_CONFIG_VALUES[@]}"; do
  if [ -n "$value" ]; then
    AUTH_CONFIG_VALUE_COUNT=$((AUTH_CONFIG_VALUE_COUNT + 1))
  else
    AUTH_CONFIGURED=false
  fi
done

if [[ "$AUTH_CONFIG_VALUE_COUNT" -gt 0 && "$AUTH_CONFIGURED" == false ]]; then
  echo "Hosted authentication settings are incomplete. Supply all Entra values and both Key Vault secret URLs together." >&2
  exit 1
fi

if [[ "$AUTH_ENFORCEMENT_MODE" == "required" && "$AUTH_CONFIGURED" != true ]]; then
  echo "AUTH_ENFORCEMENT_MODE=required needs complete Entra settings and both Key Vault secret URLs." >&2
  exit 1
fi

if [[ "$AUTH_CONFIGURED" == false && "$AUTH_ENFORCEMENT_MODE" == "observe" ]]; then
  echo "AUTH_ENFORCEMENT_MODE=observe needs complete Entra settings and both Key Vault secret URLs." >&2
  exit 1
fi

if [[ "$AUTH_CONFIGURED" == true ]]; then
  if [ -z "$AUTH_KEYVAULT_RESOURCE_GROUP" ] || [ -z "$AUTH_KEYVAULT_NAME" ]; then
    if [ ! -f "$DATA_PARAMETERS_FILE" ]; then
      echo "Authentication Key Vault parameters are missing. Set AUTH_KEYVAULT_RESOURCE_GROUP and AUTH_KEYVAULT_NAME explicitly." >&2
      exit 1
    fi
    AUTH_KEYVAULT_RESOURCE_GROUP="${AUTH_KEYVAULT_RESOURCE_GROUP:-$(python3 - "$DATA_PARAMETERS_FILE" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as file:
    print(json.load(file)["parameters"]["dataResourceGroupName"]["value"])
PY
)}"
    AUTH_KEYVAULT_NAME="${AUTH_KEYVAULT_NAME:-$(python3 - "$DATA_PARAMETERS_FILE" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as file:
    print(json.load(file)["parameters"]["keyVaultName"]["value"])
PY
)}"
  fi
fi

# 5) Deploy the Container App, identity, and role assignments.
echo "Deploying Container App..."
OUTPUTS="$(az deployment group create \
  -g "$RG" \
  -f infra/app.bicep \
  -p acrName="$ACR_NAME" imageName="$IMAGE" \
     openAiAccountName="$OPENAI_NAME" openAiDeploymentName="$OPENAI_DEPLOYMENT" \
      databaseSecretKeyVaultUrl="$DATABASE_SECRET_KEYVAULT_URL" \
      authEnforcementMode="$AUTH_ENFORCEMENT_MODE" \
      authAuthority="$AUTH_AUTHORITY" authExpectedIssuer="$AUTH_EXPECTED_ISSUER" \
      authClientId="$AUTH_CLIENT_ID" authRedirectUri="$AUTH_REDIRECT_URI" \
      authKeyVaultResourceGroup="$AUTH_KEYVAULT_RESOURCE_GROUP" authKeyVaultName="$AUTH_KEYVAULT_NAME" \
      authClientSecretKeyVaultUrl="$AUTH_CLIENT_SECRET_KEYVAULT_URL" \
      authTransactionEncryptionKeyKeyVaultUrl="$AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL" \
     location="$LOCATION" \
  --query properties.outputs -o json)"

APP_URL="$(printf '%s' "$OUTPUTS" | python3 -c 'import sys,json;print(json.load(sys.stdin)["appUrl"]["value"])')"

echo ""
echo "✅ Deployed. ResumeIQ is live at:"
echo "   $APP_URL"
echo ""
./infra/rebind-domains.sh
echo "Re-run this script anytime to ship new changes (it rebuilds + updates the app)."
