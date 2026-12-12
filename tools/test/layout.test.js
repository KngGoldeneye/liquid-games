const { chromium } = require('playwright');
const path = require('path');
const base = 'file://' + path.resolve(__dirname, '..', '..') + '/games/';
const SIZES = [[480, 854], [480, 720], [360, 640], [320, 568]];
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const g of ['snake', 'tiles', 'memory', 'minesweeper', 'connect4', 'dots', 'pong', 'quickdraw', 'tictactoe', 'reversi', 'mancala', 'snakes', 'sudoku', 'lightsout', 'slide15', 'breakout']) for (const [w, h] of SIZES) {
    const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true }); await p.goto(base + g + '/index.html'); await p.waitForTimeout(100);
    const states = [async () => {}];
    if (g === 'connect4') states.push(async () => p.click('#local'));
    if (g === 'dots') states.push(async () => { await p.click('#np button[data-n="4"]'); await p.click('#local'); });
    if (['tictactoe', 'reversi', 'mancala'].includes(g)) states.push(async () => p.click('.lb.menu .go'));
    if (g === 'snakes') states.push(async () => { await p.click('.lb.menu .seg button[data-n="4"]'); await p.click('.lb.menu .go'); });
    if (g === 'pong' || g === 'breakout') states.push(async () => p.click('#go'));
    if (g === 'quickdraw') states.push(async () => { await p.click('#np button[data-n="4"]'); await p.click('#go'); });
    for (const [i, s] of states.entries()) {
      await s(); await p.waitForTimeout(80);
      const off = await p.evaluate(() => { const W = innerWidth, H = innerHeight, out = [];
        document.querySelectorAll('body *').forEach(e => { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.closest('[style*="display: none"]') || e.closest('.screen:not(.on)') || e.closest('#menu.hide')) return;
          const r = e.getBoundingClientRect(); if (!r.width || !r.height) return; if (e.tagName === 'SVG' || e.closest('svg') || e.closest('canvas')) return;
          if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1) out.push((e.id || e.className || e.tagName) + ' [' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom) + ']'); });
        return out.slice(0, 4); });
      if (off.length) { bad++; console.log(g, w + 'x' + h, 'state', i, 'sticks out:', off.join(' | ')); }
    }
    await p.close();
  }
  console.log(bad ? bad + ' problems' : 'no element sticks out anywhere'); await b.close();
})();
