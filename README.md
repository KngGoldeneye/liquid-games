# Liquid Games

Small HTML5 games for the **Games** app inside the [Liquid Home launcher](https://github.com/KngGoldeneye/android-ios/preview_3inch.html).
A game is a folder with an `index.html`. The launcher plays it full-screen in a locked-down web view, so there is nothing to
install and no other app is started. (Android can't run one APK inside another, which is why these are web games.)

## Games

| Game | Players | Where | Kind |
|---|---|---|---|
| Snake | 1 | offline | built in |
| Tiles | 1 | offline | built in |
| Memory | 1 | offline | built in |
| Minesweeper | 1 | offline | download |
| Sudoku (Easy / Medium / Hard, always one solution) | 1 | offline | download |
| Lights Out | 1 | offline | download |
| Slide 15 | 1 | offline | download |
| Breakout | 1 | offline | download |
| Tic-Tac-Toe | 2 | one phone or online | download |
| Connect Four | 2 | one phone or online | download |
| Reversi | 2 | one phone or online | download |
| Mancala | 2 | one phone or online | download |
| Dots & Boxes | 2 to 4 | one phone or online | download |
| Snakes & Ladders | 2 to 4 | one phone or online | download |
| Pong | 2 | one phone | download |
| Air Hockey | 2 | one phone | download |
| Ping Pong | 2 | one phone | download |
| 8-Ball Pool (groups, fouls, ball in hand) | 2 | one phone | download |
| Chess (castling, en passant, promotion, check and mate, undo) | 2 | one phone | download |
| Checkers (forced jumps, multi-jumps, kings) | 2 | one phone | download |
| Archery (sway, breath hold, wind) | 2 | one phone | download |
| Mini Golf (9 holes) | 1 to 4 | one phone | download |
| Solitaire (Klondike) | 1 | offline | download |
| Hangman | 1 | offline | download |
| Word Guess (any five letters are accepted; the hidden word comes from a list of 462) | 1 | offline | download |
| Ball Run | 1 | offline | download |
| Quick Draw | 2 to 4 | one phone | download |

All of these are original code. The game list was inspired by classic public-domain games and by browsing open-source game collections
(for example the MIT-licensed [wavde/games](https://github.com/wavde/games)); no code was copied from them. If you ever do bring in code from
another project, keep its licence text and credit it in a `NOTICE` file next to the game.

**Built in** games ship inside the launcher's APK. **Download** games are packs (a small zip each) that the Games app fetches
only when you tap *Get* and deletes when you tap *Remove*, so they take no space until you want them.

## Layout

```
games/
  games.json            the catalog the Games app reads (version 2)
  <id>/index.html       one folder per game
  connect4/net.js       online games also carry a copy of shared/net.js
shared/net.js           the small room client online games use
shared/lobby.js         the start menu + online-room screens that multiplayer games share (copy it into the game folder, with net.js)
relay/                  the message relay for online rooms (Node, no database)
tools/
  check.py              validates the catalog, the packs and the rules below (runs in GitHub Actions)
  build-packs.py        builds dist/packs/<id>.zip and records each pack's size and sha256 in games.json
  sync-to-launcher.sh   copies everything the launcher and its browser preview need
  test/                 browser tests (layout at small screens, game rules, online rooms)
```

## Add a game

1. Make `games/<id>/` (lowercase letters, digits, dashes) with an `index.html`.
2. Add an entry to `games/games.json`:

   ```json
   { "id": "mygame", "title": "My Game", "subtitle": "One line.", "description": "A sentence or two for the detail page.",
     "icon": "🎯", "color1": "#ff9f0a", "color2": "#c93400", "entry": "mygame/index.html", "category": "Arcade",
     "players": { "min": 1, "max": 1 }, "modes": ["solo"], "net": false,
     "kind": "pack", "pack": "packs/mygame.zip", "size": 0, "sha256": "", "featured": false }
   ```
   `category` is Arcade, Puzzle or Together. `modes` is any of `solo`, `local` (one phone), `online`. `kind` is `builtin`
   (ships in the APK, keep these tiny) or `pack` (downloaded on demand).
3. `python3 tools/build-packs.py` (fills in `size` and `sha256`), then `python3 tools/check.py`.
4. `tools/sync-to-launcher.sh /path/to/android-ios`, then build the launcher.

## Rules for a game

- **Self-contained.** HTML, CSS, JS and images in the game's own folder, relative paths only. Allowed file types: html, js, css,
  json, png, jpg, webp, gif, svg, mp3, ogg, wav, woff2, txt.
- **No network**, except online games (`"net": true`, `"online"` in `modes`), which may only talk through `net.js`.
  The checker rejects `http(s)://`, `fetch`, `XMLHttpRequest`, `WebSocket`, `eval` and friends everywhere else.
- **Phone first.** Portrait, and it has to fit **320 x 568 up to 480 x 854**, including the launcher's 3-inch mini phone (480 x 854).
  Leave about 56 px free at the top for the status bar and the "Games" button. Buttons at least 44 px. `tools/test/layout.test.js` checks that
  nothing sticks out at four sizes.
- **Easy on the battery and the processor.**
  - Nothing runs while nothing happens: no always-on animation loop. Turn-based games are event-driven.
  - A real-time loop (Pong) runs only during a rally, at 30 fps (20 fps when `LiquidHost.lowPower()` says battery saver is on), as a timer
    that stops on a point, on game over and when the page is hidden.
  - Use CSS transforms for animation and keep animations short and finite (no infinite CSS animations).
  - The launcher also pauses all page timers whenever the Games app leaves the screen.
- **Scores:** `localStorage` works and is kept.
- **Old web views:** the phone's web view may be old. Avoid very new APIs or add a fallback (see `rr()` in `snake`).
- **Your own work only.** Don't copy other people's code, art or sounds unless the licence allows it.

## Online play

Turn-based games can offer online rooms of 2 to 4 people through `shared/net.js` (copy it into the game folder as `net.js`):
one player creates a room and gets a 5-letter code, friends join with it, and moves are passed along by the relay.
The relay (`relay/server.js`) keeps nothing on disk, never looks inside messages, caps rooms, message size and message rate, and forgets a
room when its last player leaves. It needs somewhere to run: any free Node host works (put it behind HTTPS so the address is `wss://`).
The address of the relay that is running now is in `games/games.json` (`relay`), and it ships as the app's default, so online buttons work with no setup; to use your own,
open the gear icon in the Games app and paste its `wss://` address. Without one, online buttons explain what is missing and everything
still works on one phone.

## Downloads and where they come from

The launcher fetches packs from `baseUrl` in `games/games.json` (https only): **https://knggoldeneye.github.io/liquid-games/**. Every push to `main`
runs `.github/workflows/pages.yml`, which checks the games, builds the packs and publishes:

- `games.json`: the catalog. The launcher re-reads it when the Games app opens, so a new game appears without a new APK.
- `packs/<id>.zip`: the downloads.
- `play/<id>/`: every game, playable in a browser (the home page lists them).

The launcher checks every download against the size and sha256 in the catalog, only unpacks safe, allowed files into its own games folder, and
keeps your old copy if an update fails. To ship a new game: add it (see above), run `python3 tools/build-packs.py`, commit and push to `main`.

## Online rooms

Online games need the relay in `relay/` to be running somewhere. See `relay/README.md` (one-click deploy on Render, or any container host).
