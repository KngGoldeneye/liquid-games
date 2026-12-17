// Lobby for every game type (the Game button rebuilds the screen). Screenshots lobby_g1..g5.
const { boot, toCreate } = require('./lib.js');
(async () => { const { b, p } = await boot(); await toCreate(p); await p.mouse.click(425, 336); await p.waitForTimeout(3000);
  for (let g = 1; g <= 5; g++) { await p.shot('lobby_g' + g); if (g < 5) { await p.mouse.click(210, 56); await p.waitForTimeout(2500); } }
  await p.mouse.click(210, 56); await p.waitForTimeout(2500); await p.shot('lobby_wrap');
  console.log(p.grep(/LOBBY-REBUILD-ERR|PVP-TICK-ERROR|Lua|rror/i).join('\n') || 'no lobby errors'); await b.close(); })();
