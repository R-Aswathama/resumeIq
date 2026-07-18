#!/usr/bin/env bash
# Deploy an isolated ResumeIQ test Container App without touching production
# custom domains or production PostgreSQL data.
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

if [[ "$BUILD_IMAGE" != "true" && "$BUILD_IMAGE" != "false" ]]; then
  echo "BUILD_IMAGE must be true or false." >&2
  exit 1
fi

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

NAME_PREFIX="$(read_parameter "$PARAMETERS_FILE" namePrefix)"
ACR_NAME="$(read_parameter "$PARAMETERS_FILE" acrName)"
IMAGE_NAME="$(read_parameter "$PARAMETERS_FILE" imageName)"

if [[ "$NAME_PREFIX" == "resumeiq" ]]; then
  echo "Test deployment refuses the production name prefix." >&2
  exit 1
fi

if [[ "$(read_parameter "$PARAMETERS_FILE" databaseSecretKeyVaultUrl)" != "" ]]; then
  echo "Test deployment must keep databaseSecretKeyVaultUrl empty." >&2
  exit 1
fi

if [[ "$DEPLOYMENT_MODE" == "apply" && "$BUILD_IMAGE" == "true" ]]; then
  echo "Building test image $IMAGE_NAME in $ACR_NAME..."
  az acr build --registry "$ACR_NAME" -t "$IMAGE_NAME" -f Dockerfile . -o none
fi

AUTH_PARAMETERS=()
if [[ "$MODE" == "observe" ]]; then
  if [[ ! -f "$PRODUCTION_AUTH_PARAMETERS_FILE" ]]; then
    echo "Production auth parameters file not found: $PRODUCTION_AUTH_PARAMETERS_FILE" >&2
    exit 1
  fi

  APP_NAME="$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)"
  if [[ -z "$APP_NAME" ]]; then
    echo "Run '$0 bootstrap' before enabling test authentication." >&2
    exit 1
  fi

  TEST_FQDN="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
  if [[ -z "$TEST_FQDN" ]]; then
    echo "Could not resolve the test Container App FQDN." >&2
    exit 1
  fi

  AUTH_PARAMETERS=(
    "authEnforcementMode=observe"
    "authAuthority=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authAuthority)"
    "authExpectedIssuer=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authExpectedIssuer)"
    "authClientId=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authClientId)"
    "authRedirectUri=https://${TEST_FQDN}/api/auth/callback"
    "authKeyVaultResourceGroup=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authKeyVaultResourceGroup)"
    "authKeyVaultName=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authKeyVaultName)"
    "authClientSecretKeyVaultUrl=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authClientSecretKeyVaultUrl)"
    "authTransactionEncryptionKeyKeyVaultUrl=$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authTransactionEncryptionKeyKeyVaultUrl)"
  )
fi

AZURE_DEPLOYMENT_ACTION="create"
if [[ "$DEPLOYMENT_MODE" == "what-if" ]]; then
  AZURE_DEPLOYMENT_ACTION="what-if"
fi

DEPLOY_COMMAND=(
  az deployment group
  "$AZURE_DEPLOYMENT_ACTION"
  --name "${NAME_PREFIX}-${MODE}"
  --resource-group "$RG"
  --template-file infra/app.bicep
  --parameters "@${PARAMETERS_FILE}"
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
  APP_NAME="$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)"
  TEST_FQDN="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
  echo "Test URL: https://${TEST_FQDN}"
  echo "Production custom domains were not changed."
fi