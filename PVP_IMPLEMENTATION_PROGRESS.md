# PvP implementation progress — liquid-games (branch feature/pvp-world-games)

## Git state
- Base commit: d3a6a03d18b2e6b95e41174b75d5acdcaff4a7a4 (origin/main). Worktree: /home/user/liquid-games-pvp. Primary /home/user/liquid-games untouched (clean).
- Rules: no stage/commit/push/merge/PR/reset. Changes stay uncommitted.
- Companion: /home/user/android-ios-pvp (feature/pvp-world, base 9885446...).

## Verified Zeus facts (read-only inspection of large/eaglercraft-zeus.html, sha256 9bc7585e...3163, build 5aadecdd5d2b7ccf)
- TeaVM Wasm-GC port of modern Minecraft; client 107 MB raw Wasm, mesh 15 MB, integrated server 42 MB in a Worker.
- Wasm exports only `main` + TeaVM glue: no entity/bot/match hooks. Lua/Wasm mod system (mc.arch.zeus.*) exists in the CLIENT module only.
- Multiplayer uses Wisp transport; worlds in IndexedDB `worlds`/`filesystem` (origin appassets.androidplatform.net).
- Conclusion: server-authoritative bots cannot run inside Zeus singleplayer. Zeus is never modified.

## Architecture
engine/ (deterministic, pure JS) <- bots/ <- games/pvparena (UI) ; training/ and server/ reuse engine. See plan sections 2-12.

## DIRECTION CHANGE (user, after seeing screenshots)
The product must be REAL Minecraft (Zeus). Chosen route: a Zeus client-side Lua mod. Verified: Zeus boots to its menu in ~18 s in headless Chromium (Wasm-GC works), so the Lua API can be discovered empirically.
Known limits (unchanged): mods run in the client module only; the integrated server has none, so bots cannot be server-authoritative entities in singleplayer. Any bot behaviour in a mod is client-side = PARTIAL.
The standalone top-down game below is NOT Minecraft. It remains as the reusable engine/bots/training/server and a separate game.

## Status matrix (evidence = automated tests in this worktree, DESKTOP only)
| Item | Status | Evidence |
|---|---|---|
| Engine (determinism, modes, replay) | PASS DESKTOP-Node | engine/test 20/20 |
| Bot AI + difficulty ordering | PASS DESKTOP-Node | bots/test 18/18; Normal>Easy, Hard>Normal, Expert>Hard with 95% CI above 50% |
| Model validator (JS + independent Python) | PASS | models/test 8/8; training/test_validate.py 33 files, 0 disagreements |
| Off-device training (ES) | PASS DESKTOP | training/test 4/4; model beats Normal rule bot 61% [0.54-0.68] held-out; LOSES to Hard (3%) and Easy (27%): narrow specialist |
| Standalone game UI (landscape touch) | PASS DESKTOP-Chromium emulation | tools/test/pvparena.test.js 24/24 |
| Multiplayer server (authoritative) | PASS DESKTOP-Node | server/test 9/9; no in-game client (catalog rules) |
| Catalog entry + pack | PASS | tools/check.py OK; pack 164 KB |
| Zeus Lua PvP mod | NOT STARTED | next |
| Zeus world conversion | BLOCKED/NOT STARTED | needs IndexedDB export proof |
| Android 9 / 1 GB / physical device | NOT TESTED | no device, no emulator, no /dev/kvm |
| Android Kotlin (android-ios-pvp) | WRITTEN, NOT YET COMPILED/TESTED | see that repo's progress file |

## Phase status
Phases 0-4 and 6 done for the standalone product; Phase 5 Kotlin written but unverified; Phase 7/8 pending and now the main work (Zeus mod).

## Zeus source search (user lifted the "do not modify Zeus" rule and asked for a built-in PvP server, new or from a real world)
- Searched online. Found base source: https://github.com/wieawiheawie/Eaglercraft-26.2-source (shallow-cloned read-only to /home/user/wieawiheawie/...). It has target_teavm_wasm_gc (client), _server (singleplayer server worker), _mesh, platform code, 14.9k Java files. It does NOT contain mc.arch.zeus.* (0 files): Zeus's Lua/Wasm mod system, cloud saves and perf layer are not in it.
- Zeus mod API examples (client-side Lua only, MIT): https://github.com/MadanaSnake/eaglercraft-mods
- Build needs: the official Minecraft 26.2 client.jar (not obtainable from this sandbox), Java 25, ~10 GiB build budget, 30-45 min.
- No Zeus source found. Provenance/licensing of third-party forks of decompiled Mojang code is unverified.

## Zeus mod route: verified so far (see zeus-mod/FINDINGS.md)
Mod storage format and direct injection proven; Lua API mapped; a mod CAN add real buttons to the title screen. Arena/bot creation by commands, lobby screen, preinstall on first boot, LAN/relay: NOT YET TESTED.

## Zeus mod: world-creation button and in-world commands (verified, see zeus-mod/FINDINGS.md)
PASS DESKTOP-Chromium: "PvP Arena..." button on Create New World; custom lobby screen widgets render and report changes; in a cheats-on world commands run (gamemode, setblock, summon) and entities are readable.
LIMIT: mod cannot press vanilla buttons, so the player must set Allow Cheats ON and press Create. Not yet built: lobby with real options, arena builder, bot controller, scoring, LAN test, preinstall on first boot.

## Zeus mod preinstall (clean first boot) — PASS on DESKTOP-Chromium only
Boots A (fresh profile), B (reboot persistence), C (no clobber of foreign mod / user-disabled flag), D (late injection) all pass against the real Zeus build; see `zeus-mod/FINDINGS.md`. Android WebView injection via GamesActivity is NOT WRITTEN and NOT TESTED. Next: lobby + arena (plan steps 2-7). Nothing committed, staged or pushed.

## Zeus mod v0.2.0: lobby + Dojo arena + bots (PARTIAL) — DESKTOP-Chromium only
Lobby, arena build, gear, level-scaled husk bots, kill/death/win rules and quiet chat verified in headless Zeus (see `zeus-mod/FINDINGS.md`). Client-side only; not server-authoritative; most levels/modes/arenas/kits NOT TESTED; Android NOT TESTED. Nothing committed, staged or pushed.

## Zeus mod matrix (levels/modes/kits/arenas/persistence) — DESKTOP-Chromium only
Levels 1-5 HP, all four kits, both arenas, Duel win (3 kills) x2, Practice, settings persistence: PASS. Level behaviour beyond HP, FFA win by real combat, 8 bots exact count: NOT fully tested. Six defects fixed (spurious kills, bot overshoot, false start death, name-selector kill, no-op friendly-fire toggle, persistence test timing). An earlier "kills verified" claim was wrong and is corrected in `zeus-mod/FINDINGS.md`. Android NOT TESTED. Nothing committed, staged or pushed.

## Zeus mod v0.3.0: 7 arenas, real-world path, friend support (LAN) — DESKTOP-Chromium only
Arenas (7, y100-y230, 16x16 to 42x42): built/fought = PASS. Real world via Select World button + `/pvp home` + marker block untouched = PASS. Cheats-off abort = PASS. Friends/LAN: host-side scoreboard + pull-into-arena implemented, only the host-name path exercised; real LAN BLOCKED here (relay.eaglercraft.net returns 403 from the sandbox proxy) = NOT TESTED. Android NOT TESTED. Nothing committed, staged or pushed.

## Zeus mod v0.4.0: Team, Manhunt, Speedrun, Parkour, 10 arenas, LAN, storage — DESKTOP-Chromium only
Team (golem allies vs bots), Manhunt, Speedrun, Parkour (3 courses) and arenas 8-10 verified in real Zeus; 60+ offline Lua checks pass (`tools/lua-test.py`). Real LAN tested with the relay allowed: a mod-less guest joins by code, sees the server-side scoreboard and was teleported into the arena by the host's `/tp @a`; BUT Zeus pauses all mods while LAN is open, so mod logic is off during LAN (documented workflow). Storage measured: arena chunks cost ~2.4 MB per world once (now one shared site x=30000); cleanup does not free chunks. Not tested: human playthrough of parkour, a two-human match, Android. Nothing committed, staged or pushed.

## LAN spawn buttons + real-controls parkour — DESKTOP-Chromium only
LAN buttons (trigger objective + hidden command blocks + clickable chat) verified: typed, clicked, and by a mod-less LAN guest with cheats OFF. Parkour: all 3 courses completed with 0 falls using real held W+Ctrl and a mod autopilot that only rotates and jumps; the test found and fixed missing floor under ladders and an over-hard Hard course. Human playtest, a two-human match and Android remain NOT TESTED. Nothing committed, staged or pushed.

## Android injection + two-client LAN match
Zeus-only mod preinstall written for Android (PvpModInjector + GamesActivity hook + bundled asset), 127 JVM tests pass (10 new), APK builds with the asset; runtime on a device NOT TESTED. Two real clients over the real relay: guest joined and was placed in the arena by the server-side button, shared scoreboard showed the host's 3 kills; guest scored 0 in that run; automation is bots driving real clients, not humans. Earlier Kotlin storage classes now compile but still have no unit tests. Nothing committed, staged or pushed.

## v0.5 bots and close-out
Arena bots are now mannequins driven by a server-side command-block brain (see zeus-mod/FINDINGS.md "v0.5"). Final report: PVP_FINAL_REPORT.md.
