#!/usr/bin/env bash
# Remove only the obsolete random-named test stack after the named shared-service
# replacement has passed health checks. Production resources are never targets.
set -euo pipefail

RG="${RG:-resumeiq-rg}"
NEW_TEST_APP_NAME="${NEW_TEST_APP_NAME:-resumeiq-test-app}"
OLD_TEST_APP_NAME="${OLD_TEST_APP_NAME:-resumeiqtest-app-bz2i7l}"
OLD_TEST_ENVIRONMENT_NAME="${OLD_TEST_ENVIRONMENT_NAME:-resumeiqtest-env-bz2i7l}"
OLD_TEST_WORKSPACE_NAME="${OLD_TEST_WORKSPACE_NAME:-resumeiqtest-logs-bz2i7l}"
OLD_TEST_IDENTITY_NAME="${OLD_TEST_IDENTITY_NAME:-resumeiqtest-id-bz2i7l}"
PR_IDENTITY_NAME="${PR_IDENTITY_NAME:-resumeiq-pr-cicd}"
PRODUCTION_AUTH_PARAMETERS_FILE="${PRODUCTION_AUTH_PARAMETERS_FILE:-infra/parameters/resumeiq-production-auth.parameters.json}"

if [[ "$NEW_TEST_APP_NAME" != "resumeiq-test-app" ]]; then
  echo "Cleanup refuses an unexpected replacement test app name." >&2
  exit 1
fi

for forbidden_name in resumeiq-app-cglvcn resumeiq-env-cglvcn resumeiq-logs-cglvcn resumeiq-id-cglvcn; do
  if [[ "$OLD_TEST_APP_NAME" == "$forbidden_name" || "$OLD_TEST_ENVIRONMENT_NAME" == "$forbidden_name" || "$OLD_TEST_WORKSPACE_NAME" == "$forbidden_name" || "$OLD_TEST_IDENTITY_NAME" == "$forbidden_name" ]]; then
    echo "Cleanup refuses to target a production resource." >&2
    exit 1
  fi
done

if [[ ! -f "$PRODUCTION_AUTH_PARAMETERS_FILE" ]]; then
  echo "Production auth parameters file not found: $PRODUCTION_AUTH_PARAMETERS_FILE" >&2
  exit 1
fi

if ! az account show >/dev/null 2>&1; then
  echo "You are not logged in. Run 'az login' first." >&2
  exit 1
fi

NEW_TEST_FQDN="$(az containerapp show -g "$RG" -n "$NEW_TEST_APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
if [[ -z "$NEW_TEST_FQDN" ]]; then
  echo "Replacement test app is not available: $NEW_TEST_APP_NAME" >&2
  exit 1
fi

HEALTH="$(curl --fail --silent --show-error "https://${NEW_TEST_FQDN}/api/health")"
AUTH_STATUS="$(curl --fail --silent --show-error "https://${NEW_TEST_FQDN}/api/auth/status")"
HEALTH="$HEALTH" AUTH_STATUS="$AUTH_STATUS" python3 - <<'PY'
import json
import os

assert json.loads(os.environ["HEALTH"])["status"] == "ok"
auth_status = json.loads(os.environ["AUTH_STATUS"])
assert auth_status == {"sign_in_available": True, "enforcement_mode": "observe"}
PY

OLD_TEST_FQDN=""
if az containerapp show -g "$RG" -n "$OLD_TEST_APP_NAME" >/dev/null 2>&1; then
  OLD_TEST_FQDN="$(az containerapp show -g "$RG" -n "$OLD_TEST_APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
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

if [[ -n "$OLD_TEST_FQDN" ]]; then
  CLIENT_ID="$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authClientId)"
  EXPECTED_ISSUER="$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authExpectedIssuer)"
  TENANT_ID="$(python3 - "$EXPECTED_ISSUER" <<'PY'
import sys
from urllib.parse import urlparse

print(urlparse(sys.argv[1]).hostname.split('.')[0])
PY
)"
  OLD_CALLBACK="https://${OLD_TEST_FQDN}/api/auth/callback"
  ACCESS_TOKEN="$(az account get-access-token --tenant "$TENANT_ID" --resource-type ms-graph --query accessToken -o tsv)"
  ACCESS_TOKEN="$ACCESS_TOKEN" CLIENT_ID="$CLIENT_ID" OLD_CALLBACK="$OLD_CALLBACK" python3 - <<'PY'
import json
import os
from urllib.parse import quote
from urllib.request import Request, urlopen

headers = {
    "Authorization": f"Bearer {os.environ['ACCESS_TOKEN']}",
    "Content-Type": "application/json",
}
filter_value = quote(f"appId eq '{os.environ['CLIENT_ID']}'", safe="")
request = Request(
    "https://graph.microsoft.com/v1.0/applications"
    f"?$filter={filter_value}&$select=id,web",
    headers=headers,
)
with urlopen(request, timeout=30) as response:
    applications = json.load(response)["value"]
if len(applications) != 1:
    raise SystemExit(f"Expected one ResumeIQ Web registration, found {len(applications)}.")

application = applications[0]
redirect_uris = [uri for uri in application.get("web", {}).get("redirectUris", []) if uri != os.environ["OLD_CALLBACK"]]
patch = Request(
    f"https://graph.microsoft.com/v1.0/applications/{application['id']}",
    data=json.dumps({"web": {"redirectUris": redirect_uris}}).encode("utf-8"),
    headers=headers,
    method="PATCH",
)
with urlopen(patch, timeout=30):
    pass
print(f"Removed obsolete callback: {os.environ['OLD_CALLBACK']}")
PY
  unset ACCESS_TOKEN
fi

if az containerapp show -g "$RG" -n "$OLD_TEST_APP_NAME" >/dev/null 2>&1; then
  OLD_TEST_APP_ID="$(az containerapp show -g "$RG" -n "$OLD_TEST_APP_NAME" --query id -o tsv)"
  PR_PRINCIPAL_ID="$(az identity show -g "$RG" -n "$PR_IDENTITY_NAME" --query principalId -o tsv)"
  for assignment_id in $(az role assignment list --assignee "$PR_PRINCIPAL_ID" --scope "$OLD_TEST_APP_ID" --role Contributor --query '[].id' -o tsv); do
    az role assignment delete --ids "$assignment_id" --only-show-errors
  done
  az containerapp delete -g "$RG" -n "$OLD_TEST_APP_NAME" --yes --only-show-errors
fi

if az identity show -g "$RG" -n "$OLD_TEST_IDENTITY_NAME" >/dev/null 2>&1; then
  OLD_TEST_PRINCIPAL_ID="$(az identity show -g "$RG" -n "$OLD_TEST_IDENTITY_NAME" --query principalId -o tsv)"
  for assignment_id in $(az role assignment list --assignee "$OLD_TEST_PRINCIPAL_ID" --query '[].id' -o tsv); do
    az role assignment delete --ids "$assignment_id" --only-show-errors
  done
  az identity delete -g "$RG" -n "$OLD_TEST_IDENTITY_NAME" --only-show-errors
fi

if az containerapp env show -g "$RG" -n "$OLD_TEST_ENVIRONMENT_NAME" >/dev/null 2>&1; then
  az containerapp env delete -g "$RG" -n "$OLD_TEST_ENVIRONMENT_NAME" --yes --only-show-errors
fi

if az monitor log-analytics workspace show -g "$RG" -n "$OLD_TEST_WORKSPACE_NAME" >/dev/null 2>&1; then
  az monitor log-analytics workspace delete -g "$RG" -n "$OLD_TEST_WORKSPACE_NAME" --yes --only-show-errors
fi

echo "Removed redundant test stack. Shared test URL: https://${NEW_TEST_FQDN}"