#!/usr/bin/env bash
# Make the running ClipNest port publicly reachable from a GitHub Codespace.
set -euo pipefail

if [ -z "${CODESPACE_NAME:-}" ]; then
  echo "This helper must run inside a GitHub Codespace (CODESPACE_NAME is unset)." >&2
  exit 1
fi

PORT="${PORT:-3000}"
command -v gh >/dev/null 2>&1 || {
  echo "GitHub CLI (gh) is required." >&2
  exit 1
}

gh codespace ports visibility "$PORT:public" -c "$CODESPACE_NAME"
gh codespace ports -c "$CODESPACE_NAME" --json sourcePort,visibility,browseUrl
