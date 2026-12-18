// Real LAN: host builds a match, opens the world to LAN through the public relay, a plain guest (NO mod) joins by code.
const { boot, toCreate, chat, SH } = require('./lib.js'); const fs = require('fs');
const OUT = '/tmp/claude-0/s/831834504969/scratchpad/cases/';
async function raw(p, t) { await p.keyboard.press('/'); await p.waitForTimeout(2500); await p.keyboard.type(t, { delay: 60 }); await p.waitForTimeout(800); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); }
(async () => {
  const H = await boot(); const hp = H.p; await toCreate(hp);
  await hp.mouse.click(425, 283); await hp.waitForTimeout(600); await hp.mouse.click(267, 447); await hp.waitForTimeout(40000);
  await chat(hp, 'pvp go 2 1 3 2 2 2 1'); await hp.waitForTimeout(90000); await hp.shot('lan_h_match');
  const st = hp.logs.filter(l => /PVP-STATUS/.test(l)).pop() || ''; const m = st.match(/pos=([\d.\-]+),([\d.\-]+),([\d.\-]+)/); const pos = m ? [Math.round(+m[1]), Math.round(+m[2]), Math.round(+m[3])] : null; console.log('arena pos', pos);
  await hp.keyboard.press('Escape'); await hp.waitForTimeout(3000); await hp.mouse.click(530, 251); await hp.waitForTimeout(3000);
  await hp.mouse.click(425, 145); await hp.waitForTimeout(1500); if (process.env.LANCHEATS !== '0') { await hp.mouse.click(585, 279); await hp.waitForTimeout(1500); } await hp.shot('lan_h_dialog'); await hp.mouse.click(267, 447); await hp.waitForTimeout(20000);
  const paused = hp.logs.some(l => /mods paused/.test(l)); console.log('mods paused message:', paused);
  await hp.waitForTimeout(8000);
  for (let i = 0; i < 3; i++) {
    await raw(hp, 'tellraw @s [{"text":"BOT "},{"nbt":"Pos","entity":"@e[tag=pvpbot,limit=1,sort=nearest]"},{"text":" HP "},{"nbt":"Health","entity":"@s"},{"text":" MODE "},{"nbt":"playerGameType","entity":"@s"}]'); await hp.waitForTimeout(8000);
  }
  await hp.shot('lan3_end');
  fs.writeFileSync(OUT + 'LAN3_host.log', hp.logs.join('\n')); await H.b.close(); })().catch(e => { console.log('FAIL', e); process.exit(1); });
