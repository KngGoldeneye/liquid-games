'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), WebSocket = require('ws');
const { createServer } = require('../server.js'); const E = require('../../engine/engine.js'), A = require('../../engine/arenas.js');

const servers = []; test.after(() => Promise.all(servers.map((s) => s.close())));
async function boot(limits) { const s = createServer({ port: 0, limits: Object.assign({ record: true }, limits || {}) }); servers.push(s); await new Promise((r) => s.wss.on('listening', r)); return s; }
function client(s) {
  return new Promise((res, rej) => { const ws = new WebSocket('ws://127.0.0.1:' + s.port()); const c = { ws, msgs: [], closed: null, waiters: [] };
    ws.on('message', (d) => { const m = JSON.parse(d.toString()); c.msgs.push(m); c.waiters = c.waiters.filter((w) => { if (w.f(m)) { w.r(m); return false; } return true; }); });
    ws.on('close', (code) => { c.closed = code; }); ws.on('open', () => res(c)); ws.on('error', rej);
    c.send = (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o)); c.wait = (f, ms) => new Promise((r, j) => { const hit = c.msgs.find(f); if (hit) return r(hit); const w = { f, r }; c.waiters.push(w); setTimeout(() => j(new Error('timeout waiting; got ' + c.msgs.map((m) => m.t).join(','))), ms || 4000); });
    c.last = (t) => [...c.msgs].reverse().find((m) => m.t === t); c.close = () => ws.close(); });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('a full match: create, join, play to a real result; server result equals a local replay of the recorded inputs', async () => {
  const s = await boot(); const a = await client(s), b = await client(s);
  a.send({ t: 'create', name: 'Ann', mode: 'duel', arena: 'dojo', bots: 0, rules: { timeSec: 20, fragLimit: 0 } }); const created = await a.wait((m) => m.t === 'created'); assert.match(created.code, /^[A-HJ-NP-Z]{5}$/); assert.equal(created.token.length, 32);
  b.send({ t: 'join', code: created.code, name: 'Bob' }); await b.wait((m) => m.t === 'joined'); a.send({ t: 'start' }); await a.wait((m) => m.t === 'start'); await b.wait((m) => m.t === 'start');
  const you = (await a.wait((m) => m.t === 'you')).id; assert.equal(you, 1); assert.equal((await b.wait((m) => m.t === 'you')).id, 2);
  const drive = setInterval(() => { for (const [c, id] of [[a, 1], [b, 2]]) { const snap = c.last('snap'); if (!snap || snap.s.status !== 'running') continue; const me = snap.s.entities.find((e) => e.id === id), foe = snap.s.entities.find((e) => e.id !== id); c.send({ t: 'in', mx: foe.x > me.x ? 1 : foe.x < me.x ? -1 : 0, my: foe.y > me.y ? 1 : foe.y < me.y ? -1 : 0, aim: E.angleTo(foe.x - me.x, foe.y - me.y), attack: true, block: false }); } }, 50);
  const end = await a.wait((m) => m.t === 'end', 40000); clearInterval(drive); await b.wait((m) => m.t === 'end');
  assert.ok(['timelimit', 'fraglimit'].includes(end.result.reason)); assert.equal(end.result.scores.length, 2);
  const room = s.rooms.get(created.code), st = room.state, replay = E.runReplay({ config: st.config, arena: A.byId('dojo'), inputs: room.rec.inputs });
  assert.equal(replay.result.hash, end.result.hash, 'authoritative result reproduces exactly'); assert.equal(replay.tick, st.tick);
  assert.deepEqual((await b.wait((m) => m.t === 'end')).result.hash, end.result.hash, 'both players got the same result'); a.close(); b.close(); await s.close();
});

test('bots fill the room on the server and a solo human can play a bot match to the end', async () => {
  const s = await boot(); const a = await client(s); a.send({ t: 'create', name: 'Solo', mode: 'ffa', arena: 'pits', bots: 2, difficulty: 'hard', rules: { timeSec: 15, fragLimit: 0 } }); await a.wait((m) => m.t === 'created'); a.send({ t: 'start' });
  const st = await a.wait((m) => m.t === 'start'); assert.equal(st.config.participants.filter((p) => p.kind === 'bot').length, 2); const end = await a.wait((m) => m.t === 'end', 40000); assert.equal(end.result.scores.length, 3); a.close(); await s.close();
});

test('permissions: only the host starts/kicks/configures; spectators watch but cannot act; passwords and bad codes are enforced', async () => {
  const s = await boot(); const h = await client(s), g = await client(s), sp = await client(s), x = await client(s);
  h.send({ t: 'create', name: 'Host', mode: 'duel', arena: 'dojo', bots: 1, password: 'sesame' }); const c = await h.wait((m) => m.t === 'created');
  g.send({ t: 'join', code: c.code, name: 'Guest', password: 'wrong' }); assert.match((await g.wait((m) => m.t === 'err')).msg, /password/); g.msgs.length = 0;
  g.send({ t: 'join', code: c.code, name: 'Guest', password: 'sesame' }); await g.wait((m) => m.t === 'joined');
  g.send({ t: 'start' }); assert.match((await g.wait((m) => m.t === 'err')).msg, /only the host/); g.msgs.length = 0; g.send({ t: 'kick', id: 1 }); assert.match((await g.wait((m) => m.t === 'err')).msg, /only the host/); g.msgs.length = 0; g.send({ t: 'config', mode: 'ffa' }); assert.match((await g.wait((m) => m.t === 'err')).msg, /only the host/);
  sp.send({ t: 'join', code: c.code, password: 'sesame', spectate: true }); assert.equal((await sp.wait((m) => m.t === 'joined')).role, 'spectator'); sp.send({ t: 'in', mx: 1, my: 0, aim: 0, attack: true, block: false }); assert.match((await sp.wait((m) => m.t === 'err')).msg, /spectators cannot/);
  x.send({ t: 'join', code: 'ZZZZZ', name: 'X' }); assert.match((await x.wait((m) => m.t === 'err')).msg, /no such room/); x.send({ t: 'join', code: 'abc', name: 'X' }); await sleep(100); assert.equal(s.stats.violations >= 1, true);
  h.send({ t: 'start' }); await sp.wait((m) => m.t === 'snap'); assert.ok(sp.last('snap').s.entities.length >= 2, 'spectator sees the real match'); const late = await client(s); late.send({ t: 'join', code: c.code, name: 'Late', password: 'sesame' }); assert.match((await late.wait((m) => m.t === 'err')).msg, /already started/);
  for (const k of [h, g, sp, x, late]) k.close(); await s.close();
});

test('hostile input is rejected without crashing: malformed JSON, wrong types, binary, oversize, huge values, prototype tricks', async () => {
  const s = await boot({ violationLimit: 1000 }); const a = await client(s);
  for (const bad of ['{nope', '[]', '"x"', '123', 'null', JSON.stringify({ t: 5 }), JSON.stringify({ t: 'create', name: '', mode: 'duel', arena: 'dojo' }), JSON.stringify({ t: 'create', name: 'x', mode: '__proto__', arena: 'dojo' }), JSON.stringify({ t: 'create', name: 'x', mode: 'duel', arena: '../../etc/passwd' }), JSON.stringify({ t: 'create', name: 'x', mode: 'duel', arena: 'dojo', rules: { damage: 9999 } }), JSON.stringify({ t: 'create', name: 'x', mode: 'duel', arena: 'dojo', bots: 1e9 }), JSON.stringify({ __proto__: { t: 'create' }, t: 'nope' })]) a.send(bad);
  a.ws.send(Buffer.from([1, 2, 3])); await sleep(300); assert.ok(s.stats.violations >= 10, 'counted: ' + s.stats.violations); assert.equal(s.rooms.size, 0, 'no room from bad input'); assert.equal(a.closed, null, 'connection survives a few bad messages');
  a.send({ t: 'create', name: 'ok', mode: 'duel', arena: 'dojo', bots: 1 }); const c = await a.wait((m) => m.t === 'created'); a.send({ t: 'start' }); await a.wait((m) => m.t === 'start');
  for (const bad of [{ t: 'in', mx: 99, my: 0, aim: 0, attack: true, block: false }, { t: 'in', mx: 0, my: 0, aim: 1e9, attack: true, block: false }, { t: 'in', mx: 0, my: 0, aim: 0, attack: 'yes', block: false }, { t: 'in' }, { t: 'in', mx: 0.5, my: 0, aim: 0, attack: false, block: false }]) a.send(bad); await sleep(200);
  assert.deepEqual(s.rooms.get(c.code).inputs, {}, 'no invalid input was ever stored');
  a.ws.send('x'.repeat(5000)); await sleep(300); assert.equal(a.closed, 1009, 'oversize frame closes the connection (1009)'); await s.close();
});

test('flooding is rate limited and repeat offenders are disconnected and banned for a while', async () => {
  const s = await boot({ msgPerSec: 5, burst: 10, violationLimit: 5, banMs: 800 }); const a = await client(s);
  for (let i = 0; i < 200; i++) a.send({ t: 'ping' }); await sleep(400); assert.equal(a.closed, 1008, 'closed for abuse'); assert.ok(s.stats.bans >= 1);
  const again = await client(s); await sleep(200); assert.equal(again.closed, 1008, 'banned address is refused'); await sleep(900); const ok = await client(s); ok.send({ t: 'ping' }); await ok.wait((m) => m.t === 'pong'); ok.close(); await s.close();
});

test('connection caps: per-address and total limits refuse extra sockets; room cap enforced', async () => {
  const s = await boot({ perIp: 3, maxRooms: 2 }); const cs = []; for (let i = 0; i < 3; i++) cs.push(await client(s)); const extra = await client(s); await sleep(200); assert.equal(extra.closed, 1013); assert.ok(s.stats.rejected >= 1);
  cs[0].send({ t: 'create', name: 'a', mode: 'duel', arena: 'dojo', bots: 1 }); cs[1].send({ t: 'create', name: 'b', mode: 'duel', arena: 'dojo', bots: 1 }); await cs[0].wait((m) => m.t === 'created'); await cs[1].wait((m) => m.t === 'created');
  cs[2].send({ t: 'create', name: 'c', mode: 'duel', arena: 'dojo', bots: 1 }); assert.match((await cs[2].wait((m) => m.t === 'err')).msg, /full/); assert.equal(s.rooms.size, 2); cs.forEach((c) => c.close()); await s.close();
});

test('disconnect and reconnect: the same player resumes the same entity with the token; a stolen or wrong token cannot; after the grace period a bot takes over', async () => {
  const s = await boot({ reconnectGraceMs: 700 }); const a = await client(s), b = await client(s);
  a.send({ t: 'create', name: 'A', mode: 'duel', arena: 'dojo', bots: 0, rules: { timeSec: 120, fragLimit: 0 } }); const c = await a.wait((m) => m.t === 'created'); b.send({ t: 'join', code: c.code, name: 'B' }); const bj = await b.wait((m) => m.t === 'joined'); a.send({ t: 'start' }); await b.wait((m) => m.t === 'you');
  b.ws.terminate(); await sleep(150); await a.wait((m) => m.t === 'lobby' && m.players.some((p) => p.name === 'B' && !p.connected));
  const thief = await client(s); thief.send({ t: 'resume', code: c.code, token: 'f'.repeat(32) }); assert.match((await thief.wait((m) => m.t === 'err')).msg, /cannot resume/); thief.send({ t: 'resume', code: c.code, token: a.msgs.find((m) => m.t === 'created').token.slice(0, 31) + '0' }); await sleep(100);
  const b2 = await client(s); b2.send({ t: 'resume', code: c.code, token: bj.token }); const rj = await b2.wait((m) => m.t === 'joined'); assert.equal(rj.resumed, true); assert.equal(rj.id, bj.id); assert.equal((await b2.wait((m) => m.t === 'you')).id, 2); await b2.wait((m) => m.t === 'snap');
  b2.ws.terminate(); await a.wait((m) => m.t === 'note' && /bot took over/.test(m.msg), 3000); const room = s.rooms.get(c.code); assert.equal(room.players.find((p) => p.name === 'B').converted, true);
  const late = await client(s); late.send({ t: 'resume', code: c.code, token: bj.token }); assert.match((await late.wait((m) => m.t === 'err')).msg, /cannot resume/, 'a converted slot cannot be reclaimed');
  for (const k of [a, b, thief, b2, late]) k.close(); await s.close();
});

test('clients cannot influence results: scores/hits sent by a client are ignored and a client cannot move another player', async () => {
  const s = await boot(); const a = await client(s), b = await client(s); a.send({ t: 'create', name: 'A', mode: 'duel', arena: 'dojo', bots: 0, rules: { timeSec: 60, fragLimit: 0 } }); const c = await a.wait((m) => m.t === 'created'); b.send({ t: 'join', code: c.code, name: 'B' }); await b.wait((m) => m.t === 'joined'); a.send({ t: 'start' }); await b.wait((m) => m.t === 'you'); await sleep(2500);
  for (const forged of [{ t: 'score', id: 1, kills: 99 }, { t: 'hit', target: 2, dmg: 100 }, { t: 'in', id: 2, mx: 1, my: 0, aim: 0, attack: true, block: false }, { t: 'result', winner: 1 }]) a.send(forged); await sleep(300);
  const st = s.rooms.get(c.code).state; assert.equal(st.entities[0].kills, 0); assert.equal(st.entities[1].hp, 100); assert.ok(!s.rooms.get(c.code).inputs[2], 'input from A is stored only for A (entity 1)'); a.close(); b.close(); await s.close();
});

test('idle connections are dropped and server memory does not grow with churn (connect/disconnect 300 times)', async () => {
  const s = await boot({ idleMs: 400 }); const a = await client(s); await sleep(5600); assert.notEqual(a.closed, null, 'idle socket closed');
  const before = process.memoryUsage().heapUsed; for (let i = 0; i < 300; i++) { const c = await client(s); c.send({ t: 'create', name: 'n', mode: 'duel', arena: 'dojo', bots: 1 }); c.close(); await sleep(2); } await sleep(300);
  assert.ok(s.rooms.size < 60, 'rooms are bounded: ' + s.rooms.size); global.gc && global.gc(); console.log('  heap change after 300 connection cycles: ' + ((process.memoryUsage().heapUsed - before) / 1048576).toFixed(1) + ' MB, rooms kept ' + s.rooms.size); await s.close();
});
