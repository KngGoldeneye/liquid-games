#!/usr/bin/env bash
# Copies this repo's games into a checkout of the launcher (android-ios), where they ship inside the APK.
# Usage: tools/sync-to-launcher.sh /path/to/android-ios
set -euo pipefail
dest="${1:?usage: $0 /path/to/android-ios}/app/src/main/assets/games"
here="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$here/tools/check.py"
mkdir -p "$dest"
rsync -a --delete "$here/games/" "$dest/"
echo "Copied games to $dest"
