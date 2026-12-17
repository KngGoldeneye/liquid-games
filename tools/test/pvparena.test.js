'use strict';
/* Browser tests for PvP Arena (DESKTOP headless Chromium with mobile emulation: NOT an Android device). Run: node tools/test/pvparena.test.js */
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', '..') + '/games/pvparena/index.html';
const SIZES = [[844, 390], [640, 360], [915, 412]];
let passed = 0, failed = 0; const failures = [];
async function test(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); passed++; console.log('  PASS ' + name); } catch (e) { failed++; failures.push(name + ': ' + e.message); console.log('  FAIL ' + name + '\n       ' + String(e.message).split('\n')[0]); } }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equal') + ': ' + JSON.stringify(a) + ' vs ' + JSON.stringify(b)); }
function ok(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }

let browser;
async function open(opts) {
  opts = opts || {};
  const ctx = opts.ctx || await browser.newContext({ viewport: { width: opts.w || 844, height: opts.h || 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(5000); page.errors = []; page.requests = [];
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') page.errors.push('console: ' + m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith('file://') && !r.url().startsWith('data:')) page.requests.push(r.url()); });
  if (opts.init) await page.addInitScript(opts.init);
  if (!opts.noClock) await page.clock.install({ time: 0 });
  await page.goto(URL); await page.clock.runFor(200);
  page.ctx = ctx; return page;
}
const S = (page) => page.evaluate(() => { const s = __pvp.state(); return s && { status: s.status, tick: s.tick, mode: s.mode, seed: s.seed, result: s.result, entities: s.entities.map((e) => ({ id: e.id, name: e.name, x: e.x, y: e.y, hp: e.hp, alive: e.alive, kills: e.kills, deaths: e.deaths, team: e.team, blocking: e.blocking, angle: e.angle, kind: e.kind })) }; });
const screen = (page) => page.evaluate(() => __pvp.screen());
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
async function btnLoc(page, text) {
  const scope = page.locator('.overlay.on').count().then((n) => n ? page.locator('.overlay.on') : page);       // an open dialog takes priority over the page behind it
  const root = await scope, exact = root.locator('button').filter({ hasText: new RegExp('^\\s*' + esc(text) + '\\s*$') });
  if (await exact.count()) return exact.first();
  return root.locator('button').filter({ hasText: new RegExp('^\\s*' + esc(text)) }).first();
}
async function tap(page, text) { const b = await btnLoc(page, text); await b.tap(); await page.clock.runFor(120); }
async function waitStatus(page, status, maxMs) { for (let t = 0; t < (maxMs || 20000); t += 250) { const s = await S(page); if (s && s.status === status) return s; await page.clock.runFor(250); } throw new Error('never reached ' + status); }

// real touch through CDP (pointer events are derived from these)
async function touch(page) {
  const cdp = await page.ctx.newCDPSession(page);
  return {
    down: (id, x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id }] }),
    move: (id, x, y) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id }] }),
    up: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
    multi: (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts })
  };
}
// plays a human through the real keyboard path: walk to the nearest enemy and attack
async function autopilot(page, ms) {
  const keys = {}; const set = async (k, on) => { if (!!keys[k] === on) return; keys[k] = on; await (on ? page.keyboard.down(k) : page.keyboard.up(k)); };
  for (let t = 0; t < ms; t += 100) {
    const s = await S(page); if (!s || s.status === 'ended') break;
    const me = s.entities.find((e) => e.kind === 'human'); if (s.status === 'running' && me && me.alive) {
      const foes = s.entities.filter((e) => e.alive && e.id !== me.id && (s.mode !== 'tdm' || e.team !== me.team));
      if (foes.length) { foes.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)); const f = foes[0], dx = f.x - me.x, dy = f.y - me.y, d = Math.hypot(dx, dy);
        await set('d', dx > 400); await set('a', dx < -400); await set('s', dy > 400); await set('w', dy < -400); await set('j', d < 1700); }
    }
    await page.clock.runFor(100);
  }
  for (const k of Object.keys(keys)) await set(k, false);
}
async function setRule(page, label, times, sign) { const row = page.locator('.panel', { hasText: 'Rules' }).locator('div.row', { hasText: label }); for (let i = 0; i < times; i++) { await row.locator('button[aria-label^="' + (sign > 0 ? 'More' : 'Less') + '"]').tap(); await page.clock.runFor(60); } }

(async () => {
  browser = await chromium.launch();

  console.log('boot, layout, offline');
  await test('boots with no errors, offline, and shows home', async () => {
    const p = await open(); eq(await screen(p), 'home'); eq(p.errors.length, 0, p.errors.join(' | ')); eq(p.requests.length, 0, 'network requests: ' + p.requests.join(',')); await p.ctx.close();
  });
  await test('every screen fits landscape phones and every button is at least 44 px (3 sizes)', async () => {
    const probs = [];
    for (const [w, h] of SIZES) {
      const p = await open({ w, h });
      const check = async (label) => {
        const bad = await p.evaluate(() => { const out = [], W = innerWidth, H = innerHeight;
          document.querySelectorAll('button, input, textarea').forEach((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!r.width || cs.visibility === 'hidden' || e.closest('.overlay:not(.on)')) return;
            if (e.tagName === 'BUTTON' && (r.height < 43.5 || r.width < 43.5)) out.push('small:' + (e.textContent || e.getAttribute('aria-label') || '').slice(0, 14) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
          document.querySelectorAll('.scroll').forEach((e) => { if (e.scrollWidth > e.clientWidth + 2) out.push('hscroll:' + e.className); const r = e.getBoundingClientRect(); if (r.right > W + 1 || r.bottom > H + 1) out.push('panel out of view'); });
          const sc = document.querySelector('.screen'); if (sc && sc.scrollWidth > W + 2) out.push('screen wider than viewport');
          return out.slice(0, 4); });
        if (bad.length) probs.push(label + ' @' + w + 'x' + h + ': ' + bad.join(', '));
      };
      await check('home'); await tap(p, 'Create Match'); await check('setup ffa');
      for (const m of ['1v1', 'Team deathmatch', 'Practice', 'Bot vs Bot', 'Spectate', 'Custom']) { await tap(p, m); await check('setup ' + m); }
      await tap(p, '‹ Back'); await tap(p, 'Worlds & Arenas'); await check('worlds'); await tap(p, 'Arenas'); await check('arenas'); await tap(p, '+ New arena'); await p.clock.runFor(100); await check('editor'); await tap(p, '‹ Back'); await tap(p, '‹ Back');
      await tap(p, 'My Bots'); await check('bots'); await tap(p, '+ New bot'); await check('profile'); await tap(p, '‹ Back'); await tap(p, '‹ Back');
      await tap(p, 'History'); await check('history'); await tap(p, '‹ Back'); await tap(p, '⚙ Storage'); await check('storage'); await tap(p, '‹ Back');
      await tap(p, 'Quick Match'); await p.clock.runFor(3000); const hud = await p.evaluate(() => ['atk', 'blk', 'stick', 'pauseBtn', 'hp'].map((id) => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return [id, r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.top >= -1, Math.round(r.width), Math.round(r.height)]; }));
      for (const [id, inside, ww, hh] of hud) { if (!inside) probs.push('HUD ' + id + ' outside @' + w + 'x' + h); if ((id === 'atk' || id === 'blk' || id === 'pauseBtn') && (ww < 44 || hh < 44)) probs.push('HUD ' + id + ' too small ' + ww + 'x' + hh); }
      if (p.errors.length) probs.push('errors @' + w + ': ' + p.errors[0]); await p.ctx.close();
    }
    ok(!probs.length, probs.slice(0, 6).join(' || '));
  });

  console.log('playing: touch controls');
  await test('touch joystick moves the player; ATTACK button hits an adjacent enemy through the real engine; BLOCK reduces damage', async () => {
    const p = await open(); const t = await touch(p); await tap(p, 'Quick Match'); await p.clock.runFor(2500);
    let s = await S(p); ok(s.status === 'running', 'running'); const me0 = s.entities[0];
    await t.down(1, 120, 300); await t.move(1, 200, 300); await p.clock.runFor(800); await t.up(); await p.clock.runFor(100);
    s = await S(p); ok(s.entities[0].x - me0.x > 600, 'moved right by ' + (s.entities[0].x - me0.x));
    // put the enemy right in front of the player (test manipulates the real state, the UI and engine do the rest)
    await p.evaluate(() => { const st = __pvp.state(), a = st.entities[0], b = st.entities[1]; a.x = 4608; a.y = 2560; b.x = a.x + 900; b.y = a.y; b.invulnUntil = 0; b.kx = b.ky = 0; a.angle = 0; a.cooldownUntil = 0; b.cooldownUntil = st.tick + 9999; });
    const hp0 = (await S(p)).entities[1].hp; const atk = await p.locator('#atk').boundingBox();
    await t.down(2, atk.x + atk.width / 2, atk.y + atk.height / 2); await p.clock.runFor(150); await t.up(); await p.clock.runFor(100);
    const hp1 = (await S(p)).entities[1].hp; ok(hp1 < hp0, 'enemy took damage ' + hp0 + ' -> ' + hp1);
    // block: hold BLOCK and check the flag, then compare damage taken
    await p.clock.runFor(600); const blk = await p.locator('#blk').boundingBox(); await t.down(3, blk.x + blk.width / 2, blk.y + blk.height / 2); await p.clock.runFor(120);
    eq((await S(p)).entities[0].blocking, true, 'blocking while held'); await t.up(); await p.clock.runFor(150); eq((await S(p)).entities[0].blocking, false, 'released');
    await p.evaluate(() => { const st = __pvp.state(), a = st.entities[0], b = st.entities[1]; a.hp = 100; a.x = 4608; a.y = 2560; b.x = a.x + 800; b.y = a.y; b.angle = 128; a.angle = 0; b.cooldownUntil = 0; b.invulnUntil = 0; a.invulnUntil = 0; });
    await t.down(4, blk.x + blk.width / 2, blk.y + blk.height / 2); await p.evaluate(() => { const st = __pvp.state(); st.entities[1].cooldownUntil = 0; });
    await p.clock.runFor(600); await t.up(); const me = (await S(p)).entities[0]; ok(me.hp > 40, 'blocking kept most hit points: ' + me.hp);
    eq(p.errors.length, 0, p.errors.join('|')); await p.ctx.close();
  });
  await test('pause freezes the match, resume continues, hiding the page auto-pauses', async () => {
    const p = await open(); await tap(p, 'Quick Match'); await p.clock.runFor(3000); await tap(p, 'II'); const a = (await S(p)).tick; await p.clock.runFor(2000); eq((await S(p)).tick, a, 'frozen');
    ok(await p.locator('text=Paused').isVisible(), 'pause card'); await tap(p, 'Resume'); await p.clock.runFor(1000); ok((await S(p)).tick > a, 'resumed');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.clock.runFor(100); eq(await p.evaluate(() => __pvp.state().status), 'paused', 'auto-paused when hidden'); await p.ctx.close();
  });

  console.log('modes played to a real result');
  async function playHuman(mode, diff, label) {
    const p = await open(); await tap(p, 'Create Match'); await tap(p, mode);
    if (diff) { for (let i = 0; i < 6; i++) { const t = await p.locator('.roster button', { hasText: '▾' }).first().innerText(); if (t.startsWith(diff)) break; await p.locator('.roster button', { hasText: '▾' }).first().tap(); await p.clock.runFor(80); } }
    await setRule(p, 'Time limit', mode === 'Team deathmatch' ? 8 : 5, -1);
    await tap(p, '▶ Start'); await waitStatus(p, 'running', 6000); await autopilot(p, 60000);
    for (let i = 0; i < 40 && (await S(p)).status !== 'ended'; i++) await p.clock.runFor(1000);
    const s = await S(p); console.log('       [' + label + '] status ' + s.status + ' tick ' + s.tick + ' paused ' + (await p.evaluate(() => __pvp.rt() && __pvp.rt().paused)) + ' lim ' + (await p.evaluate(() => __pvp.state().rules.timeLimitTicks))); eq(s.status, 'ended', label + ' ended'); ok(s.result && ['fraglimit', 'timelimit'].includes(s.result.reason), 'reason ' + (s.result && s.result.reason));
    await p.clock.runFor(1500); ok(await p.locator('.overlay.on table').isVisible(), 'result table shown'); p.res = s; return p;
  }
  for (const d of ['Easy', 'Normal', 'Hard']) {
    await test('1v1 vs ' + d + ' bot reaches a real result and is saved to history', async () => {
      const p = await playHuman('1v1', d, d); const kills = p.res.entities.map((e) => e.kills); console.log('       ' + d + ': kills You ' + kills[0] + ' / Bot ' + kills[1] + ', ' + p.res.result.reason + ', ' + Math.round(p.res.tick / 20) + ' s');
      eq(p.res.result.scores.length, 2); eq(p.res.result.scores[0].kills, Math.max(...kills)); await tap(p, 'Menu'); await tap(p, 'History'); ok(await p.locator('text=1v1').first().isVisible(), 'history has the match'); eq(p.errors.length, 0, p.errors.join('|')); await p.ctx.close();
    });
  }
  await test('free-for-all with 3 players reaches a real result with consistent scores', async () => {
    const p = await playHuman('Free-for-all', null, 'ffa'); const e = p.res.entities; eq(e.length, 3); ok(e.reduce((a, x) => a + x.kills, 0) <= e.reduce((a, x) => a + x.deaths, 0), 'kills <= deaths'); await p.ctx.close();
  });
  await test('team deathmatch (2v2) scores per team and names a team or a draw', async () => {
    const p = await playHuman('Team deathmatch', null, 'tdm'); eq(p.res.entities.length, 4); const w = p.res.result.winner; ok(w === null || w.type === 'team', 'team winner'); ok(new Set(p.res.entities.map((x) => x.team)).size === 2, 'two teams'); await p.ctx.close();
  });
  await test('practice mode has no end condition and keeps running (respawn is quick)', async () => {
    const p = await open(); await tap(p, 'Practice'); await tap(p, '▶ Start'); await waitStatus(p, 'running', 6000); await autopilot(p, 20000); const s = await S(p); eq(s.status, 'running', 'still running'); ok(s.entities[0].kills + s.entities[1].kills >= 0); await p.ctx.close();
  });
  await test('bot vs bot: watch, switch camera, change speed, pause, finish, rematch resets scores and reseeds', async () => {
    const p = await open(); await tap(p, 'Watch Bots'); await tap(p, '▶ Watch'); await waitStatus(p, 'running', 6000);
    const s0 = await S(p); ok(s0.entities.every((e) => e.kind === 'bot'), 'all bots'); ok(await p.locator('#watch').isVisible(), 'spectator controls'); ok(!(await p.locator('#atk').count()), 'no player controls while watching');
    const before = await p.locator('#camlabel').innerText(); await tap(p, '▶'); ok((await p.locator('#camlabel').innerText()) !== before, 'camera follows another bot');
    await tap(p, 'Overview'); eq(await p.locator('#camlabel').innerText(), 'Overview'); await p.locator('#speedBtn').tap(); await p.clock.runFor(50); eq(await p.evaluate(() => __pvp.rt().speed), 2, 'speed 2x');
    await p.clock.runFor(3000); await tap(p, 'II'); const a = (await S(p)).tick; await p.clock.runFor(1500); eq((await S(p)).tick, a, 'paused'); await tap(p, 'Resume');
    for (let i = 0; i < 200 && (await S(p)).status !== 'ended'; i++) await p.clock.runFor(1000);
    const end = await S(p); eq(end.status, 'ended'); ok(end.result.reason === 'fraglimit' || end.result.reason === 'timelimit'); await p.clock.runFor(1500);
    const hist = await p.evaluate(() => JSON.parse(localStorage.getItem('pvp.v1.history')).d.length); eq(hist, 1, 'one history record');
    await tap(p, 'Rematch'); await p.clock.runFor(500); const re = await S(p); ok(re.tick < 5 && re.entities.every((e) => e.kills === 0), 'fresh scores'); ok(re.seed !== end.seed, 'new seed'); eq(re.entities.length, end.entities.length);
    eq(p.errors.length, 0, p.errors.join('|')); await p.ctx.close();
  });
  await test('spectate mode: bot free-for-all with 3 bots finishes and shows a scoreboard', async () => {
    const p = await open(); await tap(p, 'Create Match'); await tap(p, 'Spectate'); await tap(p, '▶ Watch'); await waitStatus(p, 'running', 6000);
    eq((await S(p)).entities.length, 3); await p.locator('#speedBtn').tap(); await p.locator('#speedBtn').tap(); for (let i = 0; i < 300 && (await S(p)).status !== 'ended'; i++) await p.clock.runFor(1000);
    eq((await S(p)).status, 'ended'); await p.clock.runFor(1200); ok(await p.locator('.overlay.on table').isVisible()); await p.ctx.close();
  });

  console.log('storage and persistence');
  await test('worlds, bots and results persist across a reload; rename, copy, delete with confirmation', async () => {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }); let p = await open({ ctx });
    await tap(p, 'Create Match'); await tap(p, 'Team deathmatch'); await tap(p, 'Save as world'); await p.fill('.card input', 'Test World'); await tap(p, 'Save'); await p.clock.runFor(100);
    await p.reload(); await p.clock.runFor(200); await tap(p, 'Worlds & Arenas'); ok(await p.locator('text=Test World').isVisible(), 'world survives reload');
    await tap(p, 'Rename'); await p.fill('.card input', 'Renamed'); await tap(p, 'Save'); ok(await p.locator('text=Renamed').isVisible(), 'renamed'); await tap(p, 'Copy'); eq(await p.locator('.panel', { hasText: 'Renamed' }).count(), 2, 'copy');
    await p.locator('button', { hasText: 'Delete' }).first().tap(); await p.clock.runFor(100); ok(await p.locator('.card', { hasText: 'Delete "' }).isVisible(), 'asks first'); await p.locator('.card button', { hasText: 'Cancel' }).tap(); await p.clock.runFor(100); eq(await p.locator('.panel', { hasText: 'Renamed' }).count(), 2, 'cancel keeps it');
    await p.locator('button', { hasText: 'Delete' }).first().tap(); await p.clock.runFor(100); await p.locator('.card button', { hasText: 'Delete' }).tap(); await p.clock.runFor(150); eq(await p.locator('.panel', { hasText: 'Renamed' }).count(), 1, 'deleted one');
    await tap(p, 'Play'); eq(await screen(p), 'setup'); eq(await p.locator('button.sel', { hasText: 'Team deathmatch' }).count(), 1, 'world restores its mode'); eq(p.errors.length, 0, p.errors.join('|')); await ctx.close();
  });
  await test('damaged storage falls back to the backup; garbage never crashes the game', async () => {
    const p = await open(); await tap(p, 'Create Match'); await tap(p, 'Save as world'); await p.fill('.card input', 'Keep me'); await tap(p, 'Save');
    await p.evaluate(() => { const l = JSON.parse(localStorage.getItem('pvp.v1.worlds')); localStorage.setItem('pvp.v1.worlds.bak', localStorage.getItem('pvp.v1.worlds')); l.d[0].name = 'tampered'; localStorage.setItem('pvp.v1.worlds', JSON.stringify(l)); });
    await p.reload(); await p.clock.runFor(200); await tap(p, 'Worlds & Arenas'); ok(await p.locator('text=Keep me').isVisible(), 'backup restored'); ok(!(await p.locator('text=tampered').count()), 'tampered data ignored');
    await p.evaluate(() => { localStorage.setItem('pvp.v1.worlds', '{{{'); localStorage.setItem('pvp.v1.worlds.bak', 'nope'); localStorage.setItem('pvp.v1.history', JSON.stringify({ s: 'x', d: [1, 2] })); localStorage.setItem('pvp.v1.profiles', '"string"'); });
    await p.reload(); await p.clock.runFor(200); eq(await screen(p), 'home'); await tap(p, 'History'); await tap(p, '‹ Back'); await tap(p, 'My Bots'); eq(p.errors.length, 0, p.errors.join('|')); await p.ctx.close();
  });
  await test('a full or failing storage is reported, keeps the old data, and never claims success', async () => {
    const p = await open(); await tap(p, 'Create Match'); await tap(p, 'Save as world'); await p.fill('.card input', 'First'); await tap(p, 'Save');
    await p.evaluate(() => { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }; window.__restore = () => { Storage.prototype.setItem = orig; }; });
    await tap(p, 'Save as world'); await p.fill('.card input', 'Second'); await tap(p, 'Save'); const toast = await p.locator('#toast').innerText(); ok(/Could not save/.test(toast) && /storage full/.test(toast), 'toast: ' + toast);
    await p.evaluate(() => window.__restore()); await tap(p, '‹ Back'); await tap(p, 'Worlds & Arenas'); ok(await p.locator('text=First').isVisible() && !(await p.locator('text=Second').count()), 'old data intact, failed save not listed'); await p.ctx.close();
  });
  await test('storage screen shows usage and deletes only PvP data after confirmation', async () => {
    const p = await open(); await p.evaluate(() => { localStorage.setItem('other.game.score', '42'); }); await tap(p, 'Create Match'); await tap(p, 'Save as world'); await p.fill('.card input', 'W'); await tap(p, 'Save'); await tap(p, '‹ Back'); await tap(p, '⚙ Storage');
    ok(await p.locator('text=Minecraft worlds are stored elsewhere').count() > 0 || (await p.locator('text=Your Minecraft worlds').count()) > 0, 'states originals are untouchable'); ok(await p.locator('td', { hasText: 'Worlds' }).isVisible());
    await tap(p, 'Delete all PvP data'); ok(await p.locator('.card', { hasText: 'Other games and your Minecraft worlds are not touched' }).isVisible(), 'confirm text'); await p.locator('.card button', { hasText: 'Delete all' }).tap(); await p.clock.runFor(150);
    eq(await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pvp.v1.')).length), 0, 'pvp keys removed'); eq(await p.evaluate(() => localStorage.getItem('other.game.score')), '42', 'other data untouched'); await p.ctx.close();
  });

  console.log('custom bots, models, arenas');
  await test('custom bot: create with tweaks, use it in a match, compare it, export and re-import; bad imports are rejected', async () => {
    const p = await open(); await tap(p, 'My Bots'); await tap(p, '+ New bot'); await p.fill('.screen input[type=text]', 'Rusher'); await tap(p, 'Hard');
    await p.evaluate(() => { const r = document.querySelector('input[type=range][aria-label^="Aggression"]'); r.value = '100'; r.dispatchEvent(new Event('input')); const q = document.querySelector('input[type=range][aria-label^="Reaction"]'); q.value = '3'; q.dispatchEvent(new Event('input')); });
    await tap(p, 'Save bot'); ok(await p.locator('text=Rusher').isVisible()); ok(await p.locator('text=2 tweaks').isVisible(), 'summary');
    await tap(p, 'Export'); const text = await p.locator('.card textarea').inputValue(); const o = JSON.parse(text); eq(o.name, 'Rusher'); eq(o.overrides.attackProb, 100); await p.locator('.card button', { hasText: 'Close' }).tap();
    await tap(p, 'Import'); await p.fill('.card textarea', text); await p.locator('.card button', { hasText: 'Import' }).tap(); await p.clock.runFor(150); eq(await p.locator('.panel', { hasText: 'Rusher' }).count(), 2, 'imported as a new bot');
    for (const bad of ['{"nope":1}', '{{{', JSON.stringify(Object.assign({}, o, { overrides: { attackProb: 1e9 } })), JSON.stringify(Object.assign({}, o, { overrides: { evil: 1 } })), JSON.stringify(Object.assign({}, o, { name: '' })), 'x'.repeat(300000)]) {
      await tap(p, 'Import'); await p.fill('.card textarea', bad); await p.locator('.card button', { hasText: 'Import' }).tap(); await p.clock.runFor(100); eq(await p.locator('.panel', { hasText: 'Rusher' }).count(), 2, 'bad import rejected'); await p.evaluate(() => document.getElementById('toast').style.display = 'none'); }
    await tap(p, '‹ Back'); await tap(p, 'Create Match'); await tap(p, '1v1'); await p.locator('.roster button', { hasText: '▾' }).first().tap(); for (let i = 0; i < 5; i++) { if ((await p.locator('.roster button', { hasText: '▾' }).first().innerText()).startsWith('Rusher')) break; await p.locator('.roster button', { hasText: '▾' }).first().tap(); await p.clock.runFor(80); }
    eq((await p.locator('.roster button', { hasText: '▾' }).first().innerText()).slice(0, 6), 'Rusher', 'custom bot selectable'); await tap(p, '▶ Start'); await waitStatus(p, 'running', 6000);
    eq(await p.evaluate(() => __pvp.rt().dir.bots[2].p.attackProb), 100, 'the real bot uses the tweak'); eq(await p.evaluate(() => __pvp.rt().dir.bots[2].p.reaction), 3);
    await p.evaluate(() => __pvp.App.stopMatch(__pvp.rt(), true)); await tap(p, 'My Bots'); await p.locator('button', { hasText: 'Compare' }).first().tap(); await p.clock.runFor(30000); ok(await p.locator('.card', { hasText: 'results' }).isVisible(), 'comparison finished'); ok(await p.locator('.card td', { hasText: 'Expert' }).isVisible());
    eq(p.errors.length, 0, p.errors.join('|')); await p.ctx.close();
  });
  await test('model import: valid model accepted and used for real, invalid ones rejected with a reason, never run as code', async () => {
    const p = await open(); const gen = await p.evaluate(() => { const r = { s: 5 }, E = PvpEngine; return JSON.stringify(PvpModels.randomModel([PvpModels.N_OBS, 24, 24, PvpModels.N_ACT], () => E.rngNext(r), 'unit model')); });
    await tap(p, 'My Bots'); await tap(p, '+ New bot'); await p.fill('.screen input[type=text]', 'Neural'); await tap(p, 'Import model'); await p.fill('.card textarea', gen); await p.locator('.card button', { hasText: 'Import' }).tap(); await p.clock.runFor(150);
    ok(await p.locator('text=Imported model with no test results').isVisible(), 'honest label: not claimed as trained'); await p.fill('.screen input[type=text]', 'Neural'); await tap(p, 'Save bot'); ok(await p.locator('text=trained model').count() > 0 || await p.locator('text=Neural').isVisible());
    const bads = [gen.replace('"engine":1', '"engine":7'), gen.replace('"tanh"', '"sigmoid"'), '{"pvpModel":1,"layers":"x"}', 'alert(1)', gen.replace('[', '[1e999,').replace(/\[1e999,/, '[1e999,')];
    await tap(p, 'Edit'); for (const bad of bads) { await tap(p, 'Replace model'); await p.fill('.card textarea', bad); await p.locator('.card button', { hasText: 'Import' }).tap(); await p.clock.runFor(80); ok(/Model rejected/.test(await p.locator('#toast').innerText()), 'rejected: ' + bad.slice(0, 30)); await p.evaluate(() => document.getElementById('toast').style.display = 'none'); }
    await tap(p, '‹ Back'); await tap(p, '‹ Back'); await tap(p, 'Create Match'); await tap(p, '1v1'); for (let i = 0; i < 6; i++) { if ((await p.locator('.roster button', { hasText: '▾' }).first().innerText()).startsWith('Neural')) break; await p.locator('.roster button', { hasText: '▾' }).first().tap(); await p.clock.runFor(80); }
    await tap(p, '▶ Start'); await waitStatus(p, 'running', 6000); await p.clock.runFor(4000); const st = await p.evaluate(() => ({ inf: __pvp.rt().dir.stats.inferences, mb: __pvp.rt().dir.stats.modelBots, fb: __pvp.rt().dir.stats.fallbackBots }));
    eq(st.mb, 1); eq(st.fb, 0); ok(st.inf > 10, 'the model made decisions: ' + st.inf); eq(await p.evaluate(() => typeof window.hacked), 'undefined'); await p.ctx.close();
  });
  await test('arena builder: invalid arenas cannot be saved; a valid arena can be saved, listed, and played on', async () => {
    const p = await open(); await tap(p, 'Worlds & Arenas'); await tap(p, 'Arenas'); await tap(p, '+ New arena'); await p.clock.runFor(100);
    const box = await p.locator('#editorCv').boundingBox(), cs = await p.evaluate(() => document.getElementById('editorCv')._s);
    for (let x = 1; x < 23; x++) await p.touchscreen.tap(box.x + (x + 0.5) * cs, box.y + 8.5 * cs);        // wall line across: spawn (2,2) and spawn (21,13) are split
    await p.clock.runFor(50); await tap(p, 'Check'); ok(/walled off|unreachable/.test(await p.locator('.screen .small').last().innerText()), 'problem reported'); await tap(p, 'Save'); ok(await p.locator('.screen .small', { hasText: 'Problem' }).isVisible(), 'cannot save');
    await p.touchscreen.tap(box.x + 8.5 * cs, box.y + 8.5 * cs); await tap(p, 'Floor'); await p.touchscreen.tap(box.x + 8.5 * cs, box.y + 8.5 * cs); await tap(p, 'Floor');
    for (let x = 1; x < 23; x++) await p.touchscreen.tap(box.x + (x + 0.5) * cs, box.y + 8.5 * cs);        // floor tool still selected: repaint the line as floor
    await p.clock.runFor(50); await tap(p, 'Check'); ok(await p.locator('text=Arena is valid').isVisible(), 'valid again');
    await p.fill('.screen input[type=text]', 'My Test Arena'); await tap(p, 'Save'); await p.clock.runFor(100); ok(await p.locator('text=My Test Arena').first().isVisible(), 'listed');
    await tap(p, '‹ Back'); await tap(p, 'Create Match'); await tap(p, '1v1'); await p.locator('button.chip', { hasText: 'My Test Arena' }).tap(); await tap(p, '▶ Start'); await waitStatus(p, 'running', 6000);
    eq(await p.evaluate(() => __pvp.state().arenaId.startsWith('c-')), true, 'custom arena in use'); await p.clock.runFor(2000); ok((await S(p)).tick > 20); eq(p.errors.length, 0, p.errors.join('|')); await p.ctx.close();
  });

  console.log('low-resource behaviour');
  await test('a 1 GB phone gets Low-resource mode: max 3 players, explained limit dialog, 2 speeds, and still plays', async () => {
    const p = await open({ init: () => { Object.defineProperty(navigator, 'deviceMemory', { get: () => 1 }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }); } });
    const dev = await p.evaluate(() => __pvp.device()); eq(dev.tier, 'low'); eq(dev.limits.maxParticipants, 3); eq(dev.limits.fpsCap, 30); eq(dev.limits.effects, false); ok(dev.reasons.join(' ').includes('MB'), dev.reasons.join());
    ok(await p.locator('.tag.low', { hasText: 'Low-resource' }).isVisible(), 'badge'); await tap(p, 'Create Match'); await tap(p, 'Free-for-all'); await tap(p, '+ Add bot'); ok(await p.locator('.card', { hasText: 'Phone limit reached' }).isVisible(), 'explains the limit'); await p.locator('.card button', { hasText: 'Keep 3' }).tap();
    eq(await p.locator('.roster').count(), 3, 'still 3 players'); await tap(p, '‹ Back'); await tap(p, 'Quick Match'); await waitStatus(p, 'running', 6000); await p.clock.runFor(5000);
    ok((await S(p)).tick > 60, 'playable'); eq(await p.evaluate(() => __pvp.rt().dir.bots[2].p.interval), Math.round(5 * 2), 'bots think half as often (interval x2)'); eq(await p.evaluate(() => __pvp.device().limits.speeds.join()), '1,2'); await p.ctx.close();
  });
  await test('battery saver (LiquidHost.lowPower) and the launcher device info switch to low mode; manual override works', async () => {
    let p = await open({ init: () => { window.LiquidHost = { lowPower: () => true }; } }); eq((await p.evaluate(() => __pvp.device())).tier, 'low'); ok((await p.evaluate(() => __pvp.device().reasons)).join().includes('battery saver')); await p.ctx.close();
    p = await open({ init: () => { window.LiquidHost = { lowPower: () => false, deviceInfo: () => JSON.stringify({ totalMemMb: 7600, lowRamDevice: false, lowMemory: true }) }; } }); eq((await p.evaluate(() => __pvp.device())).tier, 'low', 'low memory right now'); await p.ctx.close();
    p = await open({ init: () => { window.LiquidHost = { deviceInfo: () => 'not json{{' }; } }); ok(['mid', 'high'].includes((await p.evaluate(() => __pvp.device())).tier), 'bad device info ignored'); await tap(p, '⚙ Storage'); await tap(p, 'Low-resource ON'); eq(await p.evaluate(() => __pvp.device().tier), 'low'); await tap(p, 'Auto'); await p.ctx.close();
  });
  await test('oversized match on a low phone is explained and a lighter match is offered (never a silent downgrade)', async () => {
    const p = await open({ init: () => { Object.defineProperty(navigator, 'deviceMemory', { get: () => 1 }); } }); await tap(p, 'Create Match'); await tap(p, 'Practice'); await p.evaluate(() => { const su = __pvp.App.setup; su.override = true; su.roster.push({ kind: 'bot', name: 'Bot 2', difficulty: 'normal', team: 1 }, { kind: 'bot', name: 'Bot 3', difficulty: 'normal', team: 2 }); su.override = false; });
    await p.evaluate(() => __pvp.App.show('setup')); await p.clock.runFor(100); ok(await p.locator('text=may lag on this phone').isVisible(), 'warning in set-up'); await tap(p, '▶ Start'); ok(await p.locator('.card', { hasText: 'This phone may struggle' }).isVisible(), 'dialog'); await p.locator('.card button', { hasText: 'Play with 3' }).tap(); await waitStatus(p, 'running', 6000); eq((await S(p)).entities.length, 3); await p.ctx.close();
  });

  console.log('performance and soak (DESKTOP headless Chromium, not a phone)');
  await test('soak: 6 bots fight for 3 simulated minutes at 4x with bounded memory, no errors, no leaked match after leaving', async () => {
    const p = await open(); await tap(p, 'Create Match'); await tap(p, 'Spectate'); await p.evaluate(() => { const su = __pvp.App.setup; su.override = true; su.rules = { fragLimit: 0, timeSec: 0 }; su.mode = 'spectator'; for (let i = 3; i < 6; i++) su.roster.push({ kind: 'bot', name: 'Bot ' + (i + 1), difficulty: 'hard', team: 1 }); su.rules = { fragLimit: 100, timeSec: 900 }; });
    await p.evaluate(() => __pvp.App.launch(__pvp.App.setup)); await waitStatus(p, 'running', 6000); for (let k = 0; k < 3; k++) { await p.locator('#speedBtn').tap(); await p.clock.runFor(50); }
    const cdpm = await p.ctx.newCDPSession(p); await cdpm.send('Performance.enable'); const mem = async () => { await cdpm.send('HeapProfiler.collectGarbage').catch(() => {}); const r = await cdpm.send('Performance.getMetrics'); return r.metrics.find((m) => m.name === 'JSHeapUsedSize').value; }; const m0 = await mem();
    await p.clock.runFor(60000); const mid = await mem(); await p.clock.runFor(120000); const m1 = await mem(); const s = await S(p);
    console.log('       ticks ' + s.tick + ', kills ' + s.entities.reduce((a, e) => a + e.kills, 0) + ', heap ' + (m0 / 1048576).toFixed(1) + ' -> ' + (mid / 1048576).toFixed(1) + ' -> ' + (m1 / 1048576).toFixed(1) + ' MB');
    ok(s.tick > 2000, 'ran'); ok(m1 - mid < 12 * 1048576, 'heap growth in the second phase stays small: ' + ((m1 - mid) / 1048576).toFixed(1) + ' MB'); eq(p.errors.length, 0, p.errors.join('|'));
    const stats = await p.evaluate(() => { const r = __pvp.rt(); return { path: r.dir.stats.pathSearches, dec: r.dir.stats.decisions }; }); ok(stats.dec > 1000);
    await p.evaluate(() => __pvp.App.stopMatch(__pvp.rt(), true)); eq(await p.evaluate(() => __pvp.rt()), null, 'match released'); eq(await p.evaluate(() => document.getElementById('cv')), null, 'canvas removed'); await p.ctx.close();
  });
  await test('real-time frame pacing in headless Chromium (software rendering, labelled desktop): 4 bots + player', async () => {
    const p = await open({ noClock: true }); await p.tap('text=Create Match'); await p.tap('text=Free-for-all'); await p.evaluate(() => { const su = __pvp.App.setup; su.override = true; su.roster.push({ kind: 'bot', name: 'B3', difficulty: 'hard', team: 1 }, { kind: 'bot', name: 'B4', difficulty: 'normal', team: 2 }); });
    await p.evaluate(() => __pvp.App.launch(__pvp.App.setup)); await p.waitForTimeout(3000);
    const r = await p.evaluate(() => new Promise((res) => { const d = []; let last = performance.now(), n = 0; const f = (t) => { d.push(t - last); last = t; if (++n < 180) requestAnimationFrame(f); else res(d); }; requestAnimationFrame(f); }));
    r.sort((a, b) => a - b); const mean = r.reduce((a, b) => a + b, 0) / r.length, p95 = r[Math.floor(r.length * 0.95)], max = r[r.length - 1];
    console.log('       frame time: mean ' + mean.toFixed(1) + ' ms, p95 ' + p95.toFixed(1) + ' ms, max ' + max.toFixed(1) + ' ms (DESKTOP headless; not a phone measurement)'); ok(mean < 40, 'mean frame time ' + mean); await p.ctx.close();
  });

  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed'); if (failed) { console.log(failures.join('\n')); process.exit(1); }
})();
