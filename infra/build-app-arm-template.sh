#!/usr/bin/env bash
set -euo pipefail

# Bicep remains the readable source of truth. This generates the ARM JSON
# artifact for the existing Container App and optional hosted-auth configuration.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARM_TEMPLATE="$ROOT_DIR/infra/arm/resumeiq-app.json"

mkdir -p "$(dirname "$ARM_TEMPLATE")"
az bicep build \
  --file "$ROOT_DIR/infra/app.bicep" \
  --outfile "$ARM_TEMPLATE"

echo "Generated $ARM_TEMPLATE"