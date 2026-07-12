#!/usr/bin/env bash
set -euo pipefail

# Full Bicep deployments replace ingress configuration and can remove custom
# hostname bindings. Reapply the two verified production domains idempotently.

RG="${RG:-resumeiq-rg}"
NAME_PREFIX="${NAME_PREFIX:-resumeiq}"
APP_NAME="${APP_NAME:-$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)}"
ENV_ID="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.managedEnvironmentId -o tsv)"
ENV_NAME="${ENV_ID##*/}"

bind_domain() {
  local hostname="$1"
  local validation="$2"
  local binding
  binding="$(az containerapp hostname list -g "$RG" -n "$APP_NAME" --query "[?name=='${hostname}'].bindingType | [0]" -o tsv 2>/dev/null || true)"

  if [ -z "$binding" ]; then
    az containerapp hostname add -g "$RG" -n "$APP_NAME" --hostname "$hostname" -o none
    binding="Disabled"
  fi

  if [ "$binding" != "SniEnabled" ]; then
    az containerapp hostname bind \
      -g "$RG" -n "$APP_NAME" --hostname "$hostname" --environment "$ENV_NAME" \
      --validation-method "$validation" -o none
  fi
}

bind_domain "tryresumeiq.com" "HTTP"
bind_domain "www.tryresumeiq.com" "CNAME"