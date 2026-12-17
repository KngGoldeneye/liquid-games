#!/usr/bin/env python3
"""Checks games/games.json and every game folder. Run from the repo root: python3 tools/check.py"""
import hashlib, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from packlib import ROOT, GAMES, build_pack, fingerprint

errors = []
try:
    data = json.load(open(os.path.join(GAMES, "games.json"), encoding="utf-8"))
except Exception as e:
    sys.exit(f"games.json is not valid JSON: {e}")

if data.get("version") != 2:
    errors.append("games.json: version must be 2")
base = data.get("baseUrl", "")
if base and not base.startswith("https://"):
    errors.append("baseUrl must be empty or an https:// address")
if base and not base.endswith("/"):
    errors.append("baseUrl must end with /")

relay = data.get("relay", "")
if relay and not (relay.startswith("wss://") and " " not in relay and len(relay) < 200):
    errors.append("relay must be empty or a wss:// address")

shared_net = open(os.path.join(ROOT, "shared", "net.js"), "rb").read()
ids = set()
for g in data.get("games", []):
    gid = g.get("id", "?")
    for key in ("id", "title", "subtitle", "description", "icon", "color1", "color2", "entry", "category", "kind"):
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
    if g.get("category") not in ("Arcade", "Puzzle", "Together"):
        errors.append(f"{gid}: category must be Arcade, Puzzle or Together")
    pl = g.get("players", {})
    if not (isinstance(pl.get("min"), int) and isinstance(pl.get("max"), int) and 1 <= pl["min"] <= pl["max"] <= 4):
        errors.append(f"{gid}: players needs min/max between 1 and 4")
    modes = g.get("modes", [])
    if not modes or any(m not in ("solo", "local", "online") for m in modes):
        errors.append(f"{gid}: modes must be a list of solo, local, online")
    if ("online" in modes) != bool(g.get("net")):
        errors.append(f"{gid}: net must be true exactly when modes contains 'online'")
    if pl.get("max", 1) > 1 and "solo" in modes and len(modes) == 1:
        errors.append(f"{gid}: a multiplayer game cannot be solo only")
    entry = g.get("entry", "")
    if entry.startswith("/") or ".." in entry or ":" in entry:
        errors.append(f"{gid}: entry must be a plain relative path")
    elif not entry.startswith(gid + "/"):
        errors.append(f"{gid}: entry must live in the game's own folder ({gid}/...)")
    elif g.get("kind") != "large" and not os.path.isfile(os.path.join(GAMES, entry)):
        errors.append(f"{gid}: entry file '{entry}' does not exist")
    if g.get("kind") not in ("builtin", "pack", "large"):
        errors.append(f"{gid}: kind must be builtin, pack or large")
    if g.get("kind") == "pack":
        if g.get("pack") != f"packs/{gid}.zip":
            errors.append(f"{gid}: pack must be 'packs/{gid}.zip'")
        elif os.path.isdir(os.path.join(GAMES, gid)):
            size, sha = fingerprint(build_pack(gid))
            if g.get("size") != size or g.get("sha256") != sha:
                errors.append(f"{gid}: size/sha256 are out of date. Run python3 tools/build-packs.py")
            if size > 5 * 1024 * 1024:
                errors.append(f"{gid}: pack is over 5 MB")
    if g.get("kind") == "large":
        large_path = g.get("large", "")
        expected_path = f"large/{gid}.html"
        if large_path != expected_path:
            errors.append(f"{gid}: large must be '{expected_path}'")
        elif not os.path.isfile(os.path.join(ROOT, large_path)):
            errors.append(f"{gid}: large download file '{large_path}' does not exist")
        else:
            large_file = os.path.join(ROOT, large_path)
            size = os.path.getsize(large_file)
            with open(large_file, "rb") as f:
                sha = hashlib.sha256(f.read()).hexdigest()
            if size <= 0 or size > 100 * 1024 * 1024:
                errors.append(f"{gid}: large download must be between 1 byte and 100 MB")
            if g.get("size") != size or g.get("sha256") != sha:
                errors.append(f"{gid}: large size/sha256 do not match '{large_path}'")
    if g.get("net") and g.get("kind") != "large":
        p = os.path.join(GAMES, gid, "net.js")
        if not os.path.isfile(p) or open(p, "rb").read() != shared_net:
            errors.append(f"{gid}: net.js must be an exact copy of shared/net.js")
    lob = os.path.join(GAMES, gid, "lobby.js")
    if os.path.isfile(lob):
        if open(lob, "rb").read() != open(os.path.join(ROOT, "shared", "lobby.js"), "rb").read():
            errors.append(f"{gid}: lobby.js must be an exact copy of shared/lobby.js")
        if not g.get("net"):
            errors.append(f"{gid}: a game with lobby.js must be an online game (net: true)")

# The launcher blocks the network for games that don't declare "online", so a game must not depend on it.
for folder in sorted(os.listdir(GAMES)):
    d = os.path.join(GAMES, folder)
    if not os.path.isdir(d):
        continue
    if folder not in ids:
        errors.append(f"{folder}/: folder is not listed in games.json")
    net_game = any(g.get("id") == folder and g.get("net") for g in data.get("games", []))
    for base_dir, _, files in os.walk(d):
        for f in files:
            if f.lower().endswith((".html", ".js", ".css", ".json", ".svg")):
                rel = os.path.relpath(os.path.join(base_dir, f), GAMES)
                text = open(os.path.join(base_dir, f), encoding="utf-8", errors="ignore").read()
                if re.search(r"https?://", text):
                    errors.append(f"{rel}: contains an http(s) address (not allowed)")
                if re.search(r"\bfetch\(|XMLHttpRequest|\bimportScripts\(|navigator\.sendBeacon", text):
                    errors.append(f"{rel}: uses the network directly (not allowed)")
                if re.search(r"WebSocket|EventSource", text) and not (net_game and f == "net.js"):
                    errors.append(f"{rel}: only net.js of an online game may open connections")
                if re.search(r"\beval\(|new Function\(|document\.write\(", text):
                    errors.append(f"{rel}: eval/new Function/document.write are not allowed")

# PvP Arena ships copies of the shared engine/bots/models sources; they must stay identical to the originals.
import subprocess
_r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "sync-pvp.py"), "--check"], capture_output=True, text=True)
if _r.returncode != 0:
    errors.extend(l.replace("ERROR: ", "") for l in _r.stdout.splitlines() if l.strip())

if errors:
    print("\n".join("ERROR: " + e for e in errors))
    sys.exit(1)
print(f"OK: {len(ids)} games ({sum(1 for g in data['games'] if g.get('kind') in ('pack', 'large'))} downloadable)")
