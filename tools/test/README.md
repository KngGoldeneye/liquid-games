# Game tests

Browser tests for the games. They need Node 18+ and Playwright, and the relay's packages:

```bash
npm install --no-save playwright && npx playwright install chromium
(cd relay && npm install)
node tools/test/layout.test.js     # nothing sticks out of the screen at 480x854, 480x720, 360x640 and 320x568
node tools/test/play.test.js       # game rules, and online rooms of 2 and 3 players through the relay
python3 tools/check.py             # catalog, packs and rules (no network use outside online games)
```

`play.test.js` starts the relay on port 8099 by itself.
