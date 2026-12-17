// Clean-first-boot proof of the preinstall script against the real Zeus build (DESKTOP-Chromium only).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const PRE = fs.readFileSync(path.join(__dirname, '..', 'preinstall', 'preinstall.js'), 'utf8');
const SH = '/tmp/claude-0/s/831834504969/scratchpad/shots/';
const ZEUS = process.env.ZEUS || 'file:///home/user/liquid-games/large/eaglercraft-zeus.html';
async function ready(p) { for (let i = 0; i < 40; i++) { await p.waitForTimeout(2500); if (await p.evaluate(() => window.__eaglerMenuReady)) return true; } return false; }
async function newPage(ctx, init) { const p = await ctx.newPage(); p.logs = []; p.on('console', m => p.logs.push(m.text().slice(0, 300))); p.on('pageerror', e => p.logs.push('PAGEERR ' + e.message.slice(0, 200))); if (init) await p.addInitScript(init); return p; }
async function toCreate(p, first) { await p.waitForTimeout(2500); if (first) { await p.mouse.click(425, 411); await p.waitForTimeout(2500); await p.mouse.click(425, 383); await p.waitForTimeout(2500); } await p.mouse.click(425, 236); await p.waitForTimeout(15000); await p.mouse.click(425, 187); await p.waitForTimeout(4000); }
async function fsList(p) { return p.evaluate(async () => { const d = (await indexedDB.databases()).find(x => /worlds/.test(x.name)); if (!d) return null; const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); }); const keys = await new Promise(r => { const q = db.transaction('filesystem').objectStore('filesystem').getAllKeys(); q.onsuccess = () => r(q.result); }); db.close(); return keys.map(k => k[0]).filter(k => /^zeus\//.test(k)); }); }
const res = {}; (async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const mk = () => b.newContext({ viewport: { width: 854, height: 480 } });
  // A: clean profile, preinstall script runs before page scripts
  let ctx = await mk(); let p = await newPage(ctx, PRE);
  await p.goto(ZEUS, { waitUntil: 'domcontentloaded' }); res.A_ready = await ready(p);
  res.A_status = await p.evaluate(() => window.__pvpPreinstall); res.A_keys = await fsList(p);
  await toCreate(p, true); await p.screenshot({ path: SH + 'pre_A.png' });
  await p.mouse.click(425, 336); await p.waitForTimeout(800);
  res.A_clicked = p.logs.some(l => /PVP-BUTTON-CLICKED/.test(l)); res.A_modLoaded = p.logs.some(l => /\[mod:pvp_arena\]/.test(l)); await p.screenshot({ path: SH + 'pre_A2.png' });
  // B: second boot, same profile, no init script at all (persistence)
  await p.close(); const q = await newPage(ctx, null); await q.goto(ZEUS, { waitUntil: 'domcontentloaded' }); res.B_ready = await ready(q); res.B_keys = await fsList(q); await toCreate(q, true);
  await q.screenshot({ path: SH + 'pre_B.png' }); await q.mouse.click(425, 336); await q.waitForTimeout(800); res.B_clicked = q.logs.some(l => /PVP-BUTTON-CLICKED/.test(l));
  // C: pre-existing foreign mod must not be clobbered (re-run script on top)
  await q.evaluate(async () => { const d = (await indexedDB.databases()).find(x => /worlds/.test(x.name)); const db = await new Promise(r => { const rq = indexedDB.open(d.name); rq.onsuccess = () => r(rq.result); }); const tx = db.transaction('filesystem', 'readwrite'); const st = tx.objectStore('filesystem'); st.put({ path: 'zeus/mods.json', data: new TextEncoder().encode(JSON.stringify({ format: 1, mods: [{ enabled: true, id: 'foreign_mod' }, { enabled: false, id: 'pvp_arena' }] })).buffer }); await new Promise(r => tx.oncomplete = r); db.close(); });
  await q.evaluate(() => { delete window.__pvpPreinstall; }); await q.evaluate(PRE); await q.waitForTimeout(1500);
  res.C_status = await q.evaluate(() => window.__pvpPreinstall);
  res.C_list = await q.evaluate(async () => { const d = (await indexedDB.databases()).find(x => /worlds/.test(x.name)); const db = await new Promise(r => { const rq = indexedDB.open(d.name); rq.onsuccess = () => r(rq.result); }); const v = await new Promise(r => { const g = db.transaction('filesystem').objectStore('filesystem').get(['zeus/mods.json']); g.onsuccess = () => r(g.result); }); db.close(); return JSON.parse(new TextDecoder().decode(v.data)); });
  await ctx.close();
  // D: late injection (after page scripts started) on a clean profile - race check
  ctx = await mk(); p = await newPage(ctx, null); await p.goto(ZEUS, { waitUntil: 'commit' }); await p.waitForTimeout(300);
  await p.evaluate(PRE).catch(e => { res.D_evalErr = String(e).slice(0, 100); }); res.D_status0 = await p.evaluate(() => window.__pvpPreinstall).catch(() => null);
  res.D_ready = await ready(p); res.D_status = await p.evaluate(() => window.__pvpPreinstall); await toCreate(p, true); await p.mouse.click(425, 336); await p.waitForTimeout(800);
  res.D_clicked = p.logs.some(l => /PVP-BUTTON-CLICKED/.test(l)); await p.screenshot({ path: SH + 'pre_D.png' });
  await b.close(); console.log(JSON.stringify(res, null, 1));
})().catch(e => { console.log('FAIL', e); process.exit(1); });
