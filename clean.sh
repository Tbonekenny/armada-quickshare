#!/bin/bash
# Clean build artifacts from the plugin folder to save space.
# Keeps dist/ and bin/ (the deploy artifacts) — everything else is regenerable.
#
# Usage:  ./clean.sh          clean in place
#         ./clean.sh --size   also print a size summary afterwards
set -euo pipefail
cd "$(dirname "$0")"

targets=(
  node_modules
  __pycache__
  daemon/target
  daemon/vendor
  daemon/__pycache__
)

removed=()
for t in "${targets[@]}"; do
  if [ -e "$t" ]; then
    rm -rf "$t"
    removed+=("$t")
  fi
done

if [ ${#removed[@]} -eq 0 ]; then
  echo "nothing to clean"
else
  echo "removed: ${removed[*]}"
fi

if [ "${1:-}" = "--size" ]; then
  echo "--- size after clean ---"
  du -sh . 2>/dev/null || true
  du -sh dist bin daemon 2>/dev/null || true
fi