# Liquid Games relay

A tiny message relay for online rooms (2 to 4 players). It keeps nothing on disk, never looks inside a message, caps rooms, message size and
message rate, and forgets a room when its last player leaves. The games only send moves ("column 3"), never anything personal.

You need to run it somewhere that has an `https` address, because the launcher connects with `wss://`.

## Easiest: Render (free)

1. Open <https://render.com/deploy?repo=https://github.com/KngGoldeneye/liquid-games> and sign in (a free account is enough).
2. Accept the settings (they come from `render.yaml`) and press **Apply**. After a minute the service shows an address like
   `https://liquid-games-relay-xxxx.onrender.com`.
3. In the Games app, tap the gear icon and paste the same address with `wss://` at the front:
   `wss://liquid-games-relay-xxxx.onrender.com`, then **Save**.

The free plan sleeps when nobody uses it, so the first online game after a quiet spell can take about 30 seconds to start.

## Other hosts

- **Any container host** (Fly.io, Koyeb, Cloud Run, ...): build `relay/Dockerfile`. It listens on `$PORT`.
- **Your own machine or VPS**: `cd relay && npm install && PORT=8080 node server.js`, and put an HTTPS reverse proxy (Caddy, nginx) in front of it.
- **Same Wi-Fi, no internet**: run it on any computer on the network and use `ws://192.168.x.x:8080`.

## Check that it works

Open the service address in a browser: it answers `liquid-games relay: ok`.
