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
  const codeLine = hp.logs.find(l => /Relay LAN join code/.test(l)); const code = codeLine && codeLine.match(/code: (\w+)/)[1]; console.log('CODE', code);
  const paused = hp.logs.some(l => /mods paused/.test(l)); console.log('mods paused message:', paused);
  const G = await boot({ mod: false }); const gp = G.p;
  await gp.waitForTimeout(2500); await gp.mouse.click(425, 411); await gp.waitForTimeout(2500); await gp.mouse.click(425, 383); await gp.waitForTimeout(2500);
  await gp.mouse.click(425, 236); await gp.waitForTimeout(15000); await gp.mouse.click(425, 331); await gp.waitForTimeout(4000);
  await gp.mouse.click(425, 163); await gp.waitForTimeout(500); await gp.keyboard.type(code, { delay: 120 }); await gp.waitForTimeout(1500); await gp.shot('lan_g_code');
  await gp.mouse.click(425, 227); await gp.waitForTimeout(60000); await gp.shot('lan_g_joined');
  const joined = hp.logs.filter(l => /joined the game|logged in|Guest_\d+.*join/i.test(l)).map(x => x.slice(0, 140)); console.log('host join lines', joined.slice(-3).join(' | '));
  const gname = (hp.logs.join('\n').match(/(Guest_\d+)\[embedded\] logged in/) || [])[1]; console.log('guest name', gname);
  await gp.waitForTimeout(25000);
  await gp.keyboard.press('t'); await gp.waitForTimeout(3000); await gp.shot('lan_g_chat'); await gp.keyboard.press('Escape'); await gp.waitForTimeout(1500);
  await gp.keyboard.press('/'); await gp.waitForTimeout(2500); await gp.keyboard.type('trigger pvpgo set 1', { delay: 70 }); await gp.waitForTimeout(800); await gp.keyboard.press('Enter'); await gp.waitForTimeout(15000);
  await gp.shot('lan_g_arena');
  const ok = await chat(hp, 'pvp check'); console.log('mod command received while LAN is open:', ok);
  await hp.shot('lan_h_end'); await gp.waitForTimeout(15000); await gp.shot('lan_g_end');
  fs.writeFileSync(OUT + 'LAN_host.log', hp.logs.join('\n')); fs.writeFileSync(OUT + 'LAN_guest.log', gp.logs.join('\n'));
  await H.b.close(); await G.b.close(); })().catch(e => { console.log('FAIL', e); process.exit(1); });
