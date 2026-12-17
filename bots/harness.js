'use strict';
// Node-only evaluation harness for bots. Numbers it produces are DESKTOP measurements.
const E = require('../engine/engine.js');
const A = require('../engine/arenas.js');
const B = require('./bots.js');

function makeConfig(mode, arena, seed, diffs, extraRules) {
  const participants = diffs.map((d, i) => ({ id: i + 1, name: 'Bot' + (i + 1), kind: 'bot', difficulty: typeof d === 'string' ? d : d.difficulty, team: (i % 2) + 1 }));
  return { mode, arena, seed, participants, rules: extraRules || undefined };
}
/** Plays one match to its end. diffs: array of difficulty names (one per participant). Returns {state, stats, stuck}. */
function runMatch(opts) {
  const cfg = makeConfig(opts.mode || 'duel', opts.arena || 'dojo', opts.seed, opts.diffs, opts.rules);
  if (!cfg.rules) delete cfg.rules;
  const st = E.createMatch(cfg, A.byId(cfg.arena)); E.start(st);
  const spec = { bots: {} }; cfg.participants.forEach((p) => { spec.bots[p.id] = p.difficulty; });
  const clock = () => Number(process.hrtime.bigint());
  const dir = B.createDirector(st, spec, Object.assign({ clock }, opts.limits || {}));
  let guard = 0, maxStill = 0; const still = {}, last = {};
  while (st.status !== 'ended' && guard++ < (opts.maxTicks || 20000)) {
    E.step(st, st.status === 'running' ? dir.inputs(st) : null);
    if (opts.onTick) opts.onTick(st, dir);
    for (const e of st.entities) {                       // longest time spent without moving while alive and a path was wanted
      const l = last[e.id]; if (e.alive && l && l.x === e.x && l.y === e.y) still[e.id] = (still[e.id] || 0) + 1; else still[e.id] = 0;
      last[e.id] = { x: e.x, y: e.y }; if (still[e.id] > maxStill) maxStill = still[e.id];
    }
  }
  return { state: st, stats: dir.stats, bots: dir.bots, maxStillTicks: maxStill, ended: st.status === 'ended' };
}

// Wilson 95% interval for a win rate
function wilson(wins, n) {
  if (!n) return [0, 1]; const z = 1.96, p = wins / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(c - m) / d, (c + m) / d];
}
/** Pairwise duel A vs B over seeds and arenas (sides swapped). Returns {aWins, bWins, draws, n, rate, ci}. */
function duelSeries(a, b, seeds, arenas, rules) {
  let aw = 0, bw = 0, dr = 0, n = 0, aK = 0, bK = 0;
  for (const arena of arenas) for (let s = 1; s <= seeds; s++) for (const swap of [false, true]) {
    const diffs = swap ? [b, a] : [a, b];
    const r = runMatch({ mode: 'duel', arena, seed: s * 7919 + (swap ? 1 : 0), diffs, rules });
    const w = r.state.result.winner; n++;
    const aId = swap ? 2 : 1;
    const ak = r.state.entities.find((e) => e.id === aId).kills, bk = r.state.entities.find((e) => e.id !== aId).kills; aK += ak; bK += bk;
    if (!w) dr++; else if (w.id === aId) aw++; else bw++;
  }
  const decisive = aw + bw;
  return { aWins: aw, bWins: bw, draws: dr, n, aKills: aK, bKills: bK, rate: decisive ? aw / decisive : 0.5, ci: wilson(aw, decisive), decisive };
}

module.exports = { runMatch, duelSeries, wilson, makeConfig };
