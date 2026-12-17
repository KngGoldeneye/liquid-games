// Builds preinstall.js: a self-contained page script that installs the PvP Arena mod into Zeus's
// IndexedDB (same records Zeus's own Mods screen writes). Idempotent; never removes other mods;
// keeps the user's enabled/disabled choice for our mod.
const fs = require('fs'), path = require('path');
const { makeZip } = require('../tools/zeus-harness.js');
const dir = path.join(__dirname, '..', 'pvp_arena');
const meta = fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8'), lua = fs.readFileSync(path.join(dir, 'main.lua'), 'utf8');
const id = JSON.parse(meta).id;
const zip = makeZip({ 'metadata.json': meta, 'main.lua': lua }).toString('base64');
const js = `(function(){try{
var ID=${JSON.stringify(id)},B64=${JSON.stringify(zip)},DB='_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_worlds';
if(window.__pvpPreinstall)return;window.__pvpPreinstall='started';
var bin=Uint8Array.from(atob(B64),function(c){return c.charCodeAt(0)});
var rq=indexedDB.open(DB,1);
rq.onupgradeneeded=function(){var d=rq.result;if(!d.objectStoreNames.contains('filesystem'))d.createObjectStore('filesystem',{keyPath:['path']});};
rq.onerror=function(){window.__pvpPreinstall='error:open'};
rq.onsuccess=function(){var db=rq.result;
 if(!db.objectStoreNames.contains('filesystem')){db.close();window.__pvpPreinstall='error:nostore';return;}
 var tx=db.transaction('filesystem','readwrite'),st=tx.objectStore('filesystem');
 var g=st.get(['zeus/mods.json']);
 g.onsuccess=function(){var list={format:1,mods:[]};
  try{if(g.result&&g.result.data&&g.result.data.byteLength){var p=JSON.parse(new TextDecoder().decode(g.result.data));if(p&&Array.isArray(p.mods))list=p;}}catch(e){}
  if(!list.mods.some(function(m){return m.id===ID}))list.mods.push({enabled:true,id:ID});
  st.put({path:'zeus/mods/.eaglerfsdir',data:new ArrayBuffer(0)});
  st.put({path:'zeus/mods/'+ID+'.zip',data:bin.buffer});
  st.put({path:'zeus/mods.json',data:new TextEncoder().encode(JSON.stringify(list,null,2)).buffer});};
 tx.oncomplete=function(){db.close();window.__pvpPreinstall='done'};
 tx.onerror=tx.onabort=function(){window.__pvpPreinstall='error:tx'};};
}catch(e){window.__pvpPreinstall='error:'+e}})();`;
const chk = process.argv.indexOf('--check');
if (chk > 0) {   // node preinstall/build.js --check <path>: exit 1 if the bundled copy (e.g. the Android asset) differs from what this build generates
  const other = fs.readFileSync(path.resolve(process.argv[chk + 1]), 'utf8');
  if (other === js) { console.log('OK: identical to the generated script (' + js.length + ' bytes)'); process.exit(0); }
  console.error('STALE: ' + process.argv[chk + 1] + ' differs from the current mod; re-run with --out'); process.exit(1);
}
const outArg = process.argv.indexOf('--out');
const outs = [path.join(__dirname, 'preinstall.js')];
if (outArg > 0 && process.argv[outArg + 1]) outs.push(path.resolve(process.argv[outArg + 1]));   // e.g. the Android asset
for (const o of outs) { fs.mkdirSync(path.dirname(o), { recursive: true }); fs.writeFileSync(o, js); console.log('wrote', o, js.length, 'bytes; id', id); }
