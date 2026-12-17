#!/usr/bin/env node
'use strict';
/*
 * PvP Arena authoritative server. Runs the same engine and bots as the game; clients send INPUTS only and receive snapshots.
 * Scores, hits and results exist only here. Binds to 127.0.0.1 by default; for friends over the internet put it behind a TLS proxy (wss://).
 * It speaks its own protocol: no Minecraft or Eaglercraft server understands it, and it does not speak theirs.
 *   node server/server.js [--port 8787] [--host 127.0.0.1]
 */
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const E = require('../engine/engine.js'), A = require('../engine/arenas.js'), B = require('../bots/bots.js');

const DEFAULT_LIMITS = {
  maxMessageBytes: 2048, msgPerSec: 60, burst: 120, maxConnections: 200, perIp: 8, maxRooms: 50, maxHumans: 4, maxSpectators: 8, idleMs: 60000,
  lobbyIdleMs: 300000, reconnectGraceMs: 30000, violationLimit: 10, banMs: 60000, maxBufferedBytes: 262144, snapEveryTicks: 2, roomPasswordMax: 16
};
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const ROOM_MODES = ['duel', 'ffa', 'tdm', 'custom'];
const DIFFS = ['easy', 'normal', 'hard', 'expert'];

function cleanName(s) { if (typeof s !== 'string') return null; s = s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim(); return s.length >= 1 && s.length <= 24 ? s : null; }
function hashPw(pw, salt) { return crypto.createHash('sha256').update(salt).update(pw).digest(); }
function genCode(rooms) { for (let t = 0; t < 50; t++) { let c = ''; const b = crypto.randomBytes(5); for (let i = 0; i < 5; i++) c += ALPHABET[b[i] % ALPHABET.length]; if (!rooms.has(c)) return c; } return null; }
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

class Room {
  constructor(code, cfg, hostName, pwHash, salt, limits) {
    this.code = code; this.cfg = cfg; this.limits = limits; this.pw = pwHash; this.salt = salt; this.players = []; this.spectators = new Set(); this.state = null; this.dir = null;
    this.status = 'lobby'; this.lastActive = Date.now(); this.nextId = 1; this.inputs = {}; this.hostToken = null;
  }
  humans() { return this.players.filter((p) => !p.converted); }
  send(ws, msg) { if (ws.readyState === 1 && ws.bufferedAmount <= this.limits.maxBufferedBytes) ws.send(JSON.stringify(msg)); else if (ws.bufferedAmount > 4 * this.limits.maxBufferedBytes) ws.terminate(); }
  broadcast(msg, onlySnap) { const s = JSON.stringify(msg); const all = this.players.map((p) => p.ws).concat([...this.spectators]); for (const ws of all) if (ws && ws.readyState === 1) { if (ws.bufferedAmount <= this.limits.maxBufferedBytes) ws.send(s); else if (ws.bufferedAmount > 4 * this.limits.maxBufferedBytes) ws.terminate(); } }
  lobbyMsg() { return { t: 'lobby', code: this.code, status: this.status, mode: this.cfg.mode, arena: this.cfg.arena, bots: this.cfg.bots, difficulty: this.cfg.difficulty, locked: !!this.pw, players: this.players.map((p) => ({ id: p.id, name: p.name, host: p.token === this.hostToken, connected: !!p.ws })), spectators: this.spectators.size }; }
  // builds the engine match from the lobby: humans first, bots fill the remaining slots
  buildConfig() {
    const parts = [], hs = this.players.filter((p) => !p.left);
    hs.forEach((p, i) => parts.push({ id: i + 1, name: p.name, kind: 'human', team: (i % 2) + 1 }));
    const want = this.cfg.mode === 'duel' ? 2 : Math.max(this.cfg.mode === 'tdm' ? 4 : 3, hs.length + this.cfg.bots);
    while (parts.length < want && parts.length < 8) { const n = parts.length + 1; parts.push({ id: n, name: 'Bot ' + (n - hs.length), kind: 'bot', difficulty: this.cfg.difficulty, team: (n % 2) + 1 }); }
    hs.forEach((p, i) => { p.entityId = i + 1; });
    const cfg = { mode: this.cfg.mode, arena: this.cfg.arena, seed: (crypto.randomBytes(4).readInt32LE(0)), participants: parts };
    if (this.cfg.rules) cfg.rules = this.cfg.rules;
    return cfg;
  }
  start() {
    const cfg = this.buildConfig(), arena = A.byId(this.cfg.arena), v = E.validateConfig(cfg, (id) => id === arena.id);
    if (!v.ok) return v.errors[0];
    this.state = E.createMatch(cfg, arena); E.start(this.state); this.status = 'running'; this.inputs = {}; this.rebuildDirector(); this.broadcast(this.lobbyMsg());
    this.broadcast({ t: 'start', config: { mode: cfg.mode, arena: cfg.arena, participants: cfg.participants.map((p) => ({ id: p.id, name: p.name, kind: p.kind, team: p.team })), seed: cfg.seed } });
    for (const p of this.players) if (p.ws) this.send(p.ws, { t: 'you', id: p.entityId });
    return null;
  }
  rebuildDirector() {
    const spec = { bots: {} }; for (const e of this.state.entities) { const p = this.players.find((x) => x.entityId === e.id); if (!p) spec.bots[e.id] = e.difficulty || this.cfg.difficulty; else if (p.converted) spec.bots[e.id] = 'normal'; }
    this.dir = B.createDirector(this.state, spec, { maxDecisionsPerTick: 4, pathsPerTick: 3 });
  }
  tick(now) {
    const st = this.state; if (!st || this.status !== 'running') return;
    const inputs = st.status === 'running' ? this.dir.inputs(st) : null;
    if (inputs) for (const p of this.players) if (!p.converted && p.entityId && this.inputs[p.entityId]) inputs[p.entityId] = this.inputs[p.entityId];   // sanitised again inside the engine
    if (this.limits.record && st.status === 'running') { this.rec = this.rec || { inputs: [] }; this.rec.inputs[st.tick] = JSON.parse(JSON.stringify(inputs)); }   // test hook: lets a test replay the match locally
    E.step(st, inputs);
    if (st.status === 'ended') { this.status = 'ended'; this.broadcast({ t: 'snap', s: E.snapshot(st) }); this.broadcast({ t: 'end', result: st.result }); this.broadcast(this.lobbyMsg()); this.lastActive = now; return; }
    if (st.tick % this.limits.snapEveryTicks === 0 || st.status === 'countdown') this.broadcast({ t: 'snap', s: E.snapshot(st) });
    for (const p of this.players) if (!p.converted && !p.ws && p.dropAt && now - p.dropAt > this.limits.reconnectGraceMs) { p.converted = true; this.rebuildDirector(); this.broadcast({ t: 'note', msg: p.name + ' left; a bot took over' }); }
  }
}

function createServer(opts) {
  opts = opts || {}; const L = Object.assign({}, DEFAULT_LIMITS, opts.limits || {});
  const wss = new WebSocketServer({ port: opts.port === undefined ? 8787 : opts.port, host: opts.host || '127.0.0.1', maxPayload: L.maxMessageBytes, perMessageDeflate: false });
  const rooms = new Map(), bans = new Map(), ipCount = new Map(); let connections = 0, closed = false;
  const stats = { connections: 0, rejected: 0, violations: 0, bans: 0, messages: 0, roomsCreated: 0 };
  const timer = setInterval(() => { const now = Date.now(); for (const [code, r] of rooms) { r.tick(now); if (r.status !== 'running' && now - r.lastActive > L.lobbyIdleMs) { rooms.delete(code); r.broadcast({ t: 'err', msg: 'room closed (idle)' }); } else if (!r.players.some((p) => p.ws) && !r.spectators.size && now - r.lastActive > L.reconnectGraceMs * 2) rooms.delete(code); } }, 50);

  function violate(ws, why) { stats.violations++; ws.violations = (ws.violations || 0) + 1; ws.lastViolation = why; const now = Date.now(); ws.vwin = (ws.vwin || []).filter((t) => now - t < 10000); ws.vwin.push(now);
    if (ws.vwin.length >= L.violationLimit) { bans.set(ws.ip, now + L.banMs); stats.bans++; ws.close(1008, 'too many invalid messages'); } }
  const reply = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  const err = (ws, msg) => reply(ws, { t: 'err', msg });

  wss.on('connection', (ws, req) => {
    const ip = (req.socket.remoteAddress || '?'); const now = Date.now();
    if ((bans.get(ip) || 0) > now) { ws.close(1008, 'banned'); stats.rejected++; return; }
    if (connections >= L.maxConnections || (ipCount.get(ip) || 0) >= L.perIp) { ws.close(1013, 'busy'); stats.rejected++; return; }
    connections++; stats.connections++; ipCount.set(ip, (ipCount.get(ip) || 0) + 1); ws.ip = ip; ws.tokens = L.burst; ws.refill = now; ws.alive = true; ws.room = null; ws.player = null; ws.lastMsg = now;
    const idle = setInterval(() => { if (Date.now() - ws.lastMsg > L.idleMs) ws.terminate(); }, 5000);
    ws.on('close', () => { clearInterval(idle); connections--; ipCount.set(ip, Math.max(0, (ipCount.get(ip) || 1) - 1));
      const r = ws.room; if (r) { if (ws.player && ws.player.ws === ws) { ws.player.ws = null; ws.player.dropAt = Date.now(); if (ws.player.entityId) delete r.inputs[ws.player.entityId]; r.broadcast(r.lobbyMsg()); } r.spectators.delete(ws); r.lastActive = Date.now(); } });
    ws.on('error', () => {});
    ws.on('message', (data, isBinary) => {
      const t = Date.now(); ws.tokens = Math.min(L.burst, ws.tokens + (t - ws.refill) * L.msgPerSec / 1000); ws.refill = t; ws.lastMsg = t;
      if (isBinary) return violate(ws, 'binary');
      if (ws.tokens < 1) return violate(ws, 'rate'); ws.tokens--; stats.messages++;
      let m; try { m = JSON.parse(data.toString('utf8')); } catch (e) { return violate(ws, 'json'); }
      if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.t !== 'string') return violate(ws, 'shape');
      handle(ws, m);
    });
  });

  function handle(ws, m) {
    const r = ws.room;
    switch (m.t) {
      case 'ping': return reply(ws, { t: 'pong' });
      case 'create': {
        if (r) return err(ws, 'already in a room'); if (rooms.size >= L.maxRooms) return err(ws, 'server is full');
        const name = cleanName(m.name); if (!name) return violate(ws, 'name');
        const mode = ROOM_MODES.includes(m.mode) ? m.mode : null, arena = typeof m.arena === 'string' && A.byId(m.arena) ? m.arena : null;
        if (!mode || !arena) return violate(ws, 'config');
        if (m.bots !== undefined && !isInt(m.bots, 0, 6)) return violate(ws, 'config'); if (m.difficulty !== undefined && !DIFFS.includes(m.difficulty)) return violate(ws, 'config');
        const bots = m.bots === undefined ? 1 : m.bots, diff = m.difficulty === undefined ? 'normal' : m.difficulty;
        let rules; if (m.rules !== undefined) { const lim = { fragLimit: [0, 50], timeSec: [0, 900], respawnSec: [0, 10], lives: [0, 10] }; rules = {}; if (!m.rules || typeof m.rules !== 'object') return violate(ws, 'rules'); for (const k of Object.keys(m.rules)) { if (!lim[k] || !isInt(m.rules[k], lim[k][0], lim[k][1])) return violate(ws, 'rules'); rules[k] = m.rules[k]; } }
        let pwHash = null, salt = null; if (m.password !== undefined) { if (typeof m.password !== 'string' || m.password.length > L.roomPasswordMax) return violate(ws, 'password'); if (m.password) { salt = crypto.randomBytes(8); pwHash = hashPw(m.password, salt); } }
        const code = genCode(rooms); if (!code) return err(ws, 'server is full');
        const room = new Room(code, { mode, arena, bots, difficulty: diff, rules }, name, pwHash, salt, L); rooms.set(code, room); stats.roomsCreated++;
        const p = addPlayer(room, ws, name, true); reply(ws, { t: 'created', code, token: p.token, id: p.id }); room.broadcast(room.lobbyMsg()); return;
      }
      case 'join': {
        if (r) return err(ws, 'already in a room');
        if (typeof m.code !== 'string' || !/^[A-Z]{5}$/.test(m.code)) return violate(ws, 'code');
        const room = rooms.get(m.code); if (!room) return err(ws, 'no such room');
        if (room.pw) { const ok = typeof m.password === 'string' && m.password.length <= L.roomPasswordMax && crypto.timingSafeEqual(hashPw(m.password, room.salt), room.pw); if (!ok) return err(ws, 'wrong password'); }
        if (m.spectate === true) { if (room.spectators.size >= L.maxSpectators) return err(ws, 'spectator seats are full'); room.spectators.add(ws); ws.room = room; reply(ws, { t: 'joined', code: room.code, role: 'spectator' }); reply(ws, room.lobbyMsg()); if (room.state) reply(ws, { t: 'snap', s: E.snapshot(room.state) }); return; }
        const name = cleanName(m.name); if (!name) return violate(ws, 'name');
        if (room.status === 'running') return err(ws, 'match already started: join as a spectator or use resume');
        if (room.humans().length >= L.maxHumans) return err(ws, 'room is full');
        const p = addPlayer(room, ws, name, false); reply(ws, { t: 'joined', code: room.code, role: 'player', token: p.token, id: p.id }); room.broadcast(room.lobbyMsg()); return;
      }
      case 'resume': {
        if (r) return err(ws, 'already in a room'); const room = typeof m.code === 'string' ? rooms.get(m.code) : null; if (!room || typeof m.token !== 'string' || m.token.length !== 32) return err(ws, 'cannot resume');
        const p = room.players.find((x) => x.token.length === m.token.length && crypto.timingSafeEqual(Buffer.from(x.token), Buffer.from(m.token))); if (!p || p.converted || p.left) return err(ws, 'cannot resume');
        if (p.ws && p.ws !== ws) { p.ws.player = null; p.ws.room = null; p.ws.close(1000, 'replaced'); } p.ws = ws; p.dropAt = 0; ws.room = room; ws.player = p; reply(ws, { t: 'joined', code: room.code, role: 'player', token: p.token, id: p.id, resumed: true }); reply(ws, room.lobbyMsg());
        if (room.state) { reply(ws, { t: 'you', id: p.entityId }); reply(ws, { t: 'snap', s: E.snapshot(room.state) }); } return;
      }
      default: break;
    }
    if (!r) return err(ws, 'join or create a room first');
    const p = ws.player, host = p && p.token === r.hostToken;
    switch (m.t) {
      case 'in': {
        if (!p) return err(ws, 'spectators cannot send input'); if (r.status !== 'running' || !p.entityId) return;
        if (!isInt(m.mx, -1, 1) || !isInt(m.my, -1, 1) || (m.aim !== null && m.aim !== undefined && !isInt(m.aim, 0, 255)) || typeof m.attack !== 'boolean' || typeof m.block !== 'boolean') return violate(ws, 'input');
        r.inputs[p.entityId] = { mx: m.mx, my: m.my, aim: m.aim === undefined ? null : m.aim, attack: m.attack, block: m.block }; return;
      }
      case 'start': if (!host) return err(ws, 'only the host can start'); if (r.status === 'running') return err(ws, 'already running'); { if (r.status === 'ended') r.status = 'lobby'; const e = r.start(); if (e) err(ws, e); } return;
      case 'kick': { if (!host) return err(ws, 'only the host can kick'); if (r.status === 'running') return err(ws, 'not during a match'); if (!isInt(m.id, 1, 255)) return violate(ws, 'id'); const v = r.players.find((x) => x.id === m.id); if (!v || v === p) return err(ws, 'cannot kick that player'); v.left = true; r.players = r.players.filter((x) => x !== v); if (v.ws) { v.ws.room = null; v.ws.player = null; reply(v.ws, { t: 'kick' }); } r.broadcast(r.lobbyMsg()); return; }
      case 'config': { if (!host) return err(ws, 'only the host can change the set-up'); if (r.status === 'running') return err(ws, 'not during a match'); if (m.mode !== undefined) { if (!ROOM_MODES.includes(m.mode)) return violate(ws, 'config'); r.cfg.mode = m.mode; } if (m.arena !== undefined) { if (typeof m.arena !== 'string' || !A.byId(m.arena)) return violate(ws, 'config'); r.cfg.arena = m.arena; } if (m.bots !== undefined) { if (!isInt(m.bots, 0, 6)) return violate(ws, 'config'); r.cfg.bots = m.bots; } if (m.difficulty !== undefined) { if (!DIFFS.includes(m.difficulty)) return violate(ws, 'config'); r.cfg.difficulty = m.difficulty; } r.broadcast(r.lobbyMsg()); return; }
      case 'leave': { if (p) { r.players = r.players.filter((x) => x !== p); p.left = true; if (p.token === r.hostToken) { const n = r.players[0]; r.hostToken = n ? n.token : null; } } r.spectators.delete(ws); ws.room = null; ws.player = null; r.broadcast(r.lobbyMsg()); return; }
      default: return violate(ws, 'unknown type');
    }
  }
  function addPlayer(room, ws, name, host) {
    const p = { id: room.nextId++, name, token: crypto.randomBytes(16).toString('hex'), ws, entityId: 0, converted: false, left: false, dropAt: 0 };
    room.players.push(p); if (host) room.hostToken = p.token; ws.room = room; ws.player = p; room.lastActive = Date.now(); return p;
  }
  return { wss, rooms, stats, limits: L, port: () => wss.address().port, close: () => new Promise((res) => { if (closed) return res(); closed = true; clearInterval(timer); for (const c of wss.clients) c.terminate(); wss.close(() => res()); }) };
}

module.exports = { createServer, DEFAULT_LIMITS };
if (require.main === module) {
  const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  const s = createServer({ port: +args.port || 8787, host: args.host || '127.0.0.1' });
  console.log('PvP Arena server listening on ' + (args.host || '127.0.0.1') + ':' + s.port() + ' (plain ws; put TLS in front for wss://)');
}
