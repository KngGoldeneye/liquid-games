#!/usr/bin/env python3
"""Copies the shared PvP sources into the game folder. `--check` only verifies the copies are identical (used by tools/check.py and tests)."""
import os, sys, shutil
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PAIRS = [("engine/engine.js", "games/pvparena/engine.js"), ("engine/arenas.js", "games/pvparena/arenas.js"),
         ("bots/bots.js", "games/pvparena/bots.js"), ("models/models.js", "games/pvparena/models.js")]
def main():
    check = "--check" in sys.argv; bad = 0
    for src, dst in PAIRS:
        s, d = os.path.join(ROOT, src), os.path.join(ROOT, dst)
        same = os.path.isfile(d) and open(s, "rb").read() == open(d, "rb").read()
        if check:
            if not same: print(f"ERROR: {dst} is not an exact copy of {src}. Run python3 tools/sync-pvp.py"); bad += 1
        elif not same: shutil.copyfile(s, d); print("copied", dst)
    return 1 if bad else 0
if __name__ == "__main__": sys.exit(main())
