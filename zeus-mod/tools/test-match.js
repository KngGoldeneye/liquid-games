const { boot, toCreate } = require('./lib.js');
(async () => { const { b, p } = await boot(); await toCreate(p);
  await p.mouse.click(425, 336); await p.waitForTimeout(2500);
  await p.mouse.click(210, 399); await p.waitForTimeout(1500);             // Start PvP (back on Create New World)
  await p.mouse.click(425, 283); await p.waitForTimeout(800); await p.shot('m_cheats');   // Allow Cheats
  await p.mouse.click(267, 447);                                           // Create New World
  for (let i = 0; i < 13; i++) { await p.waitForTimeout(10000); const l = p.grep(/PVP/).slice(-3); console.log(i * 10 + 's', l.map(x => x.replace(/^.*\[mod:pvp_arena\] /, '')).join(' | ')); if (i == 4 || i == 8 || i == 12) await p.shot("m_" + i); }
  for (const t of ['pvp kill', 'pvp kill']) { await p.keyboard.press('/'); await p.waitForTimeout(500); await p.keyboard.type(t, { delay: 40 }); await p.keyboard.press('Enter'); await p.waitForTimeout(8000); }
  await p.shot('m_end'); require("fs").writeFileSync("/tmp/claude-0/s/831834504969/scratchpad/matchlog.txt", p.logs.join("\n")); await b.close(); })();
