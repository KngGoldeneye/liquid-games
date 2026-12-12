// Tests for the second batch of offline games: Pool, Chess, Checkers, Archery, Ping Pong, Air Hockey, Mini Golf, Solitaire, Hangman, Word Guess, Ball Run.
const { chromium } = require('playwright');
const path = require('path');
const base = 'file://' + path.resolve(__dirname, '..', '..') + '/games/';
const SIZES = [[480, 854], [480, 720], [360, 640], [320, 568]];
const IDS = ['pool', 'chess', 'checkers', 'archery', 'pingpong', 'airhockey', 'minigolf', 'solitaire', 'hangman', 'wordle', 'ballrun'];
const errs = []; let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  const b = await chromium.launch();
  const open = async (n, w = 480, h = 854) => { const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true }); p.on('pageerror', e => errs.push(n + ': ' + e.message)); await p.goto(base + n + '/index.html'); await p.waitForTimeout(120); return p; };
  const ev = (p, f, a) => p.evaluate(f, a);
  // ---- nothing sticks out of the screen, before and after pressing Play
  let bad = 0;
  for (const id of IDS) for (const [w, h] of SIZES) {
    const p = await open(id, w, h);
    for (const click of [false, true]) {
      if (click) { await p.click('#go'); await p.waitForTimeout(150); }
      const off = await p.evaluate(() => { const W = innerWidth, H = innerHeight, out = [];
        document.querySelectorAll('body *').forEach(e => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.closest('#menu.hide') || e.closest('svg') || e.tagName === 'CANVAS' || e.closest('#promo:not(.on)')) return;
          const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
          if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < -1) out.push((e.id || e.className || e.tagName) + ' [' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom) + ']'); });
        return { out: out.slice(0, 4), sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth }; });
      if (off.out.length || off.sh > h + 1 || off.sw > w + 1) { bad++; console.log(id, w + 'x' + h, click ? 'playing' : 'menu', JSON.stringify(off)); }
    }
    await p.close();
  }
  ok(!bad, 'no element sticks out at 480x854, 480x720, 360x640 and 320x568');

  // ---- chess
  let p = await open('chess'); await p.click('#go');
  ok((await ev(p, () => [1, 2, 3, 4].map(d => __chess.perft(d)))).join() === '20,400,8902,197281', 'chess: move counts match the known values (20, 400, 8902, 197281)');
  const q = n => 'abcdefgh'.indexOf(n[0]) + (8 - n[1]) * 8;
  for (const [f, t] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) await ev(p, ([f, t]) => { __chess.tap(f); __chess.tap(t); }, [q(f), q(t)]);
  ok(await ev(p, () => __chess.over) === 'mate' && (await p.textContent('#bar')).includes('Black wins'), "chess: fool's mate ends the game");
  await p.click('#undo'); ok(await ev(p, () => __chess.over) === '', 'chess: undo takes the mate back');
  const cs = await ev(p, () => { const s = __chess.fromBoard(['....k...', 'P.......', '........', '........', '........', '........', '........', 'R...K..R'], 'w', { K: 1, Q: 1, k: 0, q: 0 }); const ms = __chess.legalOf(s); return { promo: ms.filter(m => m.promo).length, k: ms.some(m => m.castle === 'k'), q: ms.some(m => m.castle === 'q') }; });
  ok(cs.promo === 4 && cs.k && cs.q, 'chess: four promotions and both castles');
  ok(await ev(p, () => { let s = __chess.startPos(); const q = n => 'abcdefgh'.indexOf(n[0]) + (8 - n[1]) * 8, mv = (f, t) => { s = __chess.apply(s, __chess.legalOf(s).find(x => x.f === q(f) && x.t === q(t))); }; mv('e2', 'e4'); mv('a7', 'a6'); mv('e4', 'e5'); mv('d7', 'd5'); return __chess.legalOf(s).some(m => m.ep && m.t === q('d6')); }), 'chess: en passant');
  ok(await ev(p, () => __chess.status(__chess.fromBoard(['k.......', '..Q.....', '.K......', '........', '........', '........', '........', '........'], 'b'))) === 'stalemate', 'chess: stalemate is a draw');
  await p.close();

  // ---- checkers
  p = await open('checkers'); await p.click('#go');
  ok((await ev(p, () => [1, 2, 3, 4, 5, 6].map(d => __chk.perft(d)))).join() === '7,49,302,1469,7361,36768', 'checkers: move counts match the known values');
  const jm = await ev(p, () => { const b = Array(64).fill(''); b[42] = 'r'; b[35] = 'b'; b[21] = 'b'; b[7] = 'b'; b[56] = 'r'; return __chk.allMoves(b, 'r').map(x => x.path.join('>') + 'x' + x.caps.length); });
  ok(jm.length === 1 && jm[0].endsWith('x2'), 'checkers: a jump is forced and the double jump is taken');
  await ev(p, () => { __chk.tap(40); __chk.tap(33); }); ok(await ev(p, () => __chk.turn) === 'b', 'checkers: a move passes the turn');
  await p.close();

  // ---- solitaire
  p = await open('solitaire'); await p.click('#go');
  const so = await ev(p, () => ({ tab: __sol.G.tab.map(c => c.length), stock: __sol.G.stock.length, ups: __sol.G.tab.map(c => c.filter(x => x.up).length) }));
  ok(so.tab.join() === '1,2,3,4,5,6,7' && so.stock === 24 && so.ups.every(u => u === 1), 'solitaire: the deal is right');
  await ev(p, () => __sol.tap('stock')); ok(await ev(p, () => __sol.G.waste.length) === 1, 'solitaire: the stock turns a card');
  await ev(p, () => { __sol.G = { stock: [], waste: [], found: [[], [], [], []], tab: [[{ s: 0, r: 1, up: true }], [{ s: 1, r: 2, up: true }], [], [], [], [], []] }; __sol.tap('t0.0'); __sol.tap('t0.0'); });
  ok(await ev(p, () => __sol.G.found[0].length) === 1, 'solitaire: tapping a selected Ace sends it to the foundation');
  await ev(p, () => { __sol.G = { stock: [], waste: [], found: [[], [], [], []], tab: [[{ s: 2, r: 12, up: true }], [{ s: 0, r: 11, up: true }], [], [], [], [], []] }; __sol.tap('t1.0'); __sol.tap('t0.0'); });
  ok(await ev(p, () => __sol.G.tab[0].length) === 2, 'solitaire: a black Jack goes on a red Queen'); await ev(p, () => __sol.undo()); ok(await ev(p, () => __sol.G.tab[1].length) === 1, 'solitaire: undo');
  await p.close();

  // ---- hangman and word guess
  p = await open('hangman'); await p.click('#go'); await ev(p, () => { __hang.word = 'CAT'; __hang.guess('Z'); __hang.guess('C'); __hang.guess('A'); });
  ok(await ev(p, () => __hang.miss) === 1, 'hangman: a wrong letter is a miss'); await ev(p, () => __hang.guess('T')); ok(await ev(p, () => __hang.over) === 'win', 'hangman: win');
  await ev(p, () => { __hang.start(); __hang.word = 'CAT'; 'QWXYZV'.split('').forEach(c => __hang.guess(c)); }); ok(await ev(p, () => __hang.over) === 'lose', 'hangman: six misses lose');
  ok(await ev(p, () => Object.values(__hang.WORDS).join(' ').split(' ').every(w => /^[a-z]{4,12}$/.test(w))), 'hangman: the word list is clean'); await p.close();
  p = await open('wordle'); await p.click('#go');
  ok(await ev(p, () => __wordle.WORDS.every(w => /^[a-z]{5}$/.test(w))), 'wordle: every word has five letters');
  ok(await ev(p, () => __wordle.score('speed', 'abide').join('')) === 'aapap' && await ev(p, () => __wordle.score('llama', 'hello').join('')) === 'ppaaa' && await ev(p, () => __wordle.score('crane', 'crane').join('')) === 'ccccc', 'wordle: repeated letters are scored like the real game');
  await ev(p, () => { __wordle.ans = 'crane'; __wordle.type('slate'); __wordle.press('ENTER'); }); ok(await ev(p, () => __wordle.rows.length) === 1, 'wordle: a guess is scored');
  await ev(p, () => { __wordle.type('crane'); __wordle.press('ENTER'); }); ok(await ev(p, () => __wordle.over) === 'win', 'wordle: win'); await p.close();

  // ---- the physics games
  p = await open('airhockey'); await p.click('#go');
  await ev(p, () => { __air.go(); __air.mal[0].x = 40; __air.mal[1].x = 40; const q = __air.puck; q.x = __air.W() / 2; q.y = __air.H() * .25; q.vx = 0; q.vy = -900; });
  for (let i = 0; i < 80 && (await ev(p, () => __air.score.join())) === '0,0'; i++) await ev(p, () => __air.tick(.03));
  ok((await ev(p, () => __air.score.join())) === '0,1' && !(await ev(p, () => __air.loop)), 'air hockey: a goal scores and the loop stops');
  await ev(p, () => { __air.go(); __air.puck.vx = 60; __air.puck.vy = 0; }); for (let i = 0; i < 200; i++) await ev(p, () => __air.tick(.03)); ok(!(await ev(p, () => __air.loop)), 'air hockey: the loop stops when the puck comes to rest'); await p.close();
  p = await open('pingpong'); await p.click('#go'); await ev(p, () => __pp.serveNow());
  for (let i = 0; i < 200 && (await ev(p, () => __pp.state)) === 'play'; i++) await ev(p, () => __pp.tick(.03));
  ok((await ev(p, () => __pp.score.join())) !== '0,0' && !(await ev(p, () => __pp.loop)), 'ping pong: an unreturned ball scores and the loop stops'); await p.close();
  p = await open('pool'); await p.click('#go');
  ok(await ev(p, () => __pool.balls.length) === 16, 'pool: the rack has 15 balls and the cue ball');
  await ev(p, () => __pool.shoot(0, -1, 1)); for (let i = 0; i < 600 && await ev(p, () => __pool.loop); i++) await ev(p, () => __pool.tick(.033));
  ok(!(await ev(p, () => __pool.loop)) && await ev(p, () => __pool.state) === 'aim', 'pool: the break comes to rest and the loop stops');
  await ev(p, () => { __pool.start(); __pool.cue.x = 50; __pool.cue.y = 150; __pool.shoot(0, 1, .4); }); for (let i = 0; i < 600 && await ev(p, () => __pool.loop); i++) await ev(p, () => __pool.tick(.033));
  ok(await ev(p, () => __pool.state) === 'place' && await ev(p, () => __pool.cur) === 1, 'pool: hitting nothing is a foul and gives ball in hand');
  await ev(p, () => { __pool.start(); __pool.balls.forEach(b => { if (b.n && b.n !== 8) b.out = true; }); __pool.setCur(0); __pool.grp[0] = 'solid'; __pool.before = [8]; __pool.firstHit = 8; __pool.potted = [8]; __pool.evaluate(); });
  ok(await ev(p, () => __pool.winner) === 0, 'pool: the 8 after clearing your group wins'); await p.close();
  p = await open('minigolf'); await p.click('#np button[data-n="1"]'); await p.click('#go');
  ok(await ev(p, () => __golf.state) === 'aim' && await ev(p, () => __golf.HOLES.length) === 9, 'mini golf: nine holes, aiming');
  ok(await ev(p, () => __golf.HOLES.every(h => [h.tee, h.cup].every(([x, y]) => h.walls.every(r => !(x > r[0] - 2 && x < r[0] + r[2] + 2 && y > r[1] - 2 && y < r[1] + r[3] + 2))))), 'mini golf: tee and cup are clear of the walls');
  await ev(p, () => __golf.shoot(0, -1, 1)); for (let i = 0; i < 400 && await ev(p, () => __golf.loop); i++) await ev(p, () => __golf.tick(.033)); ok(!(await ev(p, () => __golf.loop)), 'mini golf: the loop stops when the ball rests'); await p.close();
  p = await open('archery'); await p.click('#go'); await ev(p, () => __arch.down()); await ev(p, () => __arch.release());
  for (let i = 0; i < 30 && (await ev(p, () => __arch.shots.join())) === '0,0'; i++) await ev(p, () => __arch.tick(.05));
  ok((await ev(p, () => __arch.shots.join())) === '1,0', 'archery: the arrow lands and is counted'); await p.waitForTimeout(1100); ok(await ev(p, () => __arch.pl) === 1, 'archery: then it is player 2'); await p.close();
  p = await open('ballrun'); await p.click('#go'); for (let i = 0; i < 60; i++) await ev(p, () => __run.tick(.033));
  let n = 0; while (await ev(p, () => __run.state) === 'play' && n++ < 4000) await ev(p, () => __run.tick(.033));
  await p.waitForTimeout(600); ok(await ev(p, () => __run.state) === 'menu' && !(await ev(p, () => __run.loop)), 'ball run: crashing stops the loop'); await p.close();

  console.log(errs.length ? 'ERRORS ' + errs.join('\n') : 'no page errors'); console.log(fails || errs.length ? (fails + ' FAILED') : 'ALL PASSED'); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
