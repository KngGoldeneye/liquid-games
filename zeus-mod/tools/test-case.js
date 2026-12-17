// Run one matrix case: create a cheats world, then `/pvp run a m b l g ff`; collect PVP-* logs.  usage: CASE="1 2 3 3 2 0" NAME=x node test-case.js
const { boot, toCreate, SH, chat } = require('./lib.js'); const fs = require('fs');
const CASE = process.env.CASE || '1 2 3 2 2 0', NAME = process.env.NAME || 'case', SECS = +(process.env.SECS || 120), KILLS = +(process.env.KILLS || 0);
const OUT = '/tmp/claude-0/s/831834504969/scratchpad/cases/'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const { b, p } = await boot(); await toCreate(p);
  if (!process.env.NOCHEATS) { await p.mouse.click(425, 283); await p.waitForTimeout(600); } await p.mouse.click(267, 447);          // Allow Cheats ON, Create
  for (let i = 0; i < 40 && !p.has(/PVP-NEVER/); i++) { await p.waitForTimeout(2000); if (await p.evaluate(() => !!document.title) && i > 12) break; }
  await p.waitForTimeout(8000); await chat(p, 'pvp run ' + CASE);
  for (let t = 0; t < SECS; t += 10) { await p.waitForTimeout(10000); if (t == 60) await p.shot(NAME + '_a'); }
  if (process.env.PULL) { await chat(p, 'pvp pullself'); await p.waitForTimeout(8000); }
  if (process.env.VIEW) { await chat(p, 'pvp view'); await p.waitForTimeout(12000); await p.shot(NAME + '_v'); }
  for (let k = 0; k < KILLS; k++) { await chat(p, 'pvp kill'); await p.waitForTimeout(15000); }
  await p.waitForTimeout(4000); await p.shot(NAME + '_b');
  fs.writeFileSync(OUT + NAME + '.log', p.logs.join('\n')); await b.close(); })().catch(e => { console.log('FAIL', e); process.exit(1); });
