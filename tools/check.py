#!/usr/bin/env python3
"""Checks games/games.json and every game folder. Run from the repo root: python3 tools/check.py"""
import json, os, re, sys

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "games")
errors = []
try:
    data = json.load(open(os.path.join(root, "games.json"), encoding="utf-8"))
except Exception as e:
    sys.exit(f"games.json is not valid JSON: {e}")

ids = set()
for g in data.get("games", []):
    gid = g.get("id", "?")
    for key in ("id", "title", "subtitle", "icon", "color1", "color2", "entry"):
        if not g.get(key):
            errors.append(f"{gid}: missing '{key}'")
    if gid in ids:
        errors.append(f"{gid}: duplicate id")
    ids.add(gid)
    if not re.fullmatch(r"[a-z0-9-]+", gid):
        errors.append(f"{gid}: id must be lowercase letters, digits and dashes")
    for key in ("color1", "color2"):
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", g.get(key, "")):
            errors.append(f"{gid}: {key} must look like #34c759")
    entry = g.get("entry", "")
    if entry.startswith("/") or ".." in entry or ":" in entry:
        errors.append(f"{gid}: entry must be a plain relative path")
    elif not entry.startswith(gid + "/"):
        errors.append(f"{gid}: entry must live in the game's own folder ({gid}/...)")
    elif not os.path.isfile(os.path.join(root, entry)):
        errors.append(f"{gid}: entry file '{entry}' does not exist")

# the launcher blocks all network access for games, so a game must not depend on any
for folder in sorted(os.listdir(root)):
    d = os.path.join(root, folder)
    if not os.path.isdir(d):
        continue
    if folder not in ids:
        errors.append(f"{folder}/: folder is not listed in games.json")
    for base, _, files in os.walk(d):
        for f in files:
            if f.lower().endswith((".html", ".js", ".css", ".json", ".svg")):
                text = open(os.path.join(base, f), encoding="utf-8", errors="ignore").read()
                if re.search(r"https?://", text) or re.search(r"\bfetch\(|XMLHttpRequest|WebSocket", text):
                    errors.append(f"{os.path.relpath(os.path.join(base, f), root)}: uses the network (not allowed)")

if errors:
    print("\n".join("ERROR: " + e for e in errors))
    sys.exit(1)
print(f"OK: {len(ids)} games")
