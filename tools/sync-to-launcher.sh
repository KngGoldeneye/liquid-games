#!/usr/bin/env bash
# Copies this repo's games into a checkout of the launcher (android-ios).
#   built-in games       -> app/src/main/assets/games/<id>/        (shipped inside the APK)
#   games.json           -> app/src/main/assets/games/games.json
#   downloadable packs   -> app/src/main/assets/packs/<id>.zip    (test copies; not needed once baseUrl is public)
#   downloadable sources -> games-extra/<id>/                      (used by the browser preview only; not in the APK)
# Usage: tools/sync-to-launcher.sh /path/to/android-ios [--no-bundle-packs]
#   --no-bundle-packs  leave the pack zips out of the APK (use once the games site is live: downloads then always come from baseUrl)
set -euo pipefail
dest="${1:?usage: $0 /path/to/android-ios [--no-bundle-packs]}"
bundle=1; [ "${2:-}" = "--no-bundle-packs" ] && bundle=0
here="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$here/tools/build-packs.py" >/dev/null
python3 "$here/tools/check.py"
python3 - "$here" "$dest" "$bundle" <<'PY'
import json, os, shutil, sys
here, dest, bundle = sys.argv[1], sys.argv[2], sys.argv[3] == "1"
games = json.load(open(os.path.join(here, "games", "games.json"), encoding="utf-8"))["games"]
assets = os.path.join(dest, "app", "src", "main", "assets")
for d in (os.path.join(assets, "games"), os.path.join(assets, "packs"), os.path.join(dest, "games-extra")):
    shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
shutil.copy(os.path.join(here, "games", "games.json"), os.path.join(assets, "games", "games.json"))
for g in games:
    src = os.path.join(here, "games", g["id"])
    if g["kind"] == "builtin":
        shutil.copytree(src, os.path.join(assets, "games", g["id"]))
    else:
        shutil.copytree(src, os.path.join(dest, "games-extra", g["id"]))
        if bundle:
            shutil.copy(os.path.join(here, "dist", "packs", g["id"] + ".zip"), os.path.join(assets, "packs", g["id"] + ".zip"))
# the browser preview reads the catalog from a script tag, which also works when the page is opened from disk
cat = json.load(open(os.path.join(here, "games", "games.json"), encoding="utf-8"))
open(os.path.join(dest, "games-extra", "catalog.js"), "w", encoding="utf-8").write("window.GAMES_CATALOG = " + json.dumps(cat, ensure_ascii=False) + ";\n")
print("Synced", len(games), "games to", dest)
PY
