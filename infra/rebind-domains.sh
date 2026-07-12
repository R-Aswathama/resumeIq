#!/usr/bin/env bash
set -euo pipefail

# Full Bicep deployments replace ingress configuration and can remove custom
# hostname bindings. Reapply the two verified production domains idempotently.

RG="${RG:-resumeiq-rg}"
NAME_PREFIX="${NAME_PREFIX:-resumeiq}"
APP_NAME="${APP_NAME:-$(az containerapp list -g "$RG" --query "[?starts_with(name, '${NAME_PREFIX}-app-')].name | [0]" -o tsv)}"

if [ -z "$APP_NAME" ]; then
  echo "Could not resolve the ResumeIQ Container App." >&2
  exit 1
fi

ENV_ID="$(az containerapp show -g "$RG" -n "$APP_NAME" --query properties.managedEnvironmentId -o tsv)"
if [ -z "$ENV_ID" ]; then
  echo "Could not resolve the ResumeIQ managed environment." >&2
  exit 1
fi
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

  binding="$(az containerapp hostname list -g "$RG" -n "$APP_NAME" --query "[?name=='${hostname}'].bindingType | [0]" -o tsv)"
  if [ "$binding" != "SniEnabled" ]; then
    echo "Custom hostname $hostname is not securely bound (binding: ${binding:-missing})." >&2
    exit 1
  fi
}

bind_domain "tryresumeiq.com" "HTTP"
bind_domain "www.tryresumeiq.com" "CNAME"
echo "Verified HTTPS bindings for tryresumeiq.com and www.tryresumeiq.com."