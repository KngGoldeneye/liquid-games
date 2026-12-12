# Liquid Games

Small HTML5 games for the **Games** app inside the [Liquid Home launcher](https://github.com/KngGoldeneye/android-ios).

A game here is just a folder with an `index.html`. The launcher opens it full-screen in a locked-down web view,
so there is nothing to install and no other app is started.

## Games

| Game | What it is |
|---|---|
| `snake` | Swipe to steer, eat, grow, don't crash |
| `tiles` | Slide and merge equal tiles |
| `memory` | Flip cards and find the pairs |

## Layout

```
games/
  games.json        the list the Games app reads
  snake/index.html  one folder per game
  tiles/index.html
  memory/index.html
tools/
  check.py          validates games.json and every game (also runs in GitHub Actions)
  sync-to-launcher.sh   copies games/ into the launcher's app/src/main/assets/games
```

## Add a game

1. Make a folder `games/<id>/` (lowercase letters, digits and dashes) with an `index.html`.
2. Add an entry to `games/games.json`:

   ```json
   { "id": "mygame", "title": "My Game", "subtitle": "One line about it.", "icon": "🎯",
     "color1": "#ff9f0a", "color2": "#c93400", "entry": "mygame/index.html" }
   ```
3. Run `python3 tools/check.py`.
4. To ship it in the launcher, run `tools/sync-to-launcher.sh /path/to/android-ios` and build the app.

## Rules for a game

- **Self-contained.** Put the HTML, CSS, JS and any images in the game's own folder. Use relative paths.
- **No network.** The launcher blocks all network access for games, and the checker rejects `http(s)://`, `fetch`,
  `XMLHttpRequest` and `WebSocket`.
- **Made for a phone in portrait**, around 480 x 854. Use touch/pointer events (and keys if you like, for testing on a PC);
  leave about 56 px free at the top for the status bar and the launcher's "Games" button.
- **Scores:** `localStorage` works and is kept between plays.
- **Old web views:** the phone's web view may be old. Avoid very new APIs, or add a fallback (see `rr()` in `snake`).
- **Your own work only.** Don't copy other people's code, art or sounds unless the licence allows it.

## Try a game in a browser

Open `games/<id>/index.html` directly, or serve the folder (`python3 -m http.server`) and use your browser's phone mode.
