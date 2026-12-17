// Two automated "players" over the REAL relay LAN: host (mod paused) + a plain guest (no mod). Server-side command blocks aim both at the
// nearest bot (test helper /pvp aim) and the clients hold the real W key and click the real mouse button; kills per player show on the
// server-side scoreboard.  NOT two human beings: it proves the networked match plumbing, not human play.
const { boot, toCreate, chat, SH } = require('./lib.js'); const fs = require('fs');
const OUT = '/tmp/claude-0/s/831834504969/scratchpad/cases/';
async function raw(p, t) { await p.keyboard.press('/'); await p.waitForTimeout(2500); await p.keyboard.type(t, { delay: 70 }); await p.waitForTimeout(800); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); }
async function clicks(p, n, ms) { for (let i = 0; i < n; i++) { await p.mouse.click(160, 90); await p.waitForTimeout(ms); } }
(async () => {
  const H = await boot(); const hp = H.p; await toCreate(hp);
  await hp.mouse.click(425, 283); await hp.waitForTimeout(600); await hp.mouse.click(267, 447); await hp.waitForTimeout(40000);
  await chat(hp, 'pvp go 1 1 4 1 2 2 1'); await hp.waitForTimeout(90000);          // FFA, 8 easy bots, iron kit, first to 10
  await chat(hp, 'pvp aim'); await hp.waitForTimeout(6000);
  // open to LAN (Allow Cheats OFF: friends need no cheats), get the code
  await hp.keyboard.press('Escape'); await hp.waitForTimeout(3000); await hp.mouse.click(530, 251); await hp.waitForTimeout(3000);
  await hp.mouse.click(425, 145); await hp.waitForTimeout(1500); await hp.mouse.click(267, 447); await hp.waitForTimeout(20000);
  const code = (hp.logs.find(l => /Relay LAN join code/.test(l)) || '').match(/code: (\w+)/); console.log('CODE', code && code[1]);
  if (!code) { fs.writeFileSync(OUT + 'LAN2_host.log', hp.logs.join('\n')); await H.b.close(); return; }
  const G = await boot({ mod: false }); const gp = G.p;
  await gp.waitForTimeout(2500); await gp.mouse.click(425, 411); await gp.waitForTimeout(2500); await gp.mouse.click(425, 383); await gp.waitForTimeout(2500);
  await gp.mouse.click(425, 236); await gp.waitForTimeout(15000); await gp.mouse.click(425, 331); await gp.waitForTimeout(4000);
  await gp.mouse.click(425, 163); await gp.waitForTimeout(500); await gp.keyboard.type(code[1], { delay: 120 }); await gp.waitForTimeout(1500);
  await gp.mouse.click(425, 227); await gp.waitForTimeout(60000);
  console.log('guest joined on host:', /\[embedded\] logged in/.test(hp.logs.join('\n')));
  // guest: use the server-side button to get into the arena; host: back into the game (Esc closes the LAN menu)
  await gp.keyboard.press('/'); await gp.waitForTimeout(2500); await gp.keyboard.type('trigger pvpgo set 1', { delay: 70 }); await gp.waitForTimeout(800); await gp.keyboard.press('Enter'); await gp.waitForTimeout(12000);
  // shrink both viewports for the fight: two software-rendered clients saturate the 4 cores (TPS fell to ~6 at 854x480)
  await hp.setViewportSize({ width: 320, height: 180 }); await gp.setViewportSize({ width: 320, height: 180 }); await hp.waitForTimeout(4000);
  // both players: lock the pointer with a click, hold W, and click the mouse button on the sword cooldown (aim = server-side command block)
  await hp.mouse.click(160, 90); await gp.mouse.click(160, 90); await hp.keyboard.down('w'); await gp.keyboard.down('w');
  const secs = +(process.env.FIGHT || 70);
  await Promise.all([clicks(hp, Math.round(secs * 1000 / 650), 650), clicks(gp, Math.round(secs * 1000 / 650), 650)]);
  await hp.keyboard.up('w'); await gp.keyboard.up('w');
  await hp.setViewportSize({ width: 854, height: 480 }); await gp.setViewportSize({ width: 854, height: 480 }); await hp.waitForTimeout(6000);
  await hp.shot('lan2_host'); await gp.shot('lan2_guest');
  // diagnostics from the host: turn command feedback back on, count the surviving bots and list the per-player kill scores
  await raw(hp, 'gamerule send_command_feedback true'); await raw(hp, 'execute if entity @e[type=minecraft:husk]'); await raw(hp, 'scoreboard players list');
  await hp.keyboard.press('t'); await hp.waitForTimeout(2500); await hp.shot('lan2_host_chat'); await hp.keyboard.press('Escape');
  fs.writeFileSync(OUT + 'LAN2_host.log', hp.logs.join('\n')); fs.writeFileSync(OUT + 'LAN2_guest.log', gp.logs.join('\n'));
  await H.b.close(); await G.b.close(); })().catch(e => { console.log('FAIL', e); process.exit(1); });
