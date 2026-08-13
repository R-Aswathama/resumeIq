#!/usr/bin/env bash
# Deploy a named ResumeIQ test Container App in the existing production
# Container Apps environment. It reuses the selected production backend services
# and never touches production custom-domain bindings.
#
#   DEPLOYMENT_MODE=what-if ./infra/deploy-test-app.sh bootstrap
#   ./infra/deploy-test-app.sh bootstrap
#   ./infra/configure-test-auth-callback.sh
#   DEPLOYMENT_MODE=what-if ./infra/deploy-test-app.sh observe
#   ./infra/deploy-test-app.sh observe
set -euo pipefail

MODE="${1:-bootstrap}"
DEPLOYMENT_MODE="${DEPLOYMENT_MODE:-apply}"
BUILD_IMAGE="${BUILD_IMAGE:-true}"
BUILD_RENDERER_IMAGE="${BUILD_RENDERER_IMAGE:-true}"
RG="${RG:-resumeiq-rg}"
PARAMETERS_FILE="${PARAMETERS_FILE:-infra/parameters/resumeiq-test.parameters.json}"
PRODUCTION_AUTH_PARAMETERS_FILE="${PRODUCTION_AUTH_PARAMETERS_FILE:-infra/parameters/resumeiq-production-auth.parameters.json}"

if [[ "$MODE" != "bootstrap" && "$MODE" != "observe" ]]; then
  echo "Usage: $0 [bootstrap|observe]" >&2
  exit 1
fi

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

if [[ ! -f "$PARAMETERS_FILE" ]]; then
  echo "Test parameters file not found: $PARAMETERS_FILE" >&2
  exit 1
fi

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

read_parameter() {
  local file="$1"
  local name="$2"
  python3 - "$file" "$name" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as source:
    print(json.load(source)["parameters"][sys.argv[2]]["value"])
PY
}

CONTAINER_APP_NAME="$(read_parameter "$PARAMETERS_FILE" containerAppName)"
ACR_NAME="$(read_parameter "$PARAMETERS_FILE" acrName)"
IMAGE_NAME="$(read_parameter "$PARAMETERS_FILE" imageName)"
RESUME_RENDERER_ENABLED="${RESUME_RENDERER_ENABLED:-$(read_parameter "$PARAMETERS_FILE" resumeRendererEnabled)}"
RESUME_RENDERER_IMAGE_NAME="${RESUME_RENDERER_IMAGE_NAME:-$(read_parameter "$PARAMETERS_FILE" resumeRendererImageName)}"
RESUME_EDITOR_ENABLED="${RESUME_EDITOR_ENABLED:-$(read_parameter "$PARAMETERS_FILE" resumeEditorEnabled)}"
FLEXIBLE_RESUME_BUILDER_ENABLED="${FLEXIBLE_RESUME_BUILDER_ENABLED:-$(read_parameter "$PARAMETERS_FILE" flexibleResumeBuilderEnabled)}"
RESUME_TEMPLATE_GALLERY_ENABLED="${RESUME_TEMPLATE_GALLERY_ENABLED:-$(read_parameter "$PARAMETERS_FILE" resumeTemplateGalleryEnabled)}"
RESUME_STYLE_PANEL_ENABLED="${RESUME_STYLE_PANEL_ENABLED:-$(read_parameter "$PARAMETERS_FILE" resumeStylePanelEnabled)}"

for value in "$RESUME_RENDERER_ENABLED" "$RESUME_EDITOR_ENABLED" "$FLEXIBLE_RESUME_BUILDER_ENABLED" "$RESUME_TEMPLATE_GALLERY_ENABLED" "$RESUME_STYLE_PANEL_ENABLED"; do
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
if [[ "$RESUME_RENDERER_ENABLED" == "true" && "$RESUME_RENDERER_IMAGE_NAME" == "resumeiq-renderer:disabled" ]]; then
  echo "Set RESUME_RENDERER_IMAGE_NAME to an immutable renderer image tag." >&2
  exit 1
fi

if [[ "$CONTAINER_APP_NAME" == "resumeiq-app-cglvcn" ]]; then
  echo "Test deployment refuses the production Container App name." >&2
  exit 1
fi

if [[ "$(read_parameter "$PARAMETERS_FILE" databaseSecretKeyVaultUrl)" == "" ]]; then
  echo "Test deployment requires the approved shared database secret URL." >&2
  exit 1
fi

if [[ "$DEPLOYMENT_MODE" == "apply" && "$BUILD_IMAGE" == "true" ]]; then
  echo "Building test image $IMAGE_NAME in $ACR_NAME..."
  az acr build --registry "$ACR_NAME" -t "$IMAGE_NAME" -f Dockerfile . -o none
fi

if [[ "$DEPLOYMENT_MODE" == "apply" && "$RESUME_RENDERER_ENABLED" == "true" && "$BUILD_RENDERER_IMAGE" == "true" ]]; then
  echo "Building test renderer image $RESUME_RENDERER_IMAGE_NAME in $ACR_NAME..."
  az acr build \
    --registry "$ACR_NAME" \
    --image "$RESUME_RENDERER_IMAGE_NAME" \
    --file renderer/Dockerfile \
    --build-arg TARGETARCH=amd64 \
    . -o none
fi

AZURE_DEPLOYMENT_ACTION="create"
if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
  AZURE_DEPLOYMENT_ACTION="what-if"
fi

AUTH_PARAMETERS=()
if [[ "$MODE" == "observe" ]]; then
  if [[ ! -f "$PRODUCTION_AUTH_PARAMETERS_FILE" ]]; then
    echo "Production auth parameters file not found: $PRODUCTION_AUTH_PARAMETERS_FILE" >&2
    exit 1
  fi

  if ! az containerapp show -g "$RG" -n "$CONTAINER_APP_NAME" >/dev/null 2>&1; then
    echo "Run '$0 bootstrap' before enabling test authentication." >&2
    exit 1
  fi

  TEST_FQDN="$(az containerapp show -g "$RG" -n "$CONTAINER_APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
  if [[ -z "$TEST_FQDN" ]]; then
    echo "Could not resolve the test Container App FQDN." >&2
    exit 1
  fi

  AUTH_KEYVAULT_RESOURCE_GROUP="$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authKeyVaultResourceGroup)"
  AUTH_KEYVAULT_NAME="$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authKeyVaultName)"
  MANAGED_IDENTITY_NAME="$(read_parameter "$PARAMETERS_FILE" managedIdentityName)"
  MANAGED_IDENTITY_PRINCIPAL_ID="$(az identity show -g "$RG" -n "$MANAGED_IDENTITY_NAME" --query principalId -o tsv)"
  if [[ -z "$MANAGED_IDENTITY_PRINCIPAL_ID" ]]; then
    echo "Could not resolve shared managed identity principal ID." >&2
    exit 1
  fi

  AUTH_ACCESS_COMMAND=(
    az deployment group
    "$AZURE_DEPLOYMENT_ACTION"
    --name 'resumeiq-test-shared-auth-access'
    --resource-group "$AUTH_KEYVAULT_RESOURCE_GROUP"
    --template-file infra/auth-keyvault-access.bicep
    --parameters "keyVaultName=$AUTH_KEYVAULT_NAME" "appManagedIdentityPrincipalId=$MANAGED_IDENTITY_PRINCIPAL_ID"
  )
  if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
    AUTH_ACCESS_COMMAND+=(--result-format ResourceIdOnly)
  fi
  "${AUTH_ACCESS_COMMAND[@]}"

  AUTH_PARAMETERS=(
    "authEnforcementMode=observe"
    "authAuthority=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authAuthority)"
    "authExpectedIssuer=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authExpectedIssuer)"
    "authClientId=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authClientId)"
    "authRedirectUri=https://${TEST_FQDN}/api/auth/callback"
    "authClientSecretKeyVaultUrl=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authClientSecretKeyVaultUrl)"
    "authTransactionEncryptionKeyKeyVaultUrl=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authTransactionEncryptionKeyKeyVaultUrl)"
  )
fi

DEPLOY_COMMAND=(
  az deployment group
  "$AZURE_DEPLOYMENT_ACTION"
  --name "resumeiq-test-${MODE}"
  --resource-group "$RG"
  --template-file infra/test-app.bicep
  --parameters "@${PARAMETERS_FILE}"
  --parameters
    "resumeRendererEnabled=$RESUME_RENDERER_ENABLED"
    "resumeRendererImageName=$RESUME_RENDERER_IMAGE_NAME"
    "resumeEditorEnabled=$RESUME_EDITOR_ENABLED"
    "flexibleResumeBuilderEnabled=$FLEXIBLE_RESUME_BUILDER_ENABLED"
    "resumeTemplateGalleryEnabled=$RESUME_TEMPLATE_GALLERY_ENABLED"
    "resumeStylePanelEnabled=$RESUME_STYLE_PANEL_ENABLED"
)

if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
  DEPLOY_COMMAND+=(--result-format ResourceIdOnly)
fi

for parameter in "${AUTH_PARAMETERS[@]-}"; do
  if [[ -n "$parameter" ]]; then
    DEPLOY_COMMAND+=(--parameters "$parameter")
  fi
done

"${DEPLOY_COMMAND[@]}"

if [[ "$DEPLOYMENT_MODE" == "apply" ]]; then
  TEST_FQDN="$(az containerapp show -g "$RG" -n "$CONTAINER_APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
  echo "Test URL: https://${TEST_FQDN}"
  echo "Production custom domains were not changed."
fi