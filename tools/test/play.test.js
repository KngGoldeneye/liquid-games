const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const base = 'file://' + ROOT + '/games/';
const SIZES = [[480, 854], [480, 720], [360, 640], [320, 568]];
const errs = []; let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const srv = spawn('node', [path.join(ROOT, 'relay', 'server.js')], { env: { ...process.env, PORT: '8099' } });
  await new Promise(r => setTimeout(r, 700));
  const b = await chromium.launch();
  const open = async (name, w, h, q = '') => { const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true }); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto(base + name + '/index.html' + q); await p.waitForTimeout(150); return p; };
  const fits = async (p, sel, tag) => { const r = await p.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { b: b.bottom, r: b.right, t: b.top, l: b.left, W: innerWidth, H: innerHeight, sh: document.documentElement.scrollHeight }; }, sel);
    ok(r && r.b <= r.H + 1 && r.r <= r.W + 1 && r.l >= -1 && r.t >= 0 && r.sh <= r.H + 1, tag + ' fits ' + (r ? `[${Math.round(r.l)},${Math.round(r.t)}-${Math.round(r.r)},${Math.round(r.b)}] in ${r.W}x${r.H}` : 'missing')); };

  // ---- layout at each small screen
  for (const [w, h] of SIZES) {
    let p = await open('connect4', w, h); await p.click('#local'); await p.waitForTimeout(100); await fits(p, '#board', `c4 ${w}x${h} board`); await fits(p, '#quit', `c4 ${w}x${h} menu btn`); await p.close();
    p = await open('dots', w, h); await p.click('#np button[data-n="4"]'); await p.click('#local'); await p.waitForTimeout(100); await fits(p, '#svg', `dots ${w}x${h} board`); await fits(p, '#quit', `dots ${w}x${h} menu btn`); await fits(p, '#scores', `dots ${w}x${h} scores`); await p.close();
    p = await open('minesweeper', w, h); await fits(p, '#grid', `mines ${w}x${h} grid`); await fits(p, '#new', `mines ${w}x${h} new btn`); await p.close();
    p = await open('pong', w, h); await p.click('#go'); await fits(p, '#c', `pong ${w}x${h} canvas`); await p.close();
    p = await open('quickdraw', w, h); await p.click('#np button[data-n="4"]'); await p.click('#go'); await fits(p, '#field', `qd ${w}x${h} field`); await p.close();
  }

  // ---- connect four logic
  let p = await open('connect4', 480, 854); await p.click('#local');
  for (const c of [0, 1, 0, 1, 0, 1, 0]) await p.evaluate(c => window.__c4.play(c), c);
  ok(await p.evaluate(() => window.__c4.over), 'c4: vertical four ends the game');
  ok((await p.textContent('#turn')).includes('Red wins'), 'c4: red wins message');
  await p.evaluate(() => window.__c4.newGame()); for (const c of [0, 0, 0, 0, 0, 0]) await p.evaluate(c => window.__c4.play(c), c);
  ok(await p.evaluate(() => window.__c4.play(0)) === false, 'c4: a full column refuses another disc'); await p.close();

  // ---- dots and boxes logic: play every edge, 2 and 4 players
  for (const n of [2, 4]) {
    p = await open('dots', 480, 854); await p.click(`#np button[data-n="${n}"]`); await p.click('#local');
    const edges = await p.$$eval('.hit', els => els.map(e => [e.dataset.k, +e.dataset.r, +e.dataset.c]));
    for (const [k, r, c] of edges) await p.evaluate(([k, r, c]) => window.__dots.tap(k, r, c), [k, r, c]);
    const st = await p.evaluate(() => ({ s: window.__dots.score, o: window.__dots.over }));
    ok(st.o && st.s.reduce((a, b) => a + b, 0) === 16, `dots ${n}p: all 16 boxes scored (${st.s.join('/')}) and game over`); await p.close();
  }

  // ---- pong: loop only runs during a rally and stops on a point
  p = await open('pong', 480, 854); await p.click('#go');
  ok(await p.evaluate(() => window.__pong.timer === null), 'pong: no timer before serving (idle = zero cpu)');
  await p.evaluate(() => window.__pong.startRound()); ok(await p.evaluate(() => window.__pong.timer !== null), 'pong: timer runs during a rally');
  await p.evaluate(() => { window.__pong.ball = [240, 900, 0, 300]; window.__pong.tick(); });
  ok(await p.evaluate(() => window.__pong.timer === null && window.__pong.score[0] === 1), 'pong: point scored, timer stopped (top player +1)');
  for (let i = 0; i < 6; i++) { await p.evaluate(() => { window.__pong.startRound(); window.__pong.ball = [240, 900, 0, 300]; window.__pong.tick(); }); }
  ok(await p.isVisible('#menu') && (await p.textContent('#mt')).includes('wins'), 'pong: match ends at 7 and shows the menu'); await p.close();

  // ---- quick draw
  p = await open('quickdraw', 480, 854); await p.click('#np button[data-n="3"]'); await p.click('#go');
  await p.evaluate(() => window.__qd.tap(1)); ok(await p.evaluate(() => window.__qd.state) === 'wait', 'qd: early tap does not end the round');
  await p.waitForFunction(() => window.__qd.state === 'go', null, { timeout: 7000 });
  await p.evaluate(() => window.__qd.tap(1)); ok(await p.evaluate(() => window.__qd.state) === 'go', 'qd: a player who jumped the gun cannot win (round stays open)');
  await p.evaluate(() => window.__qd.tap(2)); ok(await p.evaluate(() => window.__qd.wins.join()) === '0,0,1', 'qd: another player wins the round'); await p.close();

  // ---- minesweeper
  p = await open('minesweeper', 480, 854);
  await p.evaluate(() => window.__ms.dig(40)); ok(await p.evaluate(() => window.__ms.started && !window.__ms.over && window.__ms.cells[40].m === false), 'ms: first dig is safe');
  await p.evaluate(() => { const c = window.__ms.cells; c.forEach((x, i) => { if (!x.m) window.__ms.dig(i); }); });
  ok(await p.evaluate(() => window.__ms.over && window.__ms.opened === 71), 'ms: digging every safe cell wins'); await p.close();

  // ---- online: connect four (2p) and dots (3p) through the relay
  const relay = '?relay=ws://127.0.0.1:8099';
  let A = await open('connect4', 480, 854, relay), B = await open('connect4', 480, 854, relay);
  await A.click('#online'); await A.click('#mk'); await A.waitForSelector('#code'); const code = await A.textContent('#code');
  await B.click('#online'); await B.fill('#jc', code.toLowerCase()); await B.click('#jn');
  await A.waitForSelector('#board .cell', { state: 'visible' }); await B.waitForSelector('#board .cell', { state: 'visible' });
  await A.click('#board .cell[data-c="3"]'); await B.waitForTimeout(250);
  ok(await B.evaluate(() => window.__c4.board[5][3]) === 1, 'online c4: A\'s move shows up on B');
  await A.click('#board .cell[data-c="4"]'); await B.waitForTimeout(150);
  ok(await B.evaluate(() => window.__c4.board[5][4]) === 0, 'online c4: A cannot move twice in a row');
  await B.click('#board .cell[data-c="4"]'); await A.waitForTimeout(250);
  ok(await A.evaluate(() => window.__c4.board[5][4]) === 2, 'online c4: B\'s reply shows up on A');
  for (const [pg, c] of [[A, 0], [B, 1], [A, 0], [B, 1], [A, 0], [B, 1], [A, 0]]) { await pg.click(`#board .cell[data-c="${c}"]`); await pg.waitForTimeout(120); }
  await A.waitForTimeout(200);
  ok((await A.textContent('#turn')).includes('You win') && (await B.textContent('#turn')).includes('lose'), 'online c4: both sides agree who won'); await A.close(); await B.close();

  A = await open('dots', 480, 854, relay); B = await open('dots', 480, 854, relay); const C = await open('dots', 480, 854, relay);
  await A.click('#np button[data-n="3"]'); await A.click('#online'); await A.click('#mk'); await A.waitForSelector('#code'); const code2 = await A.textContent('#code');
  await B.click('#online'); await B.fill('#jc', code2); await B.click('#jn'); await C.click('#online'); await C.fill('#jc', code2); await C.click('#jn');
  await A.waitForSelector('#svg', { state: 'visible' }); await C.waitForSelector('#svg', { state: 'visible' });
  const pages = [A, B, C];
  await A.evaluate(() => window.__dots.tap('h', 0, 0)); await B.waitForTimeout(250);
  ok(await C.evaluate(() => window.__dots.turn) === 1, 'online dots (3p): turn passes to seat 1 on every client');
  await C.evaluate(() => window.__dots.tap('h', 4, 3)); await A.waitForTimeout(150);
  ok(await A.evaluate(() => window.__dots.turn) === 1, 'online dots (3p): a move out of turn is ignored');
  const edges = await A.$$eval('.hit', els => els.map(e => [e.dataset.k, +e.dataset.r, +e.dataset.c]));
  for (const [k, r, c] of edges) { const t = await A.evaluate(() => window.__dots.turn); await pages[t].evaluate(([k, r, c]) => window.__dots.tap(k, r, c), [k, r, c]); await A.waitForTimeout(40); }
  await A.waitForTimeout(300);
  const sc = await Promise.all(pages.map(pg => pg.evaluate(() => window.__dots.score.join('/'))));
  ok(sc[0] === sc[1] && sc[1] === sc[2] && sc[0].split('/').reduce((a, b) => a + +b, 0) === 16, 'online dots (3p): all three clients end with the same scores ' + sc[0]);
  console.log('page errors:', JSON.stringify(errs));
  await b.close(); srv.kill(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
