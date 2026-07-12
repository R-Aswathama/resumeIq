#!/usr/bin/env bash
# Deploy the ResumeIQ app (React SPA + FastAPI, one image) to Azure Container Apps,
# reusing the EXISTING Azure OpenAI resource. Run from the repo root after `az login`.
#
#   ./infra/deploy-app.sh
#
# Override defaults with env vars, e.g.:
#   RG=my-rg LOCATION=westus ACR_NAME=myacr ./infra/deploy-app.sh
set -euo pipefail

RG="${RG:-resumeiq-rg}"
LOCATION="${LOCATION:-eastus}"
IMAGE="${IMAGE:-resumeiq:latest}"

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

# Ensure the resource providers a Bicep deploy needs are registered (ARM does not auto-register).
for p in Microsoft.App Microsoft.OperationalInsights Microsoft.ContainerRegistry; do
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

# 4) Deploy the Container App (identity + Azure Files + role assignments).
echo "Deploying Container App..."
OUTPUTS="$(az deployment group create \
  -g "$RG" \
  -f infra/app.bicep \
  -p acrName="$ACR_NAME" imageName="$IMAGE" \
     openAiAccountName="$OPENAI_NAME" openAiDeploymentName="$OPENAI_DEPLOYMENT" \
     location="$LOCATION" \
  --query properties.outputs -o json)"

APP_URL="$(printf '%s' "$OUTPUTS" | python3 -c 'import sys,json;print(json.load(sys.stdin)["appUrl"]["value"])')"

echo ""
echo "✅ Deployed. ResumeIQ is live at:"
echo "   $APP_URL"
echo ""
echo "Re-run this script anytime to ship new changes (it rebuilds + updates the app)."
