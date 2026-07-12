#!/usr/bin/env bash
set -euo pipefail

# ─────────────────────────────────────────────────────────────────────────────
# One-time setup: passwordless GitHub Actions -> Azure deploys via OIDC.
#
# Creates a user-assigned managed identity, federates it to THIS GitHub repo,
# grants it least-privilege Contributor on ONLY the ACR + the Container App
# (not the whole subscription/RG), and stores the three (non-secret) IDs the
# workflow needs as GitHub Actions secrets.
#
# Idempotent — safe to re-run. Requires:
#   • az login   (as Owner / User Access Administrator on the resource group)
#   • gh auth login
# ─────────────────────────────────────────────────────────────────────────────

RG="${RG:-resumeiq-rg}"
LOCATION="${LOCATION:-eastus}"
IDENTITY_NAME="${IDENTITY_NAME:-resumeiq-cicd}"
ACR_NAME="${ACR_NAME:-resumeiqacr25455c42aab9}"
CONTAINERAPP_NAME="${CONTAINERAPP_NAME:-resumeiq-app-cglvcn}"
BRANCH="${BRANCH:-main}"

command -v az >/dev/null || { echo "Azure CLI (az) not found."; exit 1; }
command -v gh >/dev/null || { echo "GitHub CLI (gh) not found."; exit 1; }
az account show >/dev/null 2>&1 || { echo "Run 'az login' first."; exit 1; }
gh auth status >/dev/null 2>&1 || { echo "Run 'gh auth login' first."; exit 1; }

REPO="${REPO:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
SUB="$(az account show --query id -o tsv)"
TENANT="$(az account show --query tenantId -o tsv)"

echo "Repo         : $REPO (branch: $BRANCH)"
echo "Subscription : $SUB"
echo "Resource grp : $RG"
echo

# 1) User-assigned managed identity = the CI principal (no secret ever created).
echo "▸ Creating managed identity '$IDENTITY_NAME'..."
az identity create -g "$RG" -n "$IDENTITY_NAME" -l "$LOCATION" -o none
CLIENT_ID="$(az identity show -g "$RG" -n "$IDENTITY_NAME" --query clientId -o tsv)"
PRINCIPAL_ID="$(az identity show -g "$RG" -n "$IDENTITY_NAME" --query principalId -o tsv)"

# 2) Federated credential: trust GitHub's OIDC token for pushes to $BRANCH.
SUBJECT="repo:${REPO}:ref:refs/heads/${BRANCH}"
if az identity federated-credential show --identity-name "$IDENTITY_NAME" -g "$RG" -n "github-$BRANCH" >/dev/null 2>&1; then
  echo "▸ Federated credential 'github-$BRANCH' already exists."
else
  echo "▸ Adding federated credential for $SUBJECT..."
  az identity federated-credential create \
    --identity-name "$IDENTITY_NAME" -g "$RG" \
    --name "github-$BRANCH" \
    --issuer "https://token.actions.githubusercontent.com" \
    --subject "$SUBJECT" \
    --audiences "api://AzureADTokenExchange" -o none
fi

# 3) Least-privilege RBAC: Contributor on ONLY the ACR + the Container App.
ACR_ID="$(az acr show -n "$ACR_NAME" -g "$RG" --query id -o tsv)"
APP_ID="$(az containerapp show -n "$CONTAINERAPP_NAME" -g "$RG" --query id -o tsv)"
for SCOPE in "$ACR_ID" "$APP_ID"; do
  if az role assignment list --assignee "$PRINCIPAL_ID" --scope "$SCOPE" --role Contributor --query "[0].id" -o tsv 2>/dev/null | grep -q .; then
    echo "▸ Contributor already assigned on ${SCOPE##*/}."
  else
    echo "▸ Granting Contributor on ${SCOPE##*/}..."
    az role assignment create --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
      --role Contributor --scope "$SCOPE" -o none
  fi
done

# 4) Publish the (non-secret) IDs the workflow reads. Storing them as secrets
#    keeps them out of build logs even though they are not credentials.
echo "▸ Setting GitHub Actions secrets on $REPO..."
gh secret set AZURE_CLIENT_ID       --repo "$REPO" --body "$CLIENT_ID"
gh secret set AZURE_TENANT_ID       --repo "$REPO" --body "$TENANT"
gh secret set AZURE_SUBSCRIPTION_ID --repo "$REPO" --body "$SUB"

echo
echo "✅ CI/CD wired up. Push app code to '$BRANCH' (or run the 'Deploy to production'"
echo "   workflow) and GitHub Actions will build the image and roll the Container App."
