const { chromium } = require('playwright');
exports.boot = async function (opts) {
  opts = opts || {};
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 854, height: 480 }, acceptDownloads: true }); const p = await ctx.newPage();
  p.logs = []; p.on('console', m => p.logs.push(m.text().slice(0, 8000))); p.on('pageerror', e => p.logs.push('PAGEERR ' + e.message.slice(0, 200)));
  await p.goto('file:///home/user/liquid-games/large/eaglercraft-zeus.html', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 40; i++) { await p.waitForTimeout(2500); if (await p.evaluate(() => window.__eaglerMenuReady)) break; }
  p.shot = (n) => p.screenshot({ path: '/tmp/claude-0/s/831834504969/scratchpad/shots/' + n + '.png' });
  return { b, ctx, p };
};

// ---- direct mod injection (same record shape Zeus writes itself) ----
function crc32(buf) { let c, crc = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 255; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crc = (crc >>> 8) ^ c; } return (crc ^ 0xFFFFFFFF) >>> 0; }
exports.makeZip = function (files) { // stored zip
  const parts = [], cd = []; let off = 0;
  for (const [name, content] of Object.entries(files)) { const nb = Buffer.from(name), data = Buffer.from(content), crc = crc32(data);
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(0, 8); h.writeUInt16LE(0, 10); h.writeUInt16LE(0x21, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nb.length, 26);
    parts.push(h, nb, data);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(0, 10); c.writeUInt16LE(0, 12); c.writeUInt16LE(0x21, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(off, 42);
    cd.push(c, nb); off += 30 + nb.length + data.length; }
  const cdb = Buffer.concat(cd), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(Object.keys(files).length, 8); e.writeUInt16LE(Object.keys(files).length, 10); e.writeUInt32LE(cdb.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cdb, e]);
};
exports.injectMod = async function (p, id, lua) {
  const meta = JSON.stringify({ api: 1, authors: ['dev'], id, main: 'main.lua', name: id, version: '0.0.1' });
  const zip = exports.makeZip({ 'metadata.json': meta, 'main.lua': lua });
  await p.evaluate(async ({ id, b64 }) => {
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const dbs = await indexedDB.databases(); const d = dbs.find(x => /worlds/.test(x.name));
    const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); });
    const tx = db.transaction('filesystem', 'readwrite'), st = tx.objectStore('filesystem');
    const get = k => new Promise(r => { const q = st.get([k]); q.onsuccess = () => r(q.result); });
    const cur = await get('zeus/mods.json'); let list = { format: 1, mods: [] }; try { if (cur && cur.data.byteLength) list = JSON.parse(new TextDecoder().decode(cur.data)); } catch (e) {}
    if (!list.mods.some(m => m.id === id)) list.mods.push({ enabled: true, id });
    st.put({ path: 'zeus/mods/.eaglerfsdir', data: new ArrayBuffer(0) }); st.put({ path: 'zeus/mods/' + id + '.zip', data: bin.buffer }); st.put({ path: 'zeus/mods.json', data: new TextEncoder().encode(JSON.stringify(list, null, 2)).buffer });
    await new Promise(r => { tx.oncomplete = r; }); db.close();
  }, { id, b64: zip.toString('base64') });
};
