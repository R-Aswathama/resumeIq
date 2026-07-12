#!/usr/bin/env bash
# Provision Azure OpenAI for ResumeIQ and wire backend/.env for keyless auth.
# Run from the repo root after `az login`.
#
#   ./infra/deploy.sh
#
# Override defaults with env vars, e.g. LOCATION=westus RG=my-rg ./infra/deploy.sh
set -euo pipefail

LOCATION="${LOCATION:-eastus}"
RG="${RG:-resumeiq-rg}"
MODEL_NAME="${MODEL_NAME:-gpt-5.4-mini}"
DEPLOYMENT_NAME="${DEPLOYMENT_NAME:-$MODEL_NAME}"
SKU="${SKU:-GlobalStandard}"
CAPACITY="${CAPACITY:-50}"

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

# Best-effort: pick the latest GENERALLY AVAILABLE version of the model in this region,
# so we never try to deploy a deprecated version. Falls back to the Bicep default.
MODEL_VERSION="${MODEL_VERSION:-}"
if [ -z "$MODEL_VERSION" ]; then
  MODEL_VERSION="$(az cognitiveservices model list -l "$LOCATION" \
    --query "reverse(sort_by([?kind=='OpenAI' && model.name=='${MODEL_NAME}' && model.lifecycleStatus=='GenerallyAvailable'].model, &version))[0].version" \
    -o tsv 2>/dev/null || true)"
fi
echo "Model:               ${MODEL_NAME} ${MODEL_VERSION:-(bicep default)} [${SKU}]"

PRINCIPAL_ID="$(az ad signed-in-user show --query id -o tsv 2>/dev/null || true)"
if [ -z "$PRINCIPAL_ID" ]; then
  echo "Warning: could not resolve your user object id; skipping the role assignment."
  echo "         Assign 'Cognitive Services OpenAI User' on the resource manually for keyless auth."
fi
echo "Resource group:      $RG ($LOCATION)"

az group create -n "$RG" -l "$LOCATION" -o none

# Only pass modelVersion if we detected one (otherwise use the Bicep default).
MODEL_PARAMS=(modelName="$MODEL_NAME" skuName="$SKU" capacity="$CAPACITY" deploymentName="$DEPLOYMENT_NAME")
if [ -n "$MODEL_VERSION" ]; then MODEL_PARAMS+=(modelVersion="$MODEL_VERSION"); fi

echo "Deploying Azure OpenAI (this can take a few minutes)..."
OUTPUTS="$(az deployment group create \
  -g "$RG" \
  -f infra/main.bicep \
  -p principalId="$PRINCIPAL_ID" "${MODEL_PARAMS[@]}" \
  --query properties.outputs -o json)"

ENDPOINT="$(printf '%s' "$OUTPUTS" | python3 -c 'import sys,json;print(json.load(sys.stdin)["endpoint"]["value"])')"
DEPLOYMENT="$(printf '%s' "$OUTPUTS" | python3 -c 'import sys,json;print(json.load(sys.stdin)["deploymentName"]["value"])')"

echo ""
echo "Provisioned:"
echo "  AZURE_OPENAI_ENDPOINT=$ENDPOINT"
echo "  AZURE_OPENAI_DEPLOYMENT=$DEPLOYMENT"

# Update backend/.env in place (keyless: leaves AZURE_OPENAI_API_KEY blank).
if [ -f backend/.env ]; then
  python3 - "$ENDPOINT" "$DEPLOYMENT" <<'PY'
import re, sys, pathlib
endpoint, deployment = sys.argv[1], sys.argv[2]
p = pathlib.Path("backend/.env")
t = p.read_text()
t = re.sub(r'^AZURE_OPENAI_ENDPOINT=.*$', f'AZURE_OPENAI_ENDPOINT={endpoint}', t, flags=re.M)
t = re.sub(r'^AZURE_OPENAI_DEPLOYMENT=.*$', f'AZURE_OPENAI_DEPLOYMENT={deployment}', t, flags=re.M)
p.write_text(t)
print("Updated backend/.env")
PY
fi

echo ""
echo "Verify with:  cd backend && source .venv/bin/activate && python -m scripts.check_azure_openai"
