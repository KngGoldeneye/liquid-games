'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const T = require('../train.js'), M = require('../../models/models.js');
const run = (seed, dir) => { execFileSync('node', [path.join(__dirname, '..', 'train.js'), '--name', 'smoke', '--seed', String(seed), '--gens', '4', '--pop', '8', '--episodes', '2', '--eval', '2', '--workers', '2', '--out', dir], { stdio: 'pipe' }); return JSON.parse(fs.readFileSync(path.join(dir, 'smoke.run.json'), 'utf8')); };

test('training is reproducible: same seed gives the same fitness curve and held-out results; a different seed differs', () => {
  const d1 = fs.mkdtempSync(path.join(os.tmpdir(), 'tr1-')), d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tr2-')), d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'tr3-'));
  const a = run(3, d1), b = run(3, d2), c = run(4, d3);
  assert.deepEqual(a.curve, b.curve); assert.deepEqual(a.heldOut, b.heldOut); assert.notDeepEqual(a.curve, c.curve);
  assert.equal(a.args.sizes.join(), [M.N_OBS, 24, 24, M.N_ACT].join()); assert.ok(a.sources['engine.js'] && a.sources['train.js'], 'source fingerprints are logged');
});
test('a tiny budget makes no claim and exports no model (never labelled trained without evidence)', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tr4-')), r = run(1, d);
  assert.match(r.claim, /^no claim/); assert.equal(r.exported, undefined); assert.deepEqual(fs.readdirSync(d).filter((f) => f.endsWith('.model.json')), []);
});
test('an exported model (if present) passes the strict validator and its metadata matches its recorded evaluation', () => {
  const dir = path.join(__dirname, '..', 'out');
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter((x) => x.endsWith('.model.json')) : []) {
    const r = M.validateText(fs.readFileSync(path.join(dir, f), 'utf8')); assert.ok(r.ok, r.error); const meta = r.model.meta, run = JSON.parse(fs.readFileSync(path.join(dir, f.replace('.model.json', '.run.json')), 'utf8'));
    assert.equal(meta.trainer, 'es-v1'); assert.ok(['easy', 'normal', 'hard'].includes(meta.baseline)); const e = run.heldOut[meta.baseline];
    assert.ok(e.trained.ci[0] > 0.5, 'CI lower bound above 50%'); assert.ok(e.trained.rate > e.untrained.rate + 0.1, 'beats the untrained start'); assert.ok(Math.abs(meta.winRate - e.trained.rate) < 0.001);
  }
});
test('ES helpers: rank shaping is centred and ordered; Wilson interval brackets the rate; gaussian is finite', () => {
  const r = T.ranks([5, 1, 3]); assert.deepEqual(r, [0.5, -0.5, 0]); const w = T.wilson(30, 100); assert.ok(w[0] < 0.3 && w[1] > 0.3 && w[0] > 0.2 && w[1] < 0.4);
  const s = { s: 1 }; for (let i = 0; i < 1000; i++) assert.ok(Number.isFinite(T.gauss(() => require('../../engine/engine.js').rngNext(s))));
});
