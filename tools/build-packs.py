#!/usr/bin/env python3
"""Builds dist/packs/<id>.zip for every downloadable game and records its size and sha256 in games/games.json.
Run from anywhere:  python3 tools/build-packs.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from packlib import ROOT, GAMES, build_pack, fingerprint

path = os.path.join(GAMES, "games.json")
data = json.load(open(path, encoding="utf-8"))
out = os.path.join(ROOT, "dist", "packs")
os.makedirs(out, exist_ok=True)
for g in data["games"]:
    if g.get("kind") != "pack":
        continue
    blob = build_pack(g["id"])
    size, sha = fingerprint(blob)
    open(os.path.join(out, g["id"] + ".zip"), "wb").write(blob)
    g["size"], g["sha256"] = size, sha
    print(f"{g['id']:12s} {size:7d} bytes  {sha[:12]}")
with open(path, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, indent=2)
    f.write("\n")
