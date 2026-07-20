#!/usr/bin/env bash
# Whitelists your current public IPv4 address in the Azure PostgreSQL Flexible
# Server firewall, so you can connect from your local machine (e.g. via the
# VS Code PostgreSQL extension). Run this whenever your ISP/network IP changes
# and you get a "Could not connect ... within 15 seconds" error.
set -euo pipefail

RESOURCE_GROUP="resumeiq-prod-data-rg"
SERVER_NAME="resumeiq-prod-postgres-central-rs"

MY_IP=$(curl -s -4 https://ifconfig.me)
if [[ -z "$MY_IP" ]]; then
  echo "Failed to detect public IPv4 address." >&2
  exit 1
fi

echo "Detected public IPv4: $MY_IP"

RULE_NAME="ClientIP_$(date +%Y%m%d_%H%M%S)"

az postgres flexible-server firewall-rule create \
  --resource-group "$RESOURCE_GROUP" \
  --name "$SERVER_NAME" \
  --rule-name "$RULE_NAME" \
  --start-ip-address "$MY_IP" \
  --end-ip-address "$MY_IP" \
  --output table

echo "Whitelisted $MY_IP as rule '$RULE_NAME'. You can now connect."
