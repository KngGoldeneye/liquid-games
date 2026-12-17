// Shared helpers: boot Zeus with the preinstall script on a clean profile and navigate menus (DESKTOP-Chromium).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const PRE = () => fs.readFileSync(path.join(__dirname, '..', 'preinstall', 'preinstall.js'), 'utf8');
const SH = '/tmp/claude-0/s/831834504969/scratchpad/shots/';
exports.SH = SH;
exports.boot = async function (opts) {
  opts = opts || {};
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 854, height: 480 } }); const p = await ctx.newPage(); p.logs = [];
  p.on('console', m => p.logs.push(m.text().slice(0, 600))); p.on('pageerror', e => p.logs.push('PAGEERR ' + e.message.slice(0, 300)));
  if (opts.mod !== false) await p.addInitScript(PRE());
  await p.goto(process.env.ZEUS || 'file:///home/user/liquid-games/large/eaglercraft-zeus.html', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(2500); if (await p.evaluate(() => window.__eaglerMenuReady)) break; }
  p.shot = n => p.screenshot({ path: SH + n + '.png', timeout: 180000 });
  p.has = re => p.logs.some(l => re.test(l)); p.grep = re => p.logs.filter(l => re.test(l));
  return { b, ctx, p };
};
exports.toCreate = async function (p) { // first boot: profile + username dialogs, then Singleplayer -> Create New World
  await p.waitForTimeout(2500); await p.mouse.click(425, 411); await p.waitForTimeout(2500); await p.mouse.click(425, 383); await p.waitForTimeout(2500);
  await p.mouse.click(425, 236); await p.waitForTimeout(15000); await p.mouse.click(425, 187); await p.waitForTimeout(4000);
};

// Type a chat command and confirm the mod received exactly "<t>" (it logs PVP-CMD <args>). Keys are dropped at low fps, so retry.
exports.chat = async function (p, t) {
  const want = t.replace(/^pvp\s*/, '');
  for (let a = 0; a < 4; a++) {
    const before = p.logs.filter(l => l.endsWith('PVP-CMD ' + want)).length;
    await p.keyboard.press('/'); await p.waitForTimeout(2500); await p.keyboard.type(t, { delay: 70 }); await p.waitForTimeout(800); await p.keyboard.press('Enter');
    // the confirming log can be slow at low fps: wait up to 15 s before deciding the keys were dropped (a retry would run the command twice)
    for (let w = 0; w < 30; w++) { await p.waitForTimeout(500); if (p.logs.filter(l => l.endsWith('PVP-CMD ' + want)).length > before) { await p.waitForTimeout(1500); return true; } }
    await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
  }
  return false;
};
