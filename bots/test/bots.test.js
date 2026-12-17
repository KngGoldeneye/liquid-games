'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../engine/engine.js');
const A = require('../../engine/arenas.js');
const B = require('../bots.js');
const H = require('../harness.js');

const ARENAS = ['dojo', 'crossroads', 'pits'];
function place(e, tx, ty, angle) { e.x = Math.round(tx * E.U); e.y = Math.round(ty * E.U); e.angle = angle; e.invulnUntil = 0; e.kx = e.ky = 0; }
function running(mode, arena, seed, diffs, rules) {
  const cfg = H.makeConfig(mode, arena, seed, diffs, rules); if (!cfg.rules) delete cfg.rules;
  const st = E.createMatch(cfg, A.byId(arena)); E.start(st); while (st.status === 'countdown') E.step(st, null);
  const spec = { bots: {} }; cfg.participants.forEach((p) => { spec.bots[p.id] = p.difficulty; });
  return { st, spec };
}

test('difficulty parameters are strictly ordered (data, not labels)', () => {
  const D = B.DIFFICULTY, o = B.DIFFICULTY_ORDER;
  for (let i = 1; i < o.length; i++) {
    const lo = D[o[i - 1]], hi = D[o[i]];
    assert.ok(hi.reaction < lo.reaction, 'reaction ' + o[i]); assert.ok(hi.interval < lo.interval, 'interval ' + o[i]);
    assert.ok(hi.aimErr < lo.aimErr, 'aimErr ' + o[i]); assert.ok(hi.turn > lo.turn, 'turn ' + o[i]);
    assert.ok(hi.viewTiles > lo.viewTiles, 'view ' + o[i]); assert.ok(hi.fov > lo.fov, 'fov ' + o[i]); assert.ok(hi.memory > lo.memory, 'memory ' + o[i]);
    assert.ok(hi.attackProb >= lo.attackProb, 'attack ' + o[i]); assert.ok(hi.blockProb >= lo.blockProb, 'block ' + o[i]);
  }
});

test('difficulty changes outcomes: each level beats the one below (95% CI above 50%, 3 arenas, sides swapped)', () => {
  const rows = [];
  for (let i = 1; i < B.DIFFICULTY_ORDER.length; i++) {
    const hi = B.DIFFICULTY_ORDER[i], lo = B.DIFFICULTY_ORDER[i - 1], r = H.duelSeries(hi, lo, 10, ARENAS);
    rows.push(hi + ' vs ' + lo + ': ' + r.aWins + '-' + r.bWins + '-' + r.draws + ' rate ' + r.rate.toFixed(2) + ' CI ' + r.ci.map((x) => x.toFixed(2)).join('..'));
    assert.ok(r.ci[0] > 0.5, hi + ' should beat ' + lo + ' (' + JSON.stringify(r) + ')');
  }
  console.log('  ' + rows.join('\n  '));
});

test('same-level duels are balanced between sides (no spawn-side advantage)', () => {
  const r = H.duelSeries('normal', 'normal', 12, ARENAS);
  assert.ok(r.ci[0] < 0.5 && r.ci[1] > 0.5, 'normal vs normal CI should include 0.5: ' + JSON.stringify(r.ci));
});

test('perception: walls, radius and field of view hide enemies (no wall-hack)', () => {
  const { st } = running('duel', 'crossroads', 5, ['hard', 'hard'], null);
  const [a, b] = st.entities, p = B.DIFFICULTY.hard;
  place(a, 3.5, 10.5, 0); place(b, 6.5, 10.5, 0);
  assert.equal(B.perceive(st, a, p).length, 1, 'open floor, in front: visible');
  place(b, 6.5, 10.5, 128); place(a, 3.5, 10.5, 128);                                  // a faces away from b, b is 3 tiles behind
  assert.equal(B.perceive(st, a, Object.assign({}, p, { closeAware: 1 })).length, 0, 'behind and not close: unseen');
  assert.equal(B.perceive(st, a, Object.assign({}, p, { closeAware: 4 })).length, 1, 'behind but close: noticed');
  place(a, 3.5, 10.5, 0); place(b, 3.5 + 20, 10.5, 0);
  assert.equal(B.perceive(st, a, p).length, 0, 'beyond the view radius');
  place(a, 7.5, 5.5, 64); place(b, 7.5, 9.5, 0);                                         // crossroads block (5..9, 4..7) is between? a is inside the block row
  const walled = E.lineOfSight(st.arena, a.x, a.y, b.x, b.y);
  assert.equal(B.perceive(st, a, p).length, walled ? 1 : 0, 'visibility follows line of sight');
  place(a, 3.5, 5.5, 64); place(b, 3.5, 13.5, 0);
  const dojoWall = B.perceive(st, a, p).length;
  const direct = E.lineOfSight(st.arena, a.x, a.y, b.x, b.y);
  assert.equal(dojoWall === 1, direct);
});

test('information isolation: a hidden enemy at different places never changes what a bot does', () => {
  function trace(enemyTile) {
    const { st, spec } = running('duel', 'crossroads', 9, ['expert', 'expert'], { timeSec: 600, fragLimit: 0 }); spec.bots = { 1: 'expert' };
    const dir = B.createDirector(st, spec), [a, b] = st.entities;
    place(a, 3.5, 10.5, 0); place(b, enemyTile[0] + 0.5, enemyTile[1] + 0.5, 0);
    const log = [];
    for (let i = 0; i < 120; i++) {
      const inp = dir.inputs(st); log.push(JSON.stringify(inp[1]));
      assert.equal(B.perceive(st, a, B.DIFFICULTY.expert).length, 0, 'enemy must stay hidden for the test to mean something (tick ' + i + ')');
      E.step(st, { 1: inp[1] }); if (i === 0) { b.x = Math.round((enemyTile[0] + 0.5) * E.U); b.y = Math.round((enemyTile[1] + 0.5) * E.U); }
      place(b, enemyTile[0] + 0.5, enemyTile[1] + 0.5, 0);
    }
    return log;
  }
  // both spots are beyond the 15-tile view radius of an expert standing at x=3.5
  assert.deepEqual(trace([25, 17]), trace([25, 2]));
});

test('reaction time: a bot does not attack a newly visible enemy before its reaction delay', () => {
  function firstAttack(diff) {
    const { st, spec } = running('duel', 'dojo', 3, [diff, diff], { timeSec: 600, fragLimit: 0 }); spec.bots = { 1: diff };
    const dir = B.createDirector(st, spec), [a, b] = st.entities, start = st.tick;
    place(a, 4.5, 5.5, 0); place(b, 5.5, 5.5, 0);
    for (let i = 0; i < 120; i++) {
      const inp = dir.inputs(st); if (inp[1].attack) return st.tick - start;
      E.step(st, { 1: inp[1] }); place(b, 5.5, 5.5, 0);
    }
    return 999;
  }
  const t = {}; B.DIFFICULTY_ORDER.forEach((d) => { t[d] = firstAttack(d); });
  console.log('  first attack after enemy appears (ticks): ' + JSON.stringify(t));
  assert.ok(t.easy >= B.DIFFICULTY.easy.reaction, 'easy waits'); assert.ok(t.expert < t.easy); assert.ok(t.hard < t.easy);
  assert.ok(t.expert >= B.DIFFICULTY.expert.reaction - 1);
});

test('navigation: A* paths are walkable, connected and never cut corners; success >= 95% on all arenas', () => {
  const r = { s: 4242 };
  let ok = 0, n = 0;
  for (const id of ARENAS) {
    const arena = E.parseArena(A.byId(id)), nav = new B.Nav(arena);
    for (let k = 0; k < 150; k++) {
      let sx, sy, gx, gy;
      do { sx = 1 + E.rngInt(r, arena.w - 2); sy = 1 + E.rngInt(r, arena.h - 2); } while (arena.tiles[sy * arena.w + sx] === 1);
      do { gx = 1 + E.rngInt(r, arena.w - 2); gy = 1 + E.rngInt(r, arena.h - 2); } while (arena.tiles[gy * arena.w + gx] !== 0);   // hazard tiles are never goals
      const p = nav.find(sx, sy, gx, gy, 5000); n++;
      if (p && (p.length === 0 ? (sx === gx && sy === gy) : (p[p.length - 1][0] === gx && p[p.length - 1][1] === gy))) ok++; else continue;
      let cx = sx, cy = sy;
      for (const [x, y] of p) {
        assert.ok(arena.tiles[y * arena.w + x] !== 1, 'walks through a wall');
        assert.ok(Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1, 'not connected');
        if (x !== cx && y !== cy) assert.ok(arena.tiles[cy * arena.w + x] !== 1 && arena.tiles[y * arena.w + cx] !== 1, 'cuts a corner');
        cx = x; cy = y;
      }
    }
  }
  assert.ok(ok / n >= 0.95, 'success ' + ok + '/' + n);
  assert.equal(ok, n, 'every pair of floor tiles is connected in the built-in arenas');
  const pits = new B.Nav(E.parseArena(A.byId('pits')));                                                     // a goal inside hazard routes to the nearest safe tile
  const hz = pits.find(3, 8, 11, 7, 5000); assert.ok(hz.complete && E.tileAt(pits.arena, hz[hz.length - 1][0], hz[hz.length - 1][1]) === 0);
  const crossing = pits.find(8, 7, 15, 7, 5000);                                                           // and routes never cross hazard when a way around exists
  assert.ok(crossing.every((c) => E.tileAt(pits.arena, c[0], c[1]) !== 2));
});

test('navigation with the physical body: a blind wandering bot reaches random goals (>= 95%) without getting stuck', () => {
  const r = { s: 99 }; let ok = 0, n = 0, ticksSum = 0;
  for (const id of ARENAS) {
    for (let k = 0; k < 14; k++) {
      const { st, spec } = running('duel', id, 100 + k, ['normal', 'normal'], { timeSec: 1800, fragLimit: 0 }); spec.bots = { 1: 'normal' };
      const dir = B.createDirector(st, spec), bot = dir.bots[1], a = st.entities[0], b = st.entities[1];
      bot.p.viewTiles = 0; bot.p.closeAware = 0;                                   // blind: only navigation is under test
      b.x = a.x; b.y = a.y; place(b, 1.5, 1.5, 0);
      let gx, gy; do { gx = 1 + E.rngInt(r, st.arena.w - 2); gy = 1 + E.rngInt(r, st.arena.h - 2); } while (st.arena.tiles[gy * st.arena.w + gx] !== 0);
      bot.wanderGoal = [gx, gy]; n++;
      let reached = false;
      for (let t = 0; t < 700; t++) {
        bot.wanderTick = st.tick;
        const inp = dir.inputs(st); E.step(st, { 1: inp[1] }); place(b, 1.5, 1.5, 0);
        if (Math.abs(Math.floor(a.x / E.U) - gx) <= 1 && Math.abs(Math.floor(a.y / E.U) - gy) <= 1) { reached = true; ticksSum += t; break; }      // same 3x3 rule the bot uses for 'arrived'
      }
      if (reached) ok++;
    }
  }
  console.log('  physical navigation success ' + ok + '/' + n + ', mean ' + Math.round(ticksSum / Math.max(1, ok)) + ' ticks');
  assert.ok(ok / n >= 0.95, ok + '/' + n);
});

test('stuck recovery: no bot stands still for more than 5 seconds across 80 full matches', () => {
  let worst = 0, events = 0, ticks = 0;
  for (const d of B.DIFFICULTY_ORDER) for (let s = 1; s <= 20; s++) {
    const r = H.runMatch({ seed: s, arena: ARENAS[s % 3], diffs: [d, d] }); worst = Math.max(worst, r.maxStillTicks); events += r.stats.stuckEvents; ticks += r.state.tick;
    assert.ok(r.ended);
  }
  console.log('  stuck events per 1000 ticks: ' + (events * 1000 / ticks).toFixed(2) + ', longest idle ' + (worst / 20).toFixed(1) + ' s');
  assert.ok(worst <= 100, 'longest idle ' + worst + ' ticks');
});

test('respawn resets a bot: no route or memory from before it died', () => {
  const { st, spec } = running('duel', 'dojo', 8, ['normal', 'normal'], { timeSec: 600, fragLimit: 0, damage: 100, respawnSec: 1 });
  const dir = B.createDirector(st, spec); let respawned = false;
  for (let i = 0; i < 1500 && !respawned; i++) {
    const was = st.entities.map((e) => e.alive); E.step(st, dir.inputs(st));
    st.entities.forEach((e, k) => { if (!was[k] && e.alive) { respawned = true; E.step(st, dir.inputs(st)); const b = dir.bots[e.id]; assert.ok(!b.path || Math.abs(b.path[0][0] - Math.floor(e.x / E.U)) <= 3); } });
  }
  assert.ok(respawned, 'someone died and respawned');
});

test('budget: decisions per tick and path searches per tick are bounded and nobody starves', () => {
  const diffs = Array(8).fill('hard');
  const { st, spec } = running('ffa', 'crossroads', 21, diffs, { timeSec: 120, fragLimit: 0 });
  const dir = B.createDirector(st, spec, { maxDecisionsPerTick: 1, pathsPerTick: 1, expandPerPath: 300 });
  let maxDec = 0, prev = 0; const decided = {};
  for (let i = 0; i < 1500 && st.status === 'running'; i++) {
    const inp = dir.inputs(st); maxDec = Math.max(maxDec, dir.stats.decisions - prev); prev = dir.stats.decisions;
    for (const id in dir.bots) decided[id] = Math.max(decided[id] || 0, dir.bots[id].decisions);
    assert.equal(Object.keys(inp).length, 8); E.step(st, inp);
  }
  assert.equal(maxDec, 1); assert.ok(dir.stats.deferred > 0, 'tight budget defers decisions');
  for (const id in decided) assert.ok(decided[id] > 20, 'bot ' + id + ' still decides regularly');
});

test('device limits slow bots down instead of breaking them (interval multiplier)', () => {
  const fast = H.runMatch({ seed: 4, diffs: ['hard', 'hard'], limits: {} }), slow = H.runMatch({ seed: 4, diffs: ['hard', 'hard'], limits: { intervalMult: 4 } });
  const rate = (r) => r.stats.decisions / r.state.tick;                                                      // a slower bot makes the match longer, so compare per tick
  assert.ok(slow.ended); assert.equal(B.createDirector(running('duel', 'dojo', 1, ['hard', 'hard']).st, { bots: { 1: 'hard' } }, { intervalMult: 4 }).bots[1].p.interval, B.DIFFICULTY.hard.interval * 4);
  assert.ok(rate(slow) < rate(fast) * 0.75, 'decisions per tick: ' + rate(slow).toFixed(3) + ' vs ' + rate(fast).toFixed(3));
});

test('bot-only matches in every mode produce real, consistent results', () => {
  const free = H.runMatch({ mode: 'ffa', arena: 'crossroads', seed: 3, diffs: ['normal', 'normal', 'hard', 'easy', 'expert', 'normal'] });
  assert.ok(free.ended); assert.equal(free.state.result.reason, 'fraglimit');
  assert.equal(free.state.result.scores[0].kills, free.state.rules.fragLimit);
  assert.equal(free.state.result.winner.type, 'entity');
  const total = free.state.entities.reduce((s, e) => s + e.kills, 0), deaths = free.state.entities.reduce((s, e) => s + e.deaths, 0);
  assert.ok(total <= deaths, 'every kill is a death');
  const tdm = H.runMatch({ mode: 'tdm', arena: 'crossroads', seed: 5, diffs: ['normal', 'normal', 'normal', 'normal'] });
  assert.ok(tdm.ended); assert.equal(tdm.state.result.winner.type, 'team'); assert.ok(tdm.state.result.scores[0].score >= 1);
  const spec = H.runMatch({ mode: 'spectator', arena: 'pits', seed: 7, diffs: ['hard', 'normal', 'easy'] });
  assert.ok(spec.ended); assert.ok(spec.state.entities.every((e) => e.kind === 'bot'));
  const bvb = H.runMatch({ mode: 'botvbot', arena: 'dojo', seed: 8, diffs: ['expert', 'expert', 'hard', 'hard'] });
  assert.ok(bvb.ended && bvb.state.result.hash.length === 8);
});

test('bot matches are reproducible from the seed', () => {
  const a = H.runMatch({ seed: 12, diffs: ['hard', 'normal'] }), b = H.runMatch({ seed: 12, diffs: ['hard', 'normal'] }), c = H.runMatch({ seed: 13, diffs: ['hard', 'normal'] });
  assert.equal(a.state.result.hash, b.state.result.hash); assert.equal(a.state.tick, b.state.tick); assert.notEqual(a.state.result.hash, c.state.result.hash);
});

test('hazards: bots do not stand in hazard tiles and survive a match on The Pits', () => {
  let hazardTicks = 0, total = 0;
  const r = H.runMatch({ mode: 'ffa', arena: 'pits', seed: 31, diffs: ['normal', 'normal', 'normal'], onTick: (st) => { for (const e of st.entities) if (e.alive) { total++; if (E.tileAt(st.arena, Math.floor(e.x / E.U), Math.floor(e.y / E.U)) === 2) hazardTicks++; } } });
  assert.ok(r.ended); assert.ok(hazardTicks / total < 0.01, 'hazard share ' + (hazardTicks / total).toFixed(4));
});

test('performance (DESKTOP Node, not Android): decision and path cost per bot', () => {
  const diffs = Array(8).fill('expert');
  const r = H.runMatch({ mode: 'ffa', arena: 'crossroads', seed: 2, diffs, maxTicks: 3000, rules: { timeSec: 150, fragLimit: 0 } });
  const mean = r.stats.decisionNs / Math.max(1, r.stats.decisions) / 1000, max = r.stats.maxDecisionNs / 1000;
  console.log('  8 expert bots, crossroads: ' + r.stats.decisions + ' decisions, mean ' + mean.toFixed(1) + ' us, max ' + max.toFixed(0) + ' us, ' + r.stats.pathSearches + ' path searches, ' + (r.stats.expansions / Math.max(1, r.stats.pathSearches)).toFixed(0) + ' expansions/search (desktop)');
  assert.ok(mean < 300, 'mean decision under 0.3 ms on desktop');
});

test('custom profile overrides are clamped to hard ranges and junk is ignored', () => {
  const p = B.resolveParams({ difficulty: 'hard', overrides: { reaction: -50, aimErr: 1e9, turn: NaN, viewTiles: '12', attackProb: 55, bogus: 1, __proto__: { x: 1 } } });
  assert.equal(p.reaction, B.OVERRIDE_RANGES.reaction[0]); assert.equal(p.aimErr, B.OVERRIDE_RANGES.aimErr[1]);
  assert.equal(p.turn, B.DIFFICULTY.hard.turn, 'NaN ignored'); assert.equal(p.viewTiles, B.DIFFICULTY.hard.viewTiles, 'strings ignored');
  assert.equal(p.attackProb, 55); assert.ok(!('bogus' in p));
  for (const bad of [null, undefined, 5, 'nonsense', [], { difficulty: 'godlike' }]) assert.equal(B.resolveParams(bad).name, 'normal');
  assert.equal(B.DIFFICULTY.hard.reaction, 4, 'built-in table is never mutated');
  const r = H.runMatch({ seed: 2, diffs: [{ difficulty: 'normal', overrides: { reaction: 2, aimErr: 3 } }, 'normal'] });
  assert.ok(r.ended);
});

test('director can slow every bot down live without breaking the match', () => {
  const { st, spec } = running('duel', 'dojo', 5, ['hard', 'hard'], { timeSec: 60, fragLimit: 0 });
  const dir = B.createDirector(st, spec); const before = dir.bots[1].p.interval;
  dir.setIntervalMult(4); assert.equal(dir.bots[1].p.interval, before * 4); dir.setIntervalMult(1); assert.equal(dir.bots[1].p.interval, before);
  dir.setIntervalMult(1e9); assert.ok(dir.bots[1].p.interval <= before * 8); dir.setIntervalMult(NaN); assert.equal(dir.bots[1].p.interval, before);
  while (st.status === 'running') E.step(st, dir.inputs(st)); assert.equal(st.status, 'ended');
});
