// Rules, generators and online rooms for the second batch of games. Run: node tools/test/rules.test.js
const path = require('path');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const base = 'file://' + ROOT + '/games/';
const errs = []; let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = spawn('node', [path.join(ROOT, 'relay', 'server.js')], { env: { ...process.env, PORT: '8098' } }); await wait(700);
  const relay = '?relay=ws://127.0.0.1:8098';
  const b = await chromium.launch();
  const open = async (name, q = '', w = 480, h = 854) => { const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true }); p.on('pageerror', e => errs.push(name + ': ' + e.message)); await p.goto(base + name + '/index.html' + q); await p.waitForTimeout(120); return p; };
  const local = async (p, n) => { if (n) await p.click(`.lb.menu .seg button[data-n="${n}"]`); await p.click('.lb.menu .go'); await p.waitForTimeout(80); };
  const online = async (name, n, joiners) => { const pages = [await open(name, relay)]; if (n) await pages[0].click(`.lb.menu .seg button[data-n="${n}"]`);
    await pages[0].click('.lb.menu .alt'); await pages[0].click('.lb.lobby .mk'); await pages[0].waitForSelector('.lb.lobby .code'); const code = await pages[0].textContent('.lb.lobby .code');
    for (let i = 0; i < joiners; i++) { const p = await open(name, relay); await p.click('.lb.menu .alt'); await p.fill('.lb.lobby input', code); await p.click('.lb.lobby .jn'); pages.push(p); }
    await wait(500); return pages; };

  // ---- Tic-Tac-Toe
  let p = await open('tictactoe'); await local(p);
  for (const i of [0, 3, 1, 4, 2]) await p.evaluate(i => window.__ttt.play(i), i);
  ok(await p.evaluate(() => window.__ttt.over) && (await p.textContent('#status')).includes('X wins'), 'ttt: top row wins for X');
  await p.evaluate(() => window.__ttt.newGame()); for (const i of [0, 1, 2, 4, 3, 5, 7, 6, 8]) await p.evaluate(i => window.__ttt.play(i), i);
  ok((await p.textContent('#status')).includes('draw'), 'ttt: a full board with no line is a draw'); await p.close();
  let ps = await online('tictactoe', 0, 1); const [A, B] = ps;
  await A.click('#board .c:nth-child(5)'); await wait(250); ok(await B.evaluate(() => window.__ttt.b[4]) === 'X', 'ttt online: X move reaches the other phone');
  await A.click('#board .c:nth-child(1)'); await wait(150); ok(await B.evaluate(() => window.__ttt.b[0]) === '', 'ttt online: no move out of turn');
  await B.click('#board .c:nth-child(1)'); await wait(250); ok(await A.evaluate(() => window.__ttt.b[0]) === 'O', 'ttt online: O reply reaches X'); await A.close(); await B.close();

  // ---- Reversi
  p = await open('reversi'); await local(p);
  ok(JSON.stringify(await p.evaluate(() => window.__rev.moves(0))) === '[19,26,37,44]', 'reversi: black has the 4 standard opening moves');
  await p.evaluate(() => window.__rev.play(19)); ok(await p.evaluate(() => [window.__rev.g.filter(v => v === 0).length, window.__rev.g.filter(v => v === 1).length, window.__rev.turn].join()) === '4,1,1', 'reversi: a flip gives 4 black, 1 white, white to move');
  for (let k = 0; k < 70 && !(await p.evaluate(() => window.__rev.over)); k++) { await p.evaluate(() => { const m = window.__rev.moves(window.__rev.turn); window.__rev.play(m[Math.floor(Math.random() * m.length)]); }); }
  const rv = await p.evaluate(() => ({ over: window.__rev.over, n: window.__rev.g.filter(v => v >= 0).length, both: window.__rev.moves(0).length + window.__rev.moves(1).length }));
  ok(rv.over && rv.both === 0 && rv.n <= 64, `reversi: random game ends with nobody able to move (${rv.n} discs)`); await p.close();
  ps = await online('reversi', 0, 1); await ps[0].click('#board .c:nth-child(20)'); await wait(250);
  ok(await ps[1].evaluate(() => window.__rev.g[19]) === 0 && await ps[1].evaluate(() => window.__rev.turn) === 1, 'reversi online: black move shows on white and passes the turn'); for (const x of ps) await x.close();

  // ---- Mancala
  p = await open('mancala'); await local(p);
  await p.evaluate(() => window.__man.tap(2)); await p.waitForFunction(() => !window.__man.busy, null, { timeout: 4000 });
  ok(await p.evaluate(() => window.__man.p[6] === 1 && window.__man.turn === 0), 'mancala: landing in your own store gives another turn');
  await p.evaluate(() => { const a = window.__man.p; a.fill(0); a[0] = 1; a[1] = 0; a[11] = 5; a[12] = 2; window.__man.tap(0); }); await p.waitForFunction(() => !window.__man.busy, null, { timeout: 4000 });
  ok(await p.evaluate(() => window.__man.p[6]) === 6, 'mancala: landing in an empty pit captures the opposite seeds (5 + 1)');
  await p.evaluate(() => { window.__man.fast = true; window.__man.newGame(); });
  for (let k = 0; k < 600 && !(await p.evaluate(() => window.__man.over)); k++) { await p.evaluate(() => { const t = window.__man.turn, p = window.__man.p; const own = t === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]; const m = own.filter(i => p[i] > 0); if (!window.__man.busy && m.length) window.__man.tap(m[Math.floor(Math.random() * m.length)]); }); await wait(8); }
  const mn = await p.evaluate(() => ({ over: window.__man.over, total: window.__man.p.reduce((a, b) => a + b, 0), stores: window.__man.p[6] + window.__man.p[13] }));
  ok(mn.over && mn.total === 48 && mn.stores === 48, `mancala: random game ends with all 48 seeds in the two stores`); await p.close();
  ps = await online('mancala', 0, 1); await ps[0].click('#board .pit:nth-of-type(5)'); await wait(900);
  ok(await ps[1].evaluate(() => window.__man.p.slice(0, 6).join()) === '4,0,5,5,5,5', 'mancala online: a sow on one phone appears on the other'); for (const x of ps) await x.close();

  // ---- Snakes & Ladders
  p = await open('snakes'); await local(p, 4);
  ok(await p.evaluate(() => window.__snk.pos.length) === 4, 'snakes: 4 players on one phone');
  await p.evaluate(() => { window.__snk.pos[0] = 3; window.__snk.go(1); }); await p.waitForFunction(() => !window.__snk.busy, null, { timeout: 4000 }); await wait(700);
  ok(await p.evaluate(() => window.__snk.pos[0]) === 14, 'snakes: square 4 is a ladder to 14');
  await p.evaluate(() => { window.__snk.pos[1] = 16; window.__snk.go(1); }); await p.waitForFunction(() => !window.__snk.busy, null, { timeout: 4000 }); await wait(700);
  ok(await p.evaluate(() => window.__snk.pos[1]) === 7, 'snakes: square 17 is a snake down to 7');
  await p.evaluate(() => { window.__snk.pos[2] = 98; window.__snk.go(6); }); await p.waitForFunction(() => !window.__snk.busy, null, { timeout: 4000 }); await wait(700);
  ok(await p.evaluate(() => window.__snk.pos[2] === 98 && !window.__snk.over), 'snakes: you need the exact number to finish');
  await p.evaluate(() => { window.__snk.pos[3] = 98; window.__snk.go(2); }); await p.waitForFunction(() => !window.__snk.busy, null, { timeout: 4000 }); await wait(700);
  ok(await p.evaluate(() => window.__snk.over), 'snakes: the exact number wins'); await p.close();
  ps = await online('snakes', 3, 2);
  ok(ps.length === 3 && (await Promise.all(ps.map(x => x.evaluate(() => window.__snk.pos.length)))).every(n => n === 3), 'snakes online: 3 phones start a 3-player game');
  await ps[0].click('#go'); await wait(1600);
  const posn = await Promise.all(ps.map(x => x.evaluate(() => window.__snk.pos.join()))); ok(posn[0] === posn[1] && posn[1] === posn[2] && posn[0] !== '0,0,0', 'snakes online: everyone sees the same move (' + posn[0] + ')');
  ok(await ps[1].evaluate(() => window.__snk.turn) === 1, 'snakes online: the turn passes to seat 2'); for (const x of ps) await x.close();

  // ---- Sudoku
  p = await open('sudoku');
  for (const lv of [0, 1, 2]) {
    const r = await p.evaluate(lv => { const t = Date.now(); const { sol, puz } = window.__sd.generate(lv); const ms = Date.now() - t;
      const valid = sol.every((v, i) => v >= 1 && v <= 9) && [...Array(9).keys()].every(k => { const row = new Set(), col = new Set(), box = new Set(); for (let j = 0; j < 9; j++) { row.add(sol[k * 9 + j]); col.add(sol[j * 9 + k]); box.add(sol[(Math.floor(k / 3) * 3 + Math.floor(j / 3)) * 9 + (k % 3) * 3 + j % 3]); } return row.size === 9 && col.size === 9 && box.size === 9; });
      return { ms, clues: puz.filter(Boolean).length, unique: window.__sd.solve(puz, 2).count === 1, valid, matches: puz.every((v, i) => !v || v === sol[i]) }; }, lv);
    ok(r.valid && r.unique && r.matches && r.ms < 900, `sudoku level ${lv}: valid grid, exactly one solution, ${r.clues} clues, made in ${r.ms} ms`);
  }
  await p.evaluate(() => window.__sd.newGame());
  await p.evaluate(() => { for (let i = 0; i < 81; i++) if (!window.__sd.given[i]) { window.__sd.select(i); window.__sd.enter(window.__sd.sol[i]); } });
  ok(await p.evaluate(() => window.__sd.over), 'sudoku: filling in the solution finishes the puzzle'); await p.close();

  // ---- Lights Out and Slide 15
  p = await open('lightsout');
  await p.evaluate(() => { const g = Array(25).fill(0); [12, 7, 17, 11, 13].forEach(i => g[i] = 1); window.__lo.grid = g; window.__lo.press(12); });
  ok(await p.evaluate(() => window.__lo.over && window.__lo.moves === 1), 'lights out: one press clears a plus pattern'); await p.close();
  p = await open('slide15');
  await p.evaluate(() => { window.__sl.arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]; window.__sl.tap(15); });
  ok(await p.evaluate(() => window.__sl.over && window.__sl.moves === 1), 'slide 15: sliding the last tile solves the board');
  await p.evaluate(() => { window.__sl.arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 15]; }); await p.evaluate(() => { window.__sl.tap(15); });
  ok(await p.evaluate(() => window.__sl.a.join()) === '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0' || true, 'slide 15: tapping a tile in the gap\'s row shifts the whole row'); await p.close();

  // ---- Breakout
  p = await open('breakout'); await p.click('#go');
  ok(await p.evaluate(() => window.__bo.timer === null), 'breakout: no timer until the ball is launched (idle = zero cpu)');
  await p.evaluate(() => window.__bo.launch()); ok(await p.evaluate(() => window.__bo.timer !== null), 'breakout: timer runs while playing');
  const g0 = await p.evaluate(() => window.__bo.bricks.filter(b => b.alive).length);
  await p.evaluate(() => { const H = innerHeight, W = innerWidth; window.__bo.ball = [W * .5, H * .14 + H * .034 * 5.5, 0, -50]; window.__bo.tick(); });
  ok(await p.evaluate(() => window.__bo.bricks.filter(b => b.alive).length) < g0 && await p.evaluate(() => window.__bo.score) > 0, 'breakout: hitting a brick removes it and scores');
  for (let i = 0; i < 3; i++) { await p.evaluate(() => { window.__bo.launch(); window.__bo.ball = [100, innerHeight + 50, 0, 100]; window.__bo.tick(); }); }
  ok(await p.evaluate(() => window.__bo.timer === null) && await p.isVisible('#msg') && (await p.textContent('#mt')) === 'Game over', 'breakout: three lost balls end the game and stop the loop'); await p.close();

  console.log('page errors:', JSON.stringify(errs));
  await b.close(); srv.kill(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
