#!/usr/bin/env node
'use strict';
/*
 * Off-device trainer for PvP Arena policies. Runs the SAME engine and bot code as the game, headless, on a desktop or server.
 * Algorithm: OpenAI-style Evolution Strategies (antithetic sampling, rank-shaped fitness, Adam), with common random numbers per generation.
 * Nothing here ships in the Android app. A model is exported as "trained" only if it beats a rule-based baseline on held-out seeds
 * with a 95% Wilson interval above 50% AND improves on the untrained starting weights. Otherwise nothing is exported.
 *
 *   node training/train.js --name hunter --seed 1 --gens 60 --pop 32 --episodes 4 [--out training/out] [--workers 4]
 */
const path = require('path'), fs = require('fs'), os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const E = require('../engine/engine.js'), A = require('../engine/arenas.js'), B = require('../bots/bots.js'), M = require('../models/models.js');

const SIZES = [M.N_OBS, 24, 24, M.N_ACT], ARENAS = ['dojo', 'crossroads', 'pits'];
const RANDOM_OPP = (() => { const r = { s: 99 }; return M.randomModel(SIZES, () => E.rngNext(r), 'random-opponent'); })();

// ------------------------------------------------------------------------------------------ one headless duel (the training environment)
/** Policy `model` against `opp` ('easy'|'normal'|'hard'|'expert'|'random'). Returns shaped fitness inputs. */
function episode(model, opp, seed, arenaId, swap) {
  const pid = swap ? 2 : 1, oid = swap ? 1 : 2;
  const cfg = { mode: 'duel', arena: arenaId, seed, participants: [{ id: 1, name: 'A', kind: 'bot', team: 1 }, { id: 2, name: 'B', kind: 'bot', team: 2 }], rules: { timeSec: 40, fragLimit: 3 } };
  const st = E.createMatch(cfg, A.byId(arenaId)); E.start(st);
  const spec = { bots: {} }; spec.bots[pid] = { difficulty: 'normal', model };
  spec.bots[oid] = opp === 'random' ? { difficulty: 'normal', model: RANDOM_OPP } : opp;
  const dir = B.createDirector(st, spec, {});
  while (st.status !== 'ended') E.step(st, st.status === 'running' ? dir.inputs(st) : null);
  const me = st.entities[pid - 1], him = st.entities[oid - 1], w = st.result.winner;
  return { win: w && w.id === pid ? 1 : 0, draw: w ? 0 : 1, dealt: me.damage, taken: him.damage, kills: me.kills, deaths: me.deaths, ticks: st.tick };
}
function fitnessOf(r) { return 3 * r.win + (r.dealt - r.taken) / 100 + 0.5 * r.kills - 0.002 * (r.draw ? 100 : 0); }

// ------------------------------------------------------------------------------------------ worker pool
if (!isMainThread) {
  parentPort.on('message', (job) => {
    const model = M.validate(M.withWeights(job.base, job.theta)); // validated like any import: training can never produce an illegal model
    if (!model.ok) { parentPort.postMessage({ id: job.id, error: model.error }); return; }
    let f = 0, wins = 0, n = 0;
    for (const ep of job.episodes) { const r = episode(model.model, ep.opp, ep.seed, ep.arena, ep.swap); f += fitnessOf(r); wins += r.win; n++; }
    parentPort.postMessage({ id: job.id, fitness: f / n, wins, n });
  });
} else if (require.main === module) main();

function pool(size) {
  const ws = [], q = [], pending = new Map(); let next = 0;
  for (let i = 0; i < size; i++) { const w = new Worker(__filename, { workerData: {} }); w.busy = false; w.on('message', (m) => { w.busy = false; const p = pending.get(m.id); pending.delete(m.id); if (m.error) p.reject(new Error(m.error)); else p.resolve(m); pump(); }); w.on('error', (e) => { for (const p of pending.values()) p.reject(e); }); ws.push(w); }
  function pump() { for (const w of ws) { if (!w.busy && q.length) { const j = q.shift(); w.busy = true; w.postMessage(j.job); } } }
  return { run(job) { return new Promise((resolve, reject) => { job.id = ++next; pending.set(job.id, { resolve, reject }); q.push({ job }); pump(); }); }, close() { ws.forEach((w) => w.terminate()); } };
}

// ------------------------------------------------------------------------------------------ ES helpers
function gauss(rng) { const u = (rng() + 1) / 4294967297, v = (rng() + 1) / 4294967297; return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function ranks(f) { const idx = f.map((v, i) => i).sort((a, b) => f[a] - f[b]), r = new Array(f.length); idx.forEach((i, k) => { r[i] = k / (f.length - 1) - 0.5; }); return r; }
function wilson(w, n) { if (!n) return [0, 1]; const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - m) / d, (c + m) / d]; }
function crc(text) { let c, crc = 0xFFFFFFFF; for (let i = 0; i < text.length; i++) { c = (crc ^ text.charCodeAt(i)) & 255; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crc = (crc >>> 8) ^ c; } return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16); }

/** Held-out evaluation: win rate of `model` against `opp` over arenas x seeds x both sides. */
function evaluate(model, opp, seedBase, perArena) {
  let w = 0, n = 0, dr = 0;
  for (const arena of ARENAS) for (let s = 0; s < perArena; s++) for (const swap of [false, true]) { const r = episode(model, opp, seedBase + s * 13 + (swap ? 1 : 0), arena, swap); n++; w += r.win; dr += r.draw; }
  return { opp, wins: w, draws: dr, n, rate: w / n, ci: wilson(w, n) };
}

async function main() {
  const args = {}; for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];
  const name = (args.name || 'trained-bot').replace(/[^A-Za-z0-9 _-]/g, '').slice(0, 40) || 'trained-bot', seed = +args.seed || 1, gens = +args.gens || 60, popPairs = Math.max(2, Math.floor((+args.pop || 32) / 2)), episodes = +args.episodes || 4;
  const outDir = path.resolve(args.out || path.join(__dirname, 'out')), nWorkers = +args.workers || Math.max(1, Math.min(4, os.cpus().length)), sigma = +args.sigma || 0.12, lr = +args.lr || 0.04;
  fs.mkdirSync(outDir, { recursive: true });
  const rngState = { s: seed }, rng = () => E.rngNext(rngState);
  const base = M.randomModel(SIZES, rng, name), theta0 = M.flatten(base), dim = theta0.length;
  let theta = theta0.slice(), m = new Array(dim).fill(0), v = new Array(dim).fill(0);
  const stages = [['random', 'easy'], ['easy', 'normal'], ['normal', 'hard']]; let stage = 0;
  const p = pool(nWorkers), curve = [], t0 = Date.now(); const log = (s) => console.log(s);
  log('training "' + name + '": dim ' + dim + ', ' + popPairs * 2 + ' candidates x ' + episodes + ' episodes, ' + gens + ' generations, ' + nWorkers + ' workers, seed ' + seed);
  const initial = M.withWeights(base, theta0);
  for (let g = 1; g <= gens; g++) {
    const eps = Array.from({ length: popPairs }, () => Array.from({ length: dim }, () => gauss(rng)));
    const opps = stages[stage], eplist = [];
    for (let k = 0; k < episodes; k++) eplist.push({ opp: opps[k % opps.length], seed: 1000 + g * 101 + k * 7, arena: ARENAS[(g + k) % 3], swap: k % 2 === 1 });   // common random numbers for every candidate
    const jobs = [];
    for (let i = 0; i < popPairs; i++) for (const sgn of [1, -1]) jobs.push(p.run({ base, theta: theta.map((x, d) => x + sgn * sigma * eps[i][d]), episodes: eplist }));
    const res = await Promise.all(jobs), f = res.map((r) => r.fitness), sh = ranks(f), grad = new Array(dim).fill(0);
    for (let i = 0; i < popPairs; i++) { const c = sh[2 * i] - sh[2 * i + 1]; for (let d = 0; d < dim; d++) grad[d] += c * eps[i][d]; }
    for (let d = 0; d < dim; d++) { const gd = grad[d] / (popPairs * sigma); m[d] = 0.9 * m[d] + 0.1 * gd; v[d] = 0.999 * v[d] + 0.001 * gd * gd; theta[d] += lr * (m[d] / (1 - Math.pow(0.9, g))) / (Math.sqrt(v[d] / (1 - Math.pow(0.999, g))) + 1e-8) - 0.0005 * theta[d]; }
    const mean = f.reduce((a, b) => a + b, 0) / f.length, best = Math.max(...f), wr = res.reduce((a, r) => a + r.wins, 0) / res.reduce((a, r) => a + r.n, 0);
    let check = null;
    if (g % 5 === 0 || g === gens) {                                    // progress probe on training-distribution seeds (NOT the held-out set)
      const cur = M.validate(M.withWeights(base, theta)).model, top = stages[stage][stages[stage].length - 1], e = evaluate(cur, top, 500, 4); check = { vs: top, rate: e.rate };
      if (e.rate >= 0.7 && stage < stages.length - 1) { stage++; log('  gen ' + g + ': win rate ' + e.rate.toFixed(2) + ' vs ' + top + ' -> next stage ' + stages[stage].join('+')); }
    }
    curve.push({ gen: g, mean: +mean.toFixed(4), best: +best.toFixed(4), trainWin: +wr.toFixed(3), stage, check });
    if (g % 5 === 0 || g === 1) log('  gen ' + String(g).padStart(3) + '  mean ' + mean.toFixed(3) + '  best ' + best.toFixed(3) + '  win ' + wr.toFixed(2) + (check ? '  probe vs ' + check.vs + ' ' + check.rate.toFixed(2) : '') + '  (' + ((Date.now() - t0) / 1000).toFixed(0) + 's)');
  }
  p.close();
  // ---------------------------------------------------------------------------------------- held-out evaluation (seeds never used in training)
  const trained = M.validate(M.withWeights(base, theta)).model, start = M.validate(initial).model, HELD = 50000, PER = +args.eval || 20;
  const table = {};
  for (const opp of ['random', 'easy', 'normal', 'hard']) table[opp] = { trained: evaluate(trained, opp, HELD, PER), untrained: evaluate(start, opp, HELD, PER) };
  log('\nheld-out evaluation (' + ARENAS.length * PER * 2 + ' duels per row, both sides, unseen seeds):');
  for (const opp of Object.keys(table)) log('  vs ' + opp.padEnd(7) + ' trained ' + table[opp].trained.rate.toFixed(2) + ' [' + table[opp].trained.ci.map((x) => x.toFixed(2)).join('..') + ']   untrained start ' + table[opp].untrained.rate.toFixed(2));
  // claim rule: strongest baseline whose CI lower bound is above 50% for the trained model AND clearly better than the untrained start
  let beaten = null; for (const opp of ['easy', 'normal', 'hard']) { const t = table[opp]; if (t.trained.ci[0] > 0.5 && t.trained.rate > t.untrained.rate + 0.1) beaten = opp; }
  const sources = ['../engine/engine.js', '../bots/bots.js', '../models/models.js', 'train.js'].reduce((o, f) => { o[path.basename(f)] = crc(fs.readFileSync(path.join(__dirname, f), 'utf8')); return o; }, {});
  const run = { name, args: { seed, gens, pop: popPairs * 2, episodes, sigma, lr, sizes: SIZES }, nodeVersion: process.version, seconds: Math.round((Date.now() - t0) / 1000), sources, curve, heldOut: table, claim: beaten ? 'beats the ' + beaten + ' rule-based bot on held-out seeds' : 'no claim: did not beat a baseline with 95% confidence' };
  if (beaten) {
    const e = table[beaten].trained, out = Object.assign({}, trained, { meta: { trainer: 'es-v1', seed, generations: gens, baseline: beaten, winRate: +e.rate.toFixed(3), games: e.n, scenarios: ARENAS.join(','), engine: E.VERSION, trainedAt: Date.now(), note: 'held-out wins: easy ' + table.easy.trained.rate.toFixed(2) + ' normal ' + table.normal.trained.rate.toFixed(2) + ' hard ' + table.hard.trained.rate.toFixed(2) } });
    const text = M.toJSON(out), check = M.validateText(text); if (!check.ok) throw new Error('exported model failed validation: ' + check.error);
    const file = path.join(outDir, name.replace(/ /g, '-') + '.model.json'); fs.writeFileSync(file, text); run.exported = file; log('\nEXPORTED ' + file + ' (' + text.length + ' bytes). ' + run.claim + '.');
  } else log('\nNOT EXPORTED: ' + run.claim + '. No model is labelled trained.');
  fs.writeFileSync(path.join(outDir, name.replace(/ /g, '-') + '.run.json'), JSON.stringify(run, null, 1));
  process.exit(0);
}

module.exports = { episode, evaluate, fitnessOf, wilson, SIZES, ARENAS, RANDOM_OPP, gauss, ranks };
