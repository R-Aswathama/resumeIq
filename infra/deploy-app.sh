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
DEPLOYMENT_MODE="${DEPLOYMENT_MODE:-apply}"
BUILD_IMAGE="${BUILD_IMAGE:-true}"
BUILD_RENDERER_IMAGE="${BUILD_RENDERER_IMAGE:-true}"
RESUME_RENDERER_ENABLED="${RESUME_RENDERER_ENABLED:-}"
RESUME_RENDERER_IMAGE_NAME="${RESUME_RENDERER_IMAGE_NAME:-}"
RESUME_EDITOR_ENABLED="${RESUME_EDITOR_ENABLED:-}"
FLEXIBLE_RESUME_BUILDER_ENABLED="${FLEXIBLE_RESUME_BUILDER_ENABLED:-}"
RESUME_TEMPLATE_GALLERY_ENABLED="${RESUME_TEMPLATE_GALLERY_ENABLED:-}"
RESUME_STYLE_PANEL_ENABLED="${RESUME_STYLE_PANEL_ENABLED:-}"
COVER_LETTER_ENABLED="${COVER_LETTER_ENABLED:-}"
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

if [[ "$DEPLOYMENT_MODE" != "apply" && "$DEPLOYMENT_MODE" != "what-if" ]]; then
  echo "DEPLOYMENT_MODE must be apply or what-if." >&2
  exit 1
fi

for value in "$BUILD_IMAGE" "$BUILD_RENDERER_IMAGE"; do
  if [[ "$value" != "true" && "$value" != "false" ]]; then
    echo "BUILD_IMAGE and BUILD_RENDERER_IMAGE must be true or false." >&2
    exit 1
  fi
done

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

# Ensure the resource providers a Bicep deploy needs are registered (ARM does not auto-register).
for p in Microsoft.App Microsoft.OperationalInsights Microsoft.ContainerRegistry Microsoft.KeyVault; do
  if [ "$(az provider show -n "$p" --query registrationState -o tsv 2>/dev/null)" != "Registered" ]; then
    if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
      echo "Provider $p is not registered. Run an approved apply/setup before what-if." >&2
      exit 1
    fi
    echo "Registering provider $p (one-time)..."
    az provider register -n "$p" --wait -o none
  fi
done

SUB="$(az account show --query id -o tsv)"
ACR_NAME="${ACR_NAME:-resumeiqacr$(printf '%s' "$SUB" | tr -d '-' | cut -c1-12)}"

echo "Subscription:    $SUB"
echo "Resource group:  $RG ($LOCATION)"
echo "Container reg:    $ACR_NAME"

if [[ "$DEPLOYMENT_MODE" == "apply" ]]; then
  az group create -n "$RG" -l "$LOCATION" -o none
elif ! az group show -n "$RG" >/dev/null 2>&1; then
  echo "Resource group $RG does not exist; what-if will not create it." >&2
  exit 1
fi

# 1) Ensure the container registry exists.
if ! az acr show -n "$ACR_NAME" -g "$RG" >/dev/null 2>&1; then
  if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
    echo "Container registry $ACR_NAME does not exist; what-if will not create it." >&2
    exit 1
  fi
  echo "Creating ACR $ACR_NAME (Basic)..."
  az acr create -n "$ACR_NAME" -g "$RG" --sku Basic -o none
fi

# 2) Build the combined image in the cloud (ACR Tasks — no local Docker needed) and push it.
if [[ "$DEPLOYMENT_MODE" == "apply" && "$BUILD_IMAGE" == "true" ]]; then
  echo "Building image in ACR (this can take a few minutes)..."
  az acr build --registry "$ACR_NAME" -t "$IMAGE" -f Dockerfile . -o none
fi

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
RENDERER_APP_NAME="$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-renderer-')].name | [0]" -o tsv 2>/dev/null || true)"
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
  current_app_env() {
    local name="$1"
    az containerapp show -g "$RG" -n "$APP_NAME" --query "properties.template.containers[0].env[?name=='${name}'].value | [0]" -o tsv 2>/dev/null || true
  }
  current_auth_secret_url() {
    local name="$1"
    az containerapp show -g "$RG" -n "$APP_NAME" --query "properties.configuration.secrets[?name=='${name}'].keyVaultUrl | [0]" -o tsv 2>/dev/null || true
  }
  AUTH_ENFORCEMENT_MODE="${AUTH_ENFORCEMENT_MODE:-$(current_app_env AUTH_ENFORCEMENT_MODE)}"
  AUTH_AUTHORITY="${AUTH_AUTHORITY:-$(current_app_env AUTH_AUTHORITY)}"
  AUTH_EXPECTED_ISSUER="${AUTH_EXPECTED_ISSUER:-$(current_app_env AUTH_EXPECTED_ISSUER)}"
  AUTH_CLIENT_ID="${AUTH_CLIENT_ID:-$(current_app_env AUTH_CLIENT_ID)}"
  AUTH_REDIRECT_URI="${AUTH_REDIRECT_URI:-$(current_app_env AUTH_REDIRECT_URI)}"
  RESUME_EDITOR_ENABLED="${RESUME_EDITOR_ENABLED:-$(current_app_env RESUME_EDITOR_ENABLED)}"
  # Preserve the live rollout flags so a full Bicep deploy never silently
  # disables features that are already generally available in production.
  FLEXIBLE_RESUME_BUILDER_ENABLED="${FLEXIBLE_RESUME_BUILDER_ENABLED:-$(current_app_env FLEXIBLE_RESUME_BUILDER_ENABLED)}"
  RESUME_TEMPLATE_GALLERY_ENABLED="${RESUME_TEMPLATE_GALLERY_ENABLED:-$(current_app_env RESUME_TEMPLATE_GALLERY_ENABLED)}"
  RESUME_STYLE_PANEL_ENABLED="${RESUME_STYLE_PANEL_ENABLED:-$(current_app_env RESUME_STYLE_PANEL_ENABLED)}"
  COVER_LETTER_ENABLED="${COVER_LETTER_ENABLED:-$(current_app_env COVER_LETTER_ENABLED)}"
  AUTH_CLIENT_SECRET_KEYVAULT_URL="${AUTH_CLIENT_SECRET_KEYVAULT_URL:-$(current_auth_secret_url auth-client-secret)}"
  AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL="${AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL:-$(current_auth_secret_url auth-transaction-encryption-key)}"
fi
AUTH_ENFORCEMENT_MODE="${AUTH_ENFORCEMENT_MODE:-disabled}"
RESUME_EDITOR_ENABLED="${RESUME_EDITOR_ENABLED:-false}"
FLEXIBLE_RESUME_BUILDER_ENABLED="${FLEXIBLE_RESUME_BUILDER_ENABLED:-false}"
RESUME_TEMPLATE_GALLERY_ENABLED="${RESUME_TEMPLATE_GALLERY_ENABLED:-false}"
RESUME_STYLE_PANEL_ENABLED="${RESUME_STYLE_PANEL_ENABLED:-false}"
COVER_LETTER_ENABLED="${COVER_LETTER_ENABLED:-false}"

if [[ -n "$RENDERER_APP_NAME" ]]; then
  RESUME_RENDERER_ENABLED="${RESUME_RENDERER_ENABLED:-true}"
  CURRENT_RENDERER_IMAGE="$(az containerapp show -g "$RG" -n "$RENDERER_APP_NAME" --query "properties.template.containers[0].image" -o tsv 2>/dev/null || true)"
  CURRENT_RENDERER_IMAGE="${CURRENT_RENDERER_IMAGE#${ACR_NAME}.azurecr.io/}"
  if [[ -n "$CURRENT_RENDERER_IMAGE" ]]; then
    RESUME_RENDERER_IMAGE_NAME="${RESUME_RENDERER_IMAGE_NAME:-$CURRENT_RENDERER_IMAGE}"
  elif [[ -z "$RESUME_RENDERER_IMAGE_NAME" ]]; then
    echo "Could not read the existing renderer image. Set RESUME_RENDERER_IMAGE_NAME explicitly." >&2
    exit 1
  fi
fi
RESUME_RENDERER_ENABLED="${RESUME_RENDERER_ENABLED:-false}"
RESUME_RENDERER_IMAGE_NAME="${RESUME_RENDERER_IMAGE_NAME:-resumeiq-renderer:disabled}"

for value in "$RESUME_RENDERER_ENABLED" "$RESUME_EDITOR_ENABLED" "$FLEXIBLE_RESUME_BUILDER_ENABLED" "$RESUME_TEMPLATE_GALLERY_ENABLED" "$RESUME_STYLE_PANEL_ENABLED" "$COVER_LETTER_ENABLED"; do
  if [[ "$value" != "true" && "$value" != "false" ]]; then
    echo "Resume feature flags must be true or false." >&2
    exit 1
  fi
done
if [[ "$RESUME_EDITOR_ENABLED" == "true" && "$RESUME_RENDERER_ENABLED" != "true" ]]; then
  echo "RESUME_EDITOR_ENABLED=true requires RESUME_RENDERER_ENABLED=true." >&2
  exit 1
fi
if [[ "$FLEXIBLE_RESUME_BUILDER_ENABLED" == "true" && "$RESUME_EDITOR_ENABLED" != "true" ]]; then
  echo "FLEXIBLE_RESUME_BUILDER_ENABLED=true requires RESUME_EDITOR_ENABLED=true." >&2
  exit 1
fi
if [[ "$RESUME_TEMPLATE_GALLERY_ENABLED" == "true" && "$FLEXIBLE_RESUME_BUILDER_ENABLED" != "true" ]]; then
  echo "RESUME_TEMPLATE_GALLERY_ENABLED=true requires FLEXIBLE_RESUME_BUILDER_ENABLED=true." >&2
  exit 1
fi
if [[ "$RESUME_STYLE_PANEL_ENABLED" == "true" && "$RESUME_TEMPLATE_GALLERY_ENABLED" != "true" ]]; then
  echo "RESUME_STYLE_PANEL_ENABLED=true requires RESUME_TEMPLATE_GALLERY_ENABLED=true." >&2
  exit 1
fi
if [[ "$COVER_LETTER_ENABLED" == "true" && "$RESUME_EDITOR_ENABLED" != "true" ]]; then
  echo "COVER_LETTER_ENABLED=true requires RESUME_EDITOR_ENABLED=true." >&2
  exit 1
fi
if [[ "$RESUME_RENDERER_ENABLED" == "true" && ( -z "$RESUME_RENDERER_IMAGE_NAME" || "$RESUME_RENDERER_IMAGE_NAME" == "resumeiq-renderer:disabled" ) ]]; then
  echo "Set RESUME_RENDERER_IMAGE_NAME to an immutable renderer image tag." >&2
  exit 1
fi

if [[ "$DEPLOYMENT_MODE" == "apply" && "$RESUME_RENDERER_ENABLED" == "true" && "$BUILD_RENDERER_IMAGE" == "true" ]]; then
  echo "Building renderer image $RESUME_RENDERER_IMAGE_NAME in ACR..."
  az acr build \
    --registry "$ACR_NAME" \
    --image "$RESUME_RENDERER_IMAGE_NAME" \
    --file renderer/Dockerfile \
    --build-arg TARGETARCH=amd64 \
    . -o none
fi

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

# 5) Deploy the Container Apps, identities, and role assignments.
AZURE_DEPLOYMENT_ACTION="create"
if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
  AZURE_DEPLOYMENT_ACTION="what-if"
fi
DEPLOY_COMMAND=(
  az deployment group "$AZURE_DEPLOYMENT_ACTION"
  --name resumeiq-app
  --resource-group "$RG"
  --template-file infra/app.bicep
  --parameters
    "acrName=$ACR_NAME" "imageName=$IMAGE"
    "resumeRendererEnabled=$RESUME_RENDERER_ENABLED"
    "resumeRendererImageName=$RESUME_RENDERER_IMAGE_NAME"
    "resumeEditorEnabled=$RESUME_EDITOR_ENABLED"
    "flexibleResumeBuilderEnabled=$FLEXIBLE_RESUME_BUILDER_ENABLED"
    "resumeTemplateGalleryEnabled=$RESUME_TEMPLATE_GALLERY_ENABLED"
    "resumeStylePanelEnabled=$RESUME_STYLE_PANEL_ENABLED"
    "coverLetterEnabled=$COVER_LETTER_ENABLED"
    "openAiAccountName=$OPENAI_NAME" "openAiDeploymentName=$OPENAI_DEPLOYMENT"
    "databaseSecretKeyVaultUrl=$DATABASE_SECRET_KEYVAULT_URL"
    "authEnforcementMode=$AUTH_ENFORCEMENT_MODE"
    "authAuthority=$AUTH_AUTHORITY" "authExpectedIssuer=$AUTH_EXPECTED_ISSUER"
    "authClientId=$AUTH_CLIENT_ID" "authRedirectUri=$AUTH_REDIRECT_URI"
    "authKeyVaultResourceGroup=$AUTH_KEYVAULT_RESOURCE_GROUP" "authKeyVaultName=$AUTH_KEYVAULT_NAME"
    "authClientSecretKeyVaultUrl=$AUTH_CLIENT_SECRET_KEYVAULT_URL"
    "authTransactionEncryptionKeyKeyVaultUrl=$AUTH_TRANSACTION_ENCRYPTION_KEY_KEYVAULT_URL"
    "location=$LOCATION"
)

if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
  "${DEPLOY_COMMAND[@]}" --result-format ResourceIdOnly
  exit 0
fi

echo "Deploying Container Apps..."
OUTPUTS="$("${DEPLOY_COMMAND[@]}" --query properties.outputs -o json)"

APP_URL="$(printf '%s' "$OUTPUTS" | python3 -c 'import sys,json;print(json.load(sys.stdin)["appUrl"]["value"])')"

echo ""
echo "✅ Deployed. ResumeIQ is live at:"
echo "   $APP_URL"
echo ""
./infra/rebind-domains.sh
echo "Re-run this script anytime to ship new changes (it rebuilds + updates the app)."
