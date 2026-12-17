const { boot, injectMod } = require('./zeus-harness.js'); const fs = require('fs');
(async () => { const { b, p } = await boot(); await p.waitForTimeout(1000);
  await injectMod(p, 'probe_mod', fs.readFileSync(process.argv[2] || 'probe.lua', 'utf8'));
  await p.reload({ waitUntil: 'domcontentloaded' }); for (let i = 0; i < 40; i++) { await p.waitForTimeout(2500); if (await p.evaluate(() => window.__eaglerMenuReady)) break; }
  await p.waitForTimeout(2500); await p.mouse.click(425, 411); await p.waitForTimeout(2000); await p.mouse.click(425, 383); await p.waitForTimeout(3500); await p.shot('z_title_mod'); for (let i = 0; i < 10; i++) { await p.mouse.click(80, 21 + i * 24); await p.waitForTimeout(300); }
  for (const l of p.logs.filter(l => /\[mod:|\bmod\b.*error|Lua/i.test(l))) console.log(l.replace(/^.*?\[mod:[a-z_]+\] /, '').slice(0, 500));
  await b.close(); })();
