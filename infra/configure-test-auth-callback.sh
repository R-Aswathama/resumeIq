#!/usr/bin/env bash
# Add the generated test Container App callback to the existing ResumeIQ Web
# registration. This intentionally reuses production hosted-auth credentials,
# as approved for the temporary test environment.
set -euo pipefail

RG="${RG:-resumeiq-rg}"
PARAMETERS_FILE="${PARAMETERS_FILE:-infra/parameters/resumeiq-test.parameters.json}"
PRODUCTION_AUTH_PARAMETERS_FILE="${PRODUCTION_AUTH_PARAMETERS_FILE:-infra/parameters/resumeiq-production-auth.parameters.json}"

if [[ ! -f "$PARAMETERS_FILE" || ! -f "$PRODUCTION_AUTH_PARAMETERS_FILE" ]]; then
  echo "Required test or production auth parameter file is missing." >&2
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
APP_NAME="$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)"
if [[ -z "$APP_NAME" ]]; then
  echo "Run ./infra/deploy-test-app.sh bootstrap first." >&2
  exit 1
fi

TEST_FQDN="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.configuration.ingress.fqdn -o tsv)"
TEST_CALLBACK="https://${TEST_FQDN}/api/auth/callback"
CLIENT_ID="$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authClientId)"
EXPECTED_ISSUER="$(read_parameter "$PRODUCTION_AUTH_PARAMETERS_FILE" authExpectedIssuer)"
TENANT_ID="$(python3 - "$EXPECTED_ISSUER" <<'PY'
import sys
from urllib.parse import urlparse

print(urlparse(sys.argv[1]).hostname.split('.')[0])
PY
)"

ACCESS_TOKEN="$(az account get-access-token --tenant "$TENANT_ID" --resource-type ms-graph --query accessToken -o tsv)"
ACCESS_TOKEN="$ACCESS_TOKEN" CLIENT_ID="$CLIENT_ID" TEST_CALLBACK="$TEST_CALLBACK" python3 - <<'PY'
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
redirect_uris = sorted(set(application.get("web", {}).get("redirectUris", []) + [os.environ["TEST_CALLBACK"]]))
patch = Request(
    f"https://graph.microsoft.com/v1.0/applications/{application['id']}",
    data=json.dumps({"web": {"redirectUris": redirect_uris}}).encode("utf-8"),
    headers=headers,
    method="PATCH",
)
with urlopen(patch, timeout=30):
    pass
print(f"Registered test callback: {os.environ['TEST_CALLBACK']}")
PY
unset ACCESS_TOKEN