// Lobby settings persistence: change 3 cycle buttons, Start, reload the page (same browser profile), reopen the lobby.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { SH } = require('./lib.js');
const PRE = fs.readFileSync(path.join(__dirname, '..', 'preinstall', 'preinstall.js'), 'utf8');
async function ready(p) { for (let i = 0; i < 40; i++) { await p.waitForTimeout(2500); if (await p.evaluate(() => window.__eaglerMenuReady)) return; } }
async function open(ctx) { const p = await ctx.newPage(); p.logs = []; p.on('console', m => p.logs.push(m.text())); await p.addInitScript(PRE);
  await p.goto('file:///home/user/liquid-games/large/eaglercraft-zeus.html', { waitUntil: 'domcontentloaded' }); await ready(p);
  await p.waitForTimeout(2500); await p.mouse.click(425, 411); await p.waitForTimeout(2500); await p.mouse.click(425, 383); await p.waitForTimeout(2500);
  await p.mouse.click(425, 236); await p.waitForTimeout(15000); await p.mouse.click(425, 187); await p.waitForTimeout(4000); await p.mouse.click(425, 336); await p.waitForTimeout(2500); return p; }
(async () => { const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 854, height: 480 } });
  let p = await open(ctx); await p.screenshot({ path: SH + 'persist_0.png', timeout: 120000 });
  await p.mouse.click(210, 64); await p.waitForTimeout(500); await p.mouse.click(620, 64); await p.waitForTimeout(500); await p.mouse.click(210, 116); await p.waitForTimeout(500);
  await p.screenshot({ path: SH + 'persist_1.png', timeout: 120000 }); await p.mouse.click(210, 399);
  const rd = () => p.evaluate(async () => { const d = (await indexedDB.databases()).find(x => /worlds/.test(x.name)); const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); }); const keys = await new Promise(r => { const g = db.transaction('filesystem').objectStore('filesystem').getAllKeys(); g.onsuccess = () => r(g.result); }); const v = await new Promise(r => { const g = db.transaction('filesystem').objectStore('filesystem').get(['zeus/data/pvp_arena.json']); g.onsuccess = () => r(g.result); }); db.close(); return (v ? new TextDecoder().decode(v.data) : null) + ' | zeus keys: ' + keys.map(k => k[0]).filter(k => /^zeus/.test(k)).join(','); });
  for (let k = 0; k < 6; k++) { await p.waitForTimeout(5000); console.log('t+' + (k + 1) * 5, await rd()); }
  console.log('PAGE1', p.logs.filter(l => /PVP-CFG|PVP-LOBBY|rror/.test(l)).map(x => x.replace(/^.*info: /, '')).join(' | '));
  await p.close();
  p = await open(ctx); await p.screenshot({ path: SH + 'persist_2.png', timeout: 120000 });
  console.log('PAGE2', p.logs.filter(l => /PVP-CFG|PVP-LOBBY|rror/.test(l)).map(x => x.replace(/^.*info: /, '')).join(' | ')); await b.close(); })();
