'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const A = require('../arenas.js');

function cfg(mode, n, extra) {
  const ps = [];
  for (let i = 1; i <= n; i++) ps.push({ id: i, name: 'P' + i, kind: 'bot', team: (i % 2) + 1 });
  return Object.assign({ mode, arena: 'dojo', seed: 1234, participants: ps }, extra || {});
}
function fresh(mode, n, extra, arenaId) {
  const c = cfg(mode, n, extra); if (arenaId) c.arena = arenaId;
  const st = E.createMatch(c, A.byId(c.arena)); E.start(st);
  while (st.status === 'countdown') E.step(st, null);
  return st;
}
// deterministic pseudo-random inputs from a private rng (not the match rng)
function scripted(seed) {
  const r = { s: seed };
  return (st) => {
    const inp = {};
    for (const e of st.entities) {
      const v = E.rngNext(r);
      inp[e.id] = { mx: (v % 3) - 1, my: ((v >>> 3) % 3) - 1, aim: (v >>> 8) & 255, attack: ((v >>> 16) & 3) === 0, block: ((v >>> 18) & 7) === 0 };
    }
    return inp;
  };
}
function place(e, tx, ty, angle) { e.x = tx * E.U + 512; e.y = ty * E.U + 512; e.angle = angle; e.invulnUntil = 0; e.kx = e.ky = 0; }

test('integer trig and angle helpers', () => {
  assert.equal(E.sin(0), 0); assert.equal(E.sin(64), 1024); assert.equal(E.cos(0), 1024); assert.equal(E.sin(192), -1024);
  assert.equal(E.angleTo(10, 0), 0); assert.equal(E.angleTo(0, 10), 64); assert.equal(E.angleTo(-10, 0), 128); assert.equal(E.angleTo(0, -10), 192);
  assert.ok(Math.abs(E.angleDiff(E.angleTo(7, 7), 32)) <= 1);
  assert.equal(E.angleDiff(250, 5), -11); assert.equal(E.angleDiff(5, 250), 11);
  for (const n of [0, 1, 2, 3, 15, 16, 17, 1e9, 2 ** 40]) { const r = E.isqrt(n); assert.ok(r * r <= n && (r + 1) * (r + 1) > n); }
});

test('rng is seeded and reproducible', () => {
  const a = { s: 5 }, b = { s: 5 }; for (let i = 0; i < 50; i++) assert.equal(E.rngNext(a), E.rngNext(b));
  assert.notEqual(E.mixSeed(1, 1), E.mixSeed(1, 2));
});

test('arena validation accepts built-ins and rejects broken ones', () => {
  for (const a of A.list) assert.deepEqual(E.validateArena(a), []);
  const base = A.byId('dojo');
  const bad = (m) => E.validateArena(Object.assign({}, base, m));
  assert.ok(bad({ id: 'Bad Id' }).length);
  assert.ok(bad({ w: 3 }).length);
  assert.ok(bad({ rows: base.rows.slice(1) }).length);
  assert.ok(bad({ rows: base.rows.map((r, i) => i === 3 ? r.slice(1) : r) }).length);
  assert.ok(bad({ rows: base.rows.map((r, i) => i === 1 ? 'x' + r.slice(1) : r) }).length);                 // bad tile on border
  assert.ok(bad({ rows: base.rows.map((r) => r.replace(/o/g, '.')) }).length);                              // no spawns
  const walled = base.rows.slice();                                                                          // wall in the spawn at (2,2)
  const setc = (y, x, c) => { walled[y] = walled[y].slice(0, x) + c + walled[y].slice(x + 1); };
  for (const x of [1, 2, 3]) { setc(1, x, '#'); setc(3, x, '#'); } setc(2, 1, '#'); setc(2, 3, '#');
  assert.ok(E.validateArena(Object.assign({}, base, { rows: walled })).some((m) => /walled off/.test(m)));
  const sealed = base.rows.map((r) => r.split(''));                                                          // seal floor cell (17,3) inside walls
  for (const [x, y] of [[16, 2], [17, 2], [18, 2], [16, 4], [17, 4], [18, 4], [16, 3], [18, 3]]) sealed[y][x] = '#';
  assert.deepEqual(E.validateArena(Object.assign({}, base, { rows: sealed.map((r) => r.join('')) })), ['unreachable floor at 17,3']);
  assert.deepEqual(E.validateArena(null), ['arena is not an object']);
});

test('config validation: modes, teams, bots-only modes, rules bounds', () => {
  const ok = (c) => E.validateConfig(c, (id) => !!A.byId(id));
  assert.ok(ok(cfg('duel', 2)).ok);
  assert.ok(!ok(cfg('duel', 3)).ok);
  assert.ok(!ok(cfg('nope', 2)).ok);
  assert.ok(!ok(cfg('ffa', 2)).ok);
  assert.ok(ok(cfg('tdm', 4)).ok);
  const oneTeam = cfg('tdm', 4); oneTeam.participants.forEach((p) => { p.team = 1; });
  assert.ok(!ok(oneTeam).ok);
  const human = cfg('botvbot', 2); human.participants[0].kind = 'human';
  assert.ok(!ok(human).ok);
  const dup = cfg('duel', 2); dup.participants[1].id = 1;
  assert.ok(!ok(dup).ok);
  assert.ok(!ok(cfg('duel', 2, { rules: { damage: 9999 } })).ok);
  assert.ok(!ok(cfg('duel', 2, { rules: { bogus: 1 } })).ok);
  assert.ok(!ok(cfg('duel', 2, { rules: { fragLimit: 0, timeSec: 0 } })).ok);       // endless non-practice match
  assert.ok(ok(cfg('practice', 2, { rules: { fragLimit: 0, timeSec: 0 } })).ok);
  assert.ok(!ok(cfg('duel', 2, { seed: 1.5 })).ok);
  assert.ok(!ok(cfg('duel', 2, { arena: 'missing' })).ok);
  const longName = cfg('duel', 2); longName.participants[0].name = 'x'.repeat(40);
  assert.ok(!ok(longName).ok);
  for (const junk of [null, undefined, 5, 'x', [], { mode: 'duel' }, { mode: '__proto__' }, { mode: 'duel', participants: 'a' }]) assert.ok(!ok(junk).ok);
});

test('lifecycle: lobby -> countdown -> running -> ended, pause freezes the match', () => {
  const st = E.createMatch(cfg('duel', 2), A.byId('dojo'));
  assert.equal(st.status, 'lobby'); E.step(st, null); assert.equal(st.tick, 0);
  E.start(st); assert.equal(st.status, 'countdown');
  let n = 0; while (st.status === 'countdown') { E.step(st, null); n++; }
  assert.equal(st.status, 'running'); assert.equal(n, E.DEFAULTS.countdown);
  E.step(st, null); const t = st.tick; E.pause(st); E.step(st, null); E.step(st, null); assert.equal(st.tick, t); assert.equal(st.status, 'paused');
  E.resume(st); assert.equal(st.status, 'running'); E.step(st, null); assert.equal(st.tick, t + 1);
  E.end(st, 'stopped'); assert.equal(st.status, 'ended'); assert.equal(st.result.reason, 'stopped'); assert.equal(st.result.winner, null);
  const tick = st.tick; E.step(st, null); assert.equal(st.tick, tick);
});

test('movement: walls stop entities, diagonal speed is capped, no tunnelling at full speed with knockback', () => {
  const st = fresh('duel', 2);
  const [a, b] = st.entities; place(a, 1, 1, 0); place(b, 20, 12, 0);
  for (let i = 0; i < 100; i++) E.step(st, { 1: { mx: -1, my: -1 } });
  assert.ok(a.x >= E.U + E.R && a.y >= E.U + E.R, 'stayed inside the border wall');
  place(a, 5, 2, 0); const x0 = a.x, y0 = a.y; E.step(st, { 1: { mx: 1, my: 1 } });
  const dx = a.x - x0, dy = a.y - y0; assert.ok(dx > 0 && dy > 0 && dx * dx + dy * dy <= E.DEFAULTS.speed * E.DEFAULTS.speed + 4);
  place(a, 5, 2, 0); a.kx = 3000; a.ky = 0;                                   // absurd knockback must not pass the pillar or border
  for (let i = 0; i < 40; i++) E.step(st, null);
  assert.ok(!E.boxBlocked(st.arena, a.x, a.y), 'never inside a wall');
});

test('movement: random walks never leave walkable space (all arenas)', () => {
  for (const arena of A.list) {
    const n = arena.id === 'crossroads' ? 4 : 3, mode = arena.id === 'crossroads' ? 'tdm' : 'ffa';
    const st = fresh(mode, n, { rules: { timeSec: 120, fragLimit: 0, damage: 1 } }, arena.id), gen = scripted(77);
    for (let i = 0; i < 1500 && st.status === 'running'; i++) {
      E.step(st, gen(st));
      for (const e of st.entities) if (e.alive) assert.ok(!E.boxBlocked(st.arena, e.x, e.y), arena.id + ' tick ' + st.tick);
    }
  }
});

test('combat: arc, range, facing, line of sight and cooldown', () => {
  const st = fresh('duel', 2); const [a, b] = st.entities;
  place(a, 4, 2, 0); place(b, 5, 2, 0); b.invulnUntil = 0;
  E.step(st, { 1: { aim: 0, attack: true } });
  assert.equal(b.hp, 100 - E.DEFAULTS.damage, 'hit in front');
  E.step(st, { 1: { aim: 0, attack: true } });
  assert.equal(b.hp, 100 - E.DEFAULTS.damage, 'cooldown blocks a second swing');
  for (let i = 0; i < E.DEFAULTS.cooldown; i++) E.step(st, null);
  place(a, 4, 2, 0); place(b, 5, 2, 0); const hp = b.hp;
  E.step(st, { 1: { aim: 128, attack: true } });
  assert.equal(b.hp, hp, 'swinging away misses');
  for (let i = 0; i < E.DEFAULTS.cooldown; i++) E.step(st, null);
  place(a, 4, 2, 0); place(b, 8, 2, 0);
  E.step(st, { 1: { aim: 0, attack: true } }); assert.equal(b.hp, hp, 'out of range');
  // wall between: 3 tiles apart is out of range, so use a thin wall in crossroads
  const st2 = fresh('tdm', 4, null, 'crossroads'); const [p, q] = st2.entities;
  st2.arena.tiles[10 * st2.arena.w + 13] = 1;
  place(p, 12, 10, 0); place(q, 14, 10, 0); const before = q.hp;
  p.team = 1; q.team = 2;
  E.step(st2, { 1: { aim: 0, attack: true } });
  assert.equal(q.hp, before, 'a wall blocks the hit');
});

test('combat: invulnerability after spawn, block reduces damage, friendly fire rule', () => {
  const st = fresh('duel', 2); const [a, b] = st.entities;
  place(a, 4, 2, 0); place(b, 5, 2, 128); b.invulnUntil = st.tick + 5;
  E.step(st, { 1: { aim: 0, attack: true } }); assert.equal(b.hp, 100, 'spawn protection');
  for (let i = 0; i < 20; i++) E.step(st, null);
  place(a, 4, 2, 0); place(b, 5, 2, 128);
  E.step(st, { 1: { aim: 0, attack: true }, 2: { aim: 128, block: true } });
  assert.equal(b.hp, 100 - Math.trunc(E.DEFAULTS.damage * 3 / 10), 'blocked hit does reduced damage');
  const tdm = fresh('tdm', 4); const [t1, t2] = tdm.entities.filter((e) => e.team === 2);
  place(t1, 4, 2, 0); place(t2, 5, 2, 0);
  E.step(tdm, { [t1.id]: { aim: 0, attack: true } }); assert.equal(t2.hp, 100, 'no friendly fire by default');
  const ff = fresh('tdm', 4, { rules: { friendlyFire: true } }); const [f1, f2] = ff.entities.filter((e) => e.team === 2);
  place(f1, 4, 2, 0); place(f2, 5, 2, 0);
  E.step(ff, { [f1.id]: { aim: 0, attack: true } }); assert.ok(f2.hp < 100, 'friendly fire when enabled');
});

test('kills, assists, respawn, frag limit and a real result', () => {
  const st = fresh('duel', 2, { rules: { fragLimit: 2, respawnSec: 1, damage: 100 } }); const [a, b] = st.entities;
  place(a, 4, 2, 0); place(b, 5, 2, 0);
  E.step(st, { 1: { aim: 0, attack: true } });
  assert.equal(b.alive, false); assert.equal(a.kills, 1); assert.equal(b.deaths, 1);
  assert.ok(st.events.some((ev) => ev.t === 'kill' && ev.id === 2 && ev.by === 1));
  for (let i = 0; i < E.TICK_HZ; i++) E.step(st, null);
  assert.equal(b.alive, true, 'respawned after the delay'); assert.equal(b.hp, 100);
  place(a, 4, 2, 0); place(b, 5, 2, 0); a.cooldownUntil = 0;
  E.step(st, { 1: { aim: 0, attack: true } });
  assert.equal(st.status, 'ended'); assert.equal(st.result.reason, 'fraglimit'); assert.deepEqual(st.result.winner, { type: 'entity', id: 1 });
  assert.equal(st.result.scores[0].id, 1);
  const as = fresh('ffa', 3, { rules: { damage: 60, fragLimit: 5 } }); const [x, y, z] = as.entities;
  place(x, 4, 2, 0); place(y, 5, 2, 0); place(z, 5, 3, 0); y.invulnUntil = 0; z.invulnUntil = 0;
  E.step(as, { [x.id]: { aim: 0, attack: true } });             // damages y
  place(z, 4, 2, 64); place(y, 4, 3, 64); y.dmgBy = { 1: as.tick };
  E.step(as, { [z.id]: { aim: 64, attack: true } });            // z finishes y
  assert.equal(z.kills, 1); assert.equal(x.assists, 1);
});

test('time limit ends the match: highest score wins, equal scores draw', () => {
  const st = fresh('duel', 2, { rules: { timeSec: 5, fragLimit: 0 } });
  for (let i = 0; i < 200 && st.status === 'running'; i++) E.step(st, null);
  assert.equal(st.status, 'ended'); assert.equal(st.result.reason, 'timelimit'); assert.equal(st.result.winner, null);
  const st2 = fresh('duel', 2, { rules: { timeSec: 5, fragLimit: 0, damage: 100 } }); place(st2.entities[0], 4, 2, 0); place(st2.entities[1], 5, 2, 0);
  E.step(st2, { 1: { aim: 0, attack: true } });
  for (let i = 0; i < 200 && st2.status === 'running'; i++) E.step(st2, null);
  assert.deepEqual(st2.result.winner, { type: 'entity', id: 1 });
});

test('team deathmatch scores per team and names the winning team', () => {
  const st = fresh('tdm', 4, { rules: { fragLimit: 2, damage: 100 } }, 'crossroads');
  const [a1, a2] = st.entities.filter((e) => e.team === 1), [b1] = st.entities.filter((e) => e.team === 2);
  place(a1, 4, 2, 0); place(b1, 5, 2, 0); place(a2, 4, 15, 0);
  E.step(st, { [a1.id]: { aim: 0, attack: true } });
  for (let i = 0; i < 70; i++) E.step(st, null);
  place(a2, 4, 2, 0); place(b1, 5, 2, 0); a2.cooldownUntil = 0;
  E.step(st, { [a2.id]: { aim: 0, attack: true } });
  assert.equal(st.status, 'ended'); assert.deepEqual(st.result.winner, { type: 'team', id: 1 });
  assert.equal(E.scoreOf(st, a1), 2);
});

test('lives mode eliminates players and ends when one side remains', () => {
  const st = fresh('duel', 2, { rules: { lives: 2, fragLimit: 0, timeSec: 0, damage: 100, respawnSec: 0 } });
  const [a, b] = st.entities;
  for (let k = 0; k < 2; k++) { place(a, 4, 2, 0); place(b, 5, 2, 0); a.cooldownUntil = 0; E.step(st, { 1: { aim: 0, attack: true } }); E.step(st, null); }
  assert.equal(st.status, 'ended'); assert.equal(st.result.reason, 'lastStanding'); assert.deepEqual(st.result.winner, { type: 'entity', id: 1 });
  assert.equal(b.eliminated, true);
});

test('hazard tiles hurt and can kill without crediting a player', () => {
  const st = fresh('ffa', 3, { rules: { fragLimit: 0, timeSec: 60 } }, 'pits'); const e = st.entities[0];
  place(e, 12, 7, 0); e.invulnUntil = 0;
  for (let i = 0; i < 80 && e.alive; i++) E.step(st, null);
  assert.equal(e.alive, false); assert.equal(st.entities.reduce((s, x) => s + x.kills, 0), 0);
});

test('input sanitising: hostile inputs cannot teleport, speed hack or crash', () => {
  const st = fresh('duel', 2); const [a] = st.entities; place(a, 5, 2, 0); const x0 = a.x;
  const hostile = [{ mx: 1e9, my: -1e9, aim: NaN, attack: 'yes', block: 1 }, { mx: 'a' }, null, 5, [], { aim: Infinity }, { mx: 1.7 }];
  for (const h of hostile) E.step(st, { 1: h, 2: h });
  assert.ok(Math.abs(a.x - x0) <= 7 * E.DEFAULTS.speed, 'bounded displacement');
  assert.deepEqual(E.sanitizeInput({ mx: 99, my: -99, aim: 300, attack: true, block: false }), { mx: 1, my: -1, aim: 44, attack: true, block: false });
  E.step(st, { 999: { mx: 1 } }); assert.ok(true);
});

test('determinism: same seed and inputs give identical hashes; different seeds differ', () => {
  const run = (seed) => {
    const st = fresh('ffa', 4, { seed, rules: { timeSec: 40, fragLimit: 0 } }), gen = scripted(9);
    while (st.status === 'running') E.step(st, gen(st));
    return st.result;
  };
  const r1 = run(5), r2 = run(5), r3 = run(6);
  assert.equal(r1.hash, r2.hash); assert.deepEqual(r1.scores, r2.scores); assert.notEqual(r1.hash, r3.hash);
});

test('replay reproduces a recorded match exactly (200 seeds)', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const mode = seed % 3 === 0 ? 'duel' : 'ffa', n = mode === 'duel' ? 2 : 3;
    const c = cfg(mode, n, { seed, rules: { timeSec: 15, fragLimit: 0 } }); const arena = A.byId('dojo');
    const st = E.createMatch(c, arena); E.start(st); const gen = scripted(seed * 31), log = [];
    while (st.status !== 'ended') { const inp = st.status === 'running' ? gen(st) : null; if (st.status === 'running') log[st.tick] = inp; E.step(st, inp); }
    const re = E.runReplay({ config: c, arena, inputs: log });
    assert.equal(re.result.hash, st.result.hash, 'seed ' + seed); assert.equal(re.tick, st.tick);
  }
});

test('rematch keeps config and arena, reseeds deterministically, resets scores', () => {
  const st = fresh('duel', 2, { rules: { fragLimit: 1, damage: 100 } }); place(st.entities[0], 4, 2, 0); place(st.entities[1], 5, 2, 0);
  E.step(st, { 1: { aim: 0, attack: true } }); assert.equal(st.status, 'ended');
  const r = E.rematch(st), r2 = E.rematch(st);
  assert.equal(r.status, 'lobby'); assert.equal(r.arenaId, 'dojo'); assert.equal(r.entities.length, 2);
  assert.ok(r.entities.every((e) => e.kills === 0 && e.deaths === 0)); assert.notEqual(r.seed, st.seed); assert.equal(r.seed, r2.seed);
  assert.equal(r.matchIndex, 1);
});

test('snapshot is plain data without arena tiles', () => {
  const st = fresh('duel', 2); const s = E.snapshot(st);
  assert.equal(JSON.parse(JSON.stringify(s)).entities.length, 2); assert.ok(!('arena' in s));
});

test('performance sanity (DESKTOP, not Android): 8 entities step well under budget', () => {
  const st = fresh('ffa', 8, { rules: { timeSec: 1800, fragLimit: 0, damage: 1 } }, 'dojo'), gen = scripted(3);
  const t0 = process.hrtime.bigint(); const N = 2000;
  for (let i = 0; i < N; i++) E.step(st, gen(st));
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / N;
  console.log('  engine step, 8 entities, dojo: ' + ms.toFixed(4) + ' ms/tick (desktop Node)');
  assert.ok(ms < 2, 'budget 2 ms per tick on desktop');
});
