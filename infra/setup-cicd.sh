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
PR_IDENTITY_NAME="${PR_IDENTITY_NAME:-resumeiq-pr-cicd}"
ACR_NAME="${ACR_NAME:-resumeiqacr25455c42aab9}"
CONTAINERAPP_NAME="${CONTAINERAPP_NAME:-resumeiq-app-cglvcn}"
TEST_CONTAINERAPP_NAME="${TEST_CONTAINERAPP_NAME:-resumeiq-test-app}"
RENDERER_CONTAINERAPP_NAME="${RENDERER_CONTAINERAPP_NAME:-resumeiq-renderer-cglvcn}"
TEST_RENDERER_CONTAINERAPP_NAME="${TEST_RENDERER_CONTAINERAPP_NAME:-resumeiq-test-app-renderer}"
BRANCH="${BRANCH:-main}"

if [[ "$RENDERER_CONTAINERAPP_NAME" == "$TEST_RENDERER_CONTAINERAPP_NAME" ]]; then
  echo "Production and test renderer names must be different." >&2
  exit 1
fi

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

# 2) Federated credential: trust GitHub's OIDC token for production branch
# pushes only. Pull requests use a separate least-privilege identity below.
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

# 3) Dedicated identity for internal pull requests. It must never inherit the
# production Container App scope assigned to $IDENTITY_NAME.
echo "▸ Creating pull-request identity '$PR_IDENTITY_NAME'..."
az identity create -g "$RG" -n "$PR_IDENTITY_NAME" -l "$LOCATION" -o none
PR_CLIENT_ID="$(az identity show -g "$RG" -n "$PR_IDENTITY_NAME" --query clientId -o tsv)"
PR_PRINCIPAL_ID="$(az identity show -g "$RG" -n "$PR_IDENTITY_NAME" --query principalId -o tsv)"

PR_SUBJECT="repo:${REPO}:pull_request"
if az identity federated-credential show --identity-name "$PR_IDENTITY_NAME" -g "$RG" -n "github-pull-request" >/dev/null 2>&1; then
  echo "▸ Federated credential 'github-pull-request' already exists."
else
  echo "▸ Adding pull-request federated credential for $PR_SUBJECT..."
  az identity federated-credential create \
    --identity-name "$PR_IDENTITY_NAME" -g "$RG" \
    --name "github-pull-request" \
    --issuer "https://token.actions.githubusercontent.com" \
    --subject "$PR_SUBJECT" \
    --audiences "api://AzureADTokenExchange" -o none
fi

# 4) Least-privilege RBAC. Production CI retains its existing ACR + production
# app access. PR CI can build/push images and update only the test app.
ACR_ID="$(az acr show -n "$ACR_NAME" -g "$RG" --query id -o tsv)"
APP_ID="$(az containerapp show -n "$CONTAINERAPP_NAME" -g "$RG" --query id -o tsv)"
TEST_APP_ID="$(az containerapp show -n "$TEST_CONTAINERAPP_NAME" -g "$RG" --query id -o tsv)"
RENDERER_APP_ID="$(az containerapp show -n "$RENDERER_CONTAINERAPP_NAME" -g "$RG" --query id -o tsv 2>/dev/null || true)"
TEST_RENDERER_APP_ID="$(az containerapp show -n "$TEST_RENDERER_CONTAINERAPP_NAME" -g "$RG" --query id -o tsv 2>/dev/null || true)"

PRODUCTION_SCOPES=("$ACR_ID" "$APP_ID")
if [[ -n "$RENDERER_APP_ID" ]]; then
  PRODUCTION_SCOPES+=("$RENDERER_APP_ID")
else
  echo "▸ Production renderer not found; rerun this script after provisioning it."
fi
for SCOPE in "${PRODUCTION_SCOPES[@]}"; do
  if az role assignment list --assignee "$PRINCIPAL_ID" --scope "$SCOPE" --role Contributor --query "[0].id" -o tsv 2>/dev/null | grep -q .; then
    echo "▸ Contributor already assigned on ${SCOPE##*/}."
  else
    echo "▸ Granting Contributor on ${SCOPE##*/}..."
    az role assignment create --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
      --role Contributor --scope "$SCOPE" -o none
  fi
done

for ROLE in AcrPush "Container Registry Tasks Contributor"; do
  if az role assignment list --assignee "$PR_PRINCIPAL_ID" --scope "$ACR_ID" --role "$ROLE" --query "[0].id" -o tsv 2>/dev/null | grep -q .; then
    echo "▸ $ROLE already assigned on ${ACR_ID##*/}."
  else
    echo "▸ Granting $ROLE on ${ACR_ID##*/}..."
    az role assignment create --assignee-object-id "$PR_PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
      --role "$ROLE" --scope "$ACR_ID" -o none
  fi
done

TEST_SCOPES=("$TEST_APP_ID")
if [[ -n "$TEST_RENDERER_APP_ID" ]]; then
  TEST_SCOPES+=("$TEST_RENDERER_APP_ID")
else
  echo "▸ Test renderer not found; rerun this script after provisioning it."
fi
for SCOPE in "${TEST_SCOPES[@]}"; do
  if az role assignment list --assignee "$PR_PRINCIPAL_ID" --scope "$SCOPE" --role Contributor --query "[0].id" -o tsv 2>/dev/null | grep -q .; then
    echo "▸ Contributor already assigned on ${SCOPE##*/}."
  else
    echo "▸ Granting Contributor on ${SCOPE##*/}..."
    az role assignment create --assignee-object-id "$PR_PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
      --role Contributor --scope "$SCOPE" -o none
  fi
done

# 5) Publish the IDs the workflows read. Client IDs are not secret material, but
# keeping all Azure login inputs in GitHub Actions secrets gives both workflows a
# consistent interface and avoids exposing configuration in arbitrary PR output.
echo "▸ Setting GitHub Actions secrets on $REPO..."
gh secret set AZURE_CLIENT_ID       --repo "$REPO" --body "$CLIENT_ID"
gh secret set AZURE_TENANT_ID       --repo "$REPO" --body "$TENANT"
gh secret set AZURE_SUBSCRIPTION_ID --repo "$REPO" --body "$SUB"
gh secret set AZURE_TEST_CLIENT_ID  --repo "$REPO" --body "$PR_CLIENT_ID"

echo
echo "✅ CI/CD wired up. Push app code to '$BRANCH' for production, or open an"
echo "   internal pull request to deploy the isolated test Container App."
