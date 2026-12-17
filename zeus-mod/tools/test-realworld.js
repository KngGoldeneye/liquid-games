// Real-world path: create a cheats world, mark a block, quit to title, then Select World -> PvP Arena... -> Start -> Play.
// The arena must be built far away and the marker block must still be gold afterwards.
const { boot, toCreate, SH, chat } = require('./lib.js'); const fs = require('fs');
const OUT = '/tmp/claude-0/s/831834504969/scratchpad/cases/';
(async () => { const { b, p } = await boot(); await toCreate(p);
  await p.mouse.click(425, 283); await p.waitForTimeout(600); await p.mouse.click(267, 447); await p.waitForTimeout(40000);
  await chat(p, 'pvp mark'); await p.waitForTimeout(25000);                                  // storage flush takes 10-15 s
  await p.keyboard.press('Escape'); await p.waitForTimeout(3000); await p.mouse.click(425, 347); await p.waitForTimeout(15000);   // Save and Quit to Title
  await p.reload({ waitUntil: 'domcontentloaded' }); for (let i = 0; i < 40; i++) { await p.waitForTimeout(2500); if (await p.evaluate(() => window.__eaglerMenuReady)) break; }   // Zeus cannot start a 2nd integrated server in one page session
  await p.waitForTimeout(2500); await p.mouse.click(425, 411); await p.waitForTimeout(2500); await p.mouse.click(425, 383); await p.waitForTimeout(2500);
  await p.mouse.click(425, 236); await p.waitForTimeout(9000); await p.shot('rw_select');     // Select World
  await p.mouse.click(750, 22); await p.waitForTimeout(3000); await p.shot('rw_lobby');        // our button on Select World
  await p.mouse.click(210, 399); await p.waitForTimeout(2500);                                 // Start PvP -> back to Select World
  await p.mouse.click(425, 150); await p.waitForTimeout(1500); await p.mouse.click(267, 395);  // select world, Play Selected World
  await p.waitForTimeout(150000); await p.shot('rw_a');
  await chat(p, 'pvp check'); await p.waitForTimeout(3000);
  await chat(p, 'pvp view'); await p.waitForTimeout(10000); await p.shot('rw_view');
  await chat(p, 'pvp home'); await p.waitForTimeout(45000); await p.shot('rw_home'); await chat(p, 'pvp check'); await p.waitForTimeout(20000); await chat(p, 'pvp check'); await p.waitForTimeout(3000);
  fs.writeFileSync(OUT + 'RW.log', p.logs.join('\n')); await b.close(); })().catch(e => { console.log('FAIL', e); process.exit(1); });
