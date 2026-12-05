#!/bin/bash
set -eu -o pipefail

if [ "$#" -ne 3 ]; then
  echo "Usage: check-mac-bundle.sh APP_PATH REPO_PATH BUILD_COMMIT" >&2
  exit 2
fi
web="$1/Contents/Resources/backend/_internal/web"
repo="$2"
commit=$(git -C "$repo" rev-parse --verify --end-of-options "$3^{commit}")
if [ ! -d "$web" ]; then
  echo "Packaged web directory missing: $web" >&2
  exit 1
fi

failed=0
for asset in profiles/mpk-mini-iv.json profiles/mpk-mini-plus.json mpk-protocol.js performance-midi.js performance-mpk.js performance-device.js mpk-plus-display.js; do
  if [ -f "$web/$asset" ] && git -C "$repo" cat-file blob "$commit:web/$asset" | cmp -s - "$web/$asset"; then
    echo "Match  $asset"
  else
    echo "Missing or different  $asset" >&2
    failed=1
  fi
done
exit "$failed"
