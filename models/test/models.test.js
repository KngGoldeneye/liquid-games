'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../../engine/engine.js');
const A = require('../../engine/arenas.js');
const B = require('../../bots/bots.js');
const M = require('../models.js');
const H = require('../../bots/harness.js');

const rng = (seed) => { const r = { s: seed }; return () => E.rngNext(r); };
const good = () => M.randomModel([M.N_OBS, 24, 24, M.N_ACT], rng(7), 'test model');
const clone = (o) => JSON.parse(JSON.stringify(o));

test('a well-formed model is accepted and normalised', () => {
  const v = M.validate(good()); assert.ok(v.ok, v.error); assert.equal(v.params, 1772); assert.equal(v.macs, 1704); assert.ok(v.macs <= M.MAX_MACS);
  const text = M.toJSON(v.model); assert.ok(text.length < 64 * 1024, 'compact: ' + text.length + ' bytes'); assert.ok(M.validateText(text).ok);
  const again = M.validateText(M.toJSON(M.validateText(text).model)); assert.ok(again.ok);
});

test('rejects malformed, oversized, wrong-version and wrong-layout models', () => {
  const bad = (mut, why) => { const m = clone(good()); mut(m); const r = M.validate(m); assert.equal(r.ok, false, why); assert.ok(typeof r.error === 'string' && r.error.length > 0); return r.error; };
  bad((m) => { m.pvpModel = 2; }, 'version'); bad((m) => { m.format = 'onnx'; }, 'format'); bad((m) => { m.engine = 99; }, 'engine');
  bad((m) => { m.obsSpec = 'obs-v0'; }, 'obs'); bad((m) => { m.actSpec = 'x'; }, 'act');
  bad((m) => { m.name = ''; }, 'empty name'); bad((m) => { m.name = 'x'.repeat(41); }, 'long name'); bad((m) => { m.name = 5; }, 'name type');
  bad((m) => { m.layers = []; }, 'no layers'); bad((m) => { m.layers = 'x'; }, 'layers type');
  bad((m) => { m.layers = [m.layers[0], m.layers[1], m.layers[1], m.layers[1], m.layers[2]]; }, 'too many layers');
  bad((m) => { m.layers[0].in = 26; }, 'input size'); bad((m) => { m.layers[1].in = 5; }, 'chain'); bad((m) => { m.layers[2].out = 21; }, 'output size');
  bad((m) => { m.layers[0].act = 'sigmoid'; }, 'activation'); bad((m) => { m.layers[0].act = '__proto__'; }, 'proto activation');
  bad((m) => { m.layers[0].w.pop(); }, 'weights length'); bad((m) => { m.layers[0].b.push(0); }, 'bias length');
  bad((m) => { m.layers[0].w[3] = 101; }, 'weight range'); bad((m) => { m.layers[0].w[3] = -1e9; }, 'weight huge'); bad((m) => { m.layers[0].w[0] = 'a'; }, 'weight string');
  bad((m) => { m.layers[0].w[0] = null; }, 'weight null'); bad((m) => { m.layers[1].b[0] = [1]; }, 'bias array');
  bad((m) => { m.extra = 1; }, 'unknown top field'); bad((m) => { m.layers[0].code = 'alert(1)'; }, 'unknown layer field');
  bad((m) => { m.meta = []; }, 'meta type'); bad((m) => { m.meta = { script: 'x' }; }, 'meta unknown'); bad((m) => { m.meta = { seed: 'x' }; }, 'meta numeric'); bad((m) => { m.meta = { note: 'x'.repeat(200) }; }, 'meta long');
  const withNaN = clone(good()); withNaN.layers[0].w[0] = NaN; assert.equal(M.validate(withNaN).ok, false, 'NaN');
  const withInf = clone(good()); withInf.layers[0].w[0] = Infinity; assert.equal(M.validate(withInf).ok, false, 'Infinity');
  for (const junk of [null, undefined, 5, 'x', [], true, () => 1]) assert.equal(M.validate(junk).ok, false);
});

test('size limits: the largest legal model is still phone-sized, and anything bigger is rejected', () => {
  const widest = M.randomModel([M.N_OBS, 64, 64, 64, M.N_ACT], rng(1), 'widest');           // 4 layers of 64: the most the format allows
  const w = M.validate(widest); assert.ok(w.ok, w.error); assert.ok(w.params <= M.MAX_PARAMS && w.macs <= M.MAX_MACS, w.params + ' params, ' + w.macs + ' multiplications');
  console.log('  largest legal model: ' + w.params + ' parameters, ' + w.macs + ' multiplications, ' + M.toJSON(w.model).length + ' bytes of JSON');
  assert.ok(M.toJSON(w.model).length < M.MAX_BYTES, 'even the largest legal model fits the file size limit');
  assert.equal(M.validate(M.randomModel([M.N_OBS, 65, M.N_ACT], rng(1), 'huge')).ok, false, 'dimension > 64');
  assert.equal(M.validate(M.randomModel([M.N_OBS, 8, 8, 8, 8, M.N_ACT], rng(1), 'deep')).ok, false, '5 layers');
  const tooLong = M.toJSON(w.model) + ' '.repeat(M.MAX_BYTES); assert.equal(M.validateText(tooLong).ok, false, 'file size limit');
});

test('text import: size limit before parsing, bad JSON, prototype pollution is inert', () => {
  assert.equal(M.validateText('x'.repeat(M.MAX_BYTES + 1)).ok, false); assert.equal(M.validateText('{not json').ok, false); assert.equal(M.validateText(42).ok, false);
  const evil = '{"__proto__":{"polluted":true},"pvpModel":1}'; const r = M.validateText(evil); assert.equal(r.ok, false); assert.equal({}.polluted, undefined);
  const ctor = JSON.stringify(Object.assign(clone(good()), { constructor: { prototype: { x: 1 } } })); assert.equal(M.validateText(ctor).ok, false);
  const withCode = clone(good()); withCode.name = '<script>alert(1)</script>'; const r2 = M.validate(withCode); assert.ok(r2.ok); assert.ok(!/[<>]/.test(r2.model.name), 'markup stripped from names');
});

test('inference is deterministic, bounded and decodes to valid actions', () => {
  const m = M.validate(good()).model, obs = new Array(M.N_OBS).fill(0.3), a = M.infer(m, obs), b = M.infer(m, obs);
  assert.deepEqual(a, b); assert.equal(a.length, M.N_ACT); assert.ok(a.every(Number.isFinite));
  const d = M.decode(a); assert.ok(d.move >= 0 && d.move <= 8 && d.turn >= 0 && d.turn <= 6 && typeof d.attack === 'boolean' && typeof d.block === 'boolean');
  for (let k = 0; k < 200; k++) { const o = Array.from({ length: M.N_OBS }, () => Math.random() * 2 - 1); const dd = M.decode(M.infer(m, o)); assert.ok(dd.move < 9 && dd.turn < 7); }
  const t0 = process.hrtime.bigint(); for (let k = 0; k < 20000; k++) M.infer(m, obs); const us = Number(process.hrtime.bigint() - t0) / 1e3 / 20000;
  console.log('  one inference (1704 multiplications): ' + us.toFixed(2) + ' us (desktop Node, not Android)'); assert.ok(us < 200);
  const inp = M.toInput({ move: 3, turn: 6, attack: true, block: false }, 10); assert.equal(inp.aim, (10 + 32) & 255); assert.ok(Math.abs(inp.mx) <= 1 && Math.abs(inp.my) <= 1 && inp.attack);
  assert.deepEqual(M.toInput({ move: 0, turn: 3, attack: false, block: false }, 50), { mx: 0, my: 0, aim: 50, attack: false, block: false });
});

test('observations have a fixed length, stay in range and never reveal hidden enemies', () => {
  const cfg = H.makeConfig('duel', 'crossroads', 3, ['normal', 'normal']); delete cfg.rules; const st = E.createMatch(cfg, A.byId('crossroads')); E.start(st); while (st.status === 'countdown') E.step(st, null);
  const [a, b] = st.entities;
  const put = (e, tx, ty, ang) => { e.x = Math.round(tx * E.U); e.y = Math.round(ty * E.U); e.angle = ang; };
  put(a, 3.5, 10.5, 0); put(b, 7.5, 10.5, 0);
  let o = M.observe(st, a, {}); assert.equal(o.length, M.N_OBS); assert.ok(o.every((x) => Number.isFinite(x) && x >= -1.0001 && x <= 1.0001), JSON.stringify(o)); assert.equal(o[11], 1, 'visible enemy');
  put(a, 3.5, 5.5, 0); put(b, 3.5, 14.5, 0); st.arena.tiles[10 * st.arena.w + 3] = 1;                  // wall between them
  o = M.observe(st, a, {}); assert.equal(o[11], 0); assert.equal(o[12], 0); assert.equal(o[13], 0); assert.equal(o[14], 0);
  const o2 = (put(b, 24.5, 17.5, 0), M.observe(st, a, {}));                                             // enemy elsewhere, still hidden: observation identical
  assert.deepEqual(o, o2);
});

test('model bots play real matches; an invalid model falls back to the rule-based bot and says so', () => {
  const m = M.validate(good()).model;
  const cfg = H.makeConfig('duel', 'dojo', 4, ['normal', 'normal']); delete cfg.rules; const st = E.createMatch(cfg, A.byId('dojo')); E.start(st);
  const dir = B.createDirector(st, { bots: { 1: { difficulty: 'normal', model: m }, 2: 'normal' } }); assert.equal(dir.stats.modelBots, 1); assert.equal(dir.stats.fallbackBots, 0);
  while (st.status !== 'ended') E.step(st, st.status === 'running' ? dir.inputs(st) : null);
  assert.ok(dir.stats.inferences > 50 && dir.stats.inferences < st.tick / 1, 'inference runs on a schedule, not every tick: ' + dir.stats.inferences + ' in ' + st.tick + ' ticks');
  const st2 = E.createMatch(cfg, A.byId('dojo')); E.start(st2);
  const broken = clone(m); broken.layers[0].w[0] = 1e9;
  const dir2 = B.createDirector(st2, { bots: { 1: { difficulty: 'hard', model: broken }, 2: 'normal' } }); assert.equal(dir2.stats.fallbackBots, 1); assert.equal(dir2.stats.modelBots, 0);
  while (st2.status !== 'ended') E.step(st2, st2.status === 'running' ? dir2.inputs(st2) : null);
  assert.equal(dir2.stats.inferences, 0, 'no model code ran'); assert.ok(dir2.stats.decisions > 0, 'the rule-based planner ran instead');
});

test('model decisions respect the device interval multiplier', () => {
  const m = M.validate(good()).model, count = (mult) => {
    const cfg = H.makeConfig('duel', 'dojo', 6, ['normal', 'normal']); delete cfg.rules; const st = E.createMatch(cfg, A.byId('dojo')); E.start(st);
    const dir = B.createDirector(st, { bots: { 1: { difficulty: 'normal', model: m }, 2: 'normal' } }, { intervalMult: mult }); for (let i = 0; i < 600 && st.status !== 'ended'; i++) E.step(st, st.status === 'running' ? dir.inputs(st) : null);
    return dir.stats.inferences / st.tick;
  };
  assert.ok(count(4) < count(1) * 0.4);
});
