#!/usr/bin/env bash
set -euo pipefail

# Bicep is the readable source of truth. This produces the ARM JSON artifact
# used by the reusable deployment runner and by external Azure deployments.
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ARM_TEMPLATE="$ROOT_DIR/infra/arm/resumeiq-data-platform.json"

mkdir -p "$(dirname "$ARM_TEMPLATE")"
az bicep build \
  --file "$ROOT_DIR/infra/postgres.platform.bicep" \
  --outfile "$ARM_TEMPLATE"

echo "Generated $ARM_TEMPLATE"