// Scripted scenario in a fresh cheats world.  STEPS='[{"cmd":"go 2 1 4 2 2 2 1"},{"wait":60000},{"shot":"x"}]' NAME=t node test-seq.js
// A step is {cmd}, {wait} (ms), {shot}, {storage} (log navigator.storage.estimate()) or {home:true} (nothing; use cmd).  Logs -> cases/<NAME>.log
const { boot, toCreate, chat } = require('./lib.js'); const fs = require('fs');
const OUT = '/tmp/claude-0/s/831834504969/scratchpad/cases/'; fs.mkdirSync(OUT, { recursive: true });
const STEPS = JSON.parse(process.env.STEPS || '[]'), NAME = process.env.NAME || 'seq';
(async () => { const { b, p } = await boot(); await toCreate(p);
  if (!process.env.NOCHEATS) { await p.mouse.click(425, 283); await p.waitForTimeout(600); }
  await p.mouse.click(267, 447); await p.waitForTimeout(40000);
  const est = async (tag) => { const e = await p.evaluate(async () => { const r = await navigator.storage.estimate(); return { usage: r.usage, quota: r.quota }; }); p.logs.push('STORAGE ' + tag + ' usage=' + e.usage); return e.usage; };
  for (const st of STEPS) {
    if (st.cmd) { const ok = await chat(p, 'pvp ' + st.cmd); if (!ok) p.logs.push('CHAT-NOT-RECEIVED ' + st.cmd); }
    else if (st.raw) { await p.keyboard.press('/'); await p.waitForTimeout(2500); await p.keyboard.type(st.raw, { delay: 60 }); await p.waitForTimeout(800); await p.keyboard.press('Enter'); await p.waitForTimeout(3000); }
    else if (st.key) { await p.keyboard.press(st.key); await p.waitForTimeout(2500); }
    else if (st.click) { await p.mouse.click(st.click[0], st.click[1]); await p.waitForTimeout(3000); }
    else if (st.ev) { const r = await p.evaluate(st.ev); p.logs.push('EV ' + st.ev.slice(0, 40) + ' => ' + JSON.stringify(r)); }
    else if (st.spam) { for (let i = 0; i < st.spam.n; i++) { await p.mouse.click(427, 240); await p.waitForTimeout(st.spam.ms); } }
    else if (st.mdown) { await p.mouse.move(427, 240); await p.mouse.down(); }
    else if (st.mup) { await p.mouse.up(); }
    else if (st.hold) { for (const k of st.hold) await p.keyboard.down(k); }
    else if (st.release) { for (const k of st.release) await p.keyboard.up(k); }
    else if (st.wait) await p.waitForTimeout(st.wait);
    else if (st.shot) await p.shot(NAME + '_' + st.shot);
    else if (st.storage) await est(st.storage);
    else if (st.quit) { await p.keyboard.press('Escape'); await p.waitForTimeout(3000); await p.mouse.click(425, 347); await p.waitForTimeout(20000); }
  }
  fs.writeFileSync(OUT + NAME + '.log', p.logs.join('\n')); await b.close(); })().catch(e => { console.log('FAIL', e); process.exit(1); });
