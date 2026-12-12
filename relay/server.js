// Liquid Games relay: passes small JSON messages between the 2 to 4 people in one room. It keeps nothing on disk,
// never looks inside a message and forgets a room when its last player leaves.
//
//   cd relay && npm install && node server.js            (PORT defaults to 8080)
//
// Put it behind HTTPS/WSS (any free host that runs Node works) and paste the wss:// address into Games > Settings.
const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const MAX_ROOMS = 2000, MAX_PER_IP = 8, MAX_MSG = 2048, MSGS_PER_SEC = 20, ROOM_IDLE_MS = 2 * 60 * 60 * 1000;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';          // no 0/O/1/I
const rooms = new Map();                                       // code -> { n, seats: [ws|null], touched }
const perIp = new Map();

const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('liquid-games relay: ok\n'); });
const wss = new WebSocketServer({ server, maxPayload: MAX_MSG });

const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const present = r => r.seats.filter(Boolean).length;
const newCode = () => { for (let i = 0; i < 50; i++) { let c = ''; for (let k = 0; k < 5; k++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]; if (!rooms.has(c)) return c; } return null; };

wss.on('connection', (ws, req) => {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if ((perIp.get(ip) || 0) >= MAX_PER_IP) { ws.close(1013); return; }
  perIp.set(ip, (perIp.get(ip) || 0) + 1);
  let room = null, seat = -1, tokens = MSGS_PER_SEC, joinedBy = setTimeout(() => ws.close(), 10000);
  const refill = setInterval(() => { tokens = MSGS_PER_SEC; }, 1000);

  const leave = () => {
    if (room) {
      room.seats[seat] = null;
      const left = present(room);
      if (left === 0) { for (const [c, r] of rooms) if (r === room) rooms.delete(c); }
      else room.seats.forEach(s => s && send(s, { t: 'players', players: left }));
    }
    room = null;
  };
  const enter = (code, r, id) => {
    room = r; seat = id; r.seats[id] = ws; r.touched = Date.now(); clearTimeout(joinedBy);
    const n = present(r);
    send(ws, { t: id === 0 && n === 1 ? 'created' : 'joined', code, id, n: r.n, players: n });
    r.seats.forEach(s => s && s !== ws && send(s, { t: 'players', players: n }));
  };

  ws.on('message', raw => {
    if (--tokens < 0) return;                                   // flood: drop
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (m.t === 'ping') return;
    if (!room) {
      if (m.t === 'create') {
        if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', m: 'The server is full. Try again later.' });
        const code = newCode(); if (!code) return send(ws, { t: 'error', m: 'No room codes free.' });
        const r = { n: Math.max(2, Math.min(4, m.n | 0 || 2)), seats: [], touched: Date.now() };
        r.seats.length = r.n; r.seats.fill(null); rooms.set(code, r); enter(code, r, 0);
      } else if (m.t === 'join') {
        const code = String(m.code || '').toUpperCase(); const r = rooms.get(code);
        if (!r) return send(ws, { t: 'error', m: 'No room with that code.' });
        const id = r.seats.indexOf(null);
        if (id < 0) return send(ws, { t: 'error', m: 'That room is full.' });
        enter(code, r, id);
      }
      return;
    }
    if (m.t === 'msg') {
      room.touched = Date.now();
      const out = JSON.stringify({ t: 'msg', from: seat, d: m.d });
      room.seats.forEach((s, i) => { if (s && i !== seat && s.readyState === 1) s.send(out); });
    }
  });
  ws.on('close', () => { clearTimeout(joinedBy); clearInterval(refill); leave(); const c = (perIp.get(ip) || 1) - 1; if (c <= 0) perIp.delete(ip); else perIp.set(ip, c); });
  ws.on('error', () => {});
});

setInterval(() => { const now = Date.now(); for (const [c, r] of rooms) if (now - r.touched > ROOM_IDLE_MS) { r.seats.forEach(s => s && s.close()); rooms.delete(c); } }, 10 * 60 * 1000);
server.listen(PORT, () => console.log('liquid-games relay on :' + PORT));
