'use strict';
// Сервер «Ночного роя»: раздаёт игру и пересылает карточки игроков в комнатах. Без зависимостей: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = process.env.PORT || 8080, ROOT = __dirname, OPEN = /^\/(index\.html|css\/[\w.-]+|js\/[\w.-]+|vendor\/[\w.-]+)$/;
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css' }, rooms = new Map();
const cast = (r, m, not) => { const t = 'data: ' + JSON.stringify(m) + '\n\n'; for (const [id, p] of r) if (id !== not && p.res) p.res.write(t); };
http.createServer((q, a) => {
  const u = new URL(q.url, 'http://x'), m = /^\/api\/r\/([a-z0-9]{3,12})$/.exec(u.pathname);
  if (u.pathname === '/api/ping') { a.writeHead(200, { 'content-type': 'application/json' }); return a.end('{"nightswarm":1}'); }
  if (m && q.method === 'GET') {
    const id = u.searchParams.get('id') || ''; if (!/^[a-z0-9]{4,16}$/.test(id)) { a.writeHead(400); return a.end(); }
    if (!rooms.has(m[1])) { if (rooms.size > 500) { a.writeHead(503); return a.end(); } rooms.set(m[1], new Map()); }
    const r = rooms.get(m[1]); if (r.size >= 16 && !r.has(id)) { a.writeHead(503); return a.end(); }
    a.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const me = r.get(id) || { q: 0, p: {} }; me.res = a; r.set(id, me); a.write('data: ' + JSON.stringify({ all: [...r].map(([i, p]) => [i, p.p]) }) + '\n\n');
    const beat = setInterval(() => a.write(':\n\n'), 15000);
    q.on('close', () => { clearInterval(beat); if (me.res !== a) return; me.res = null; setTimeout(() => { if (me.res) return; r.delete(id); cast(r, { gone: id }); if (!r.size && rooms.get(m[1]) === r) rooms.delete(m[1]); }, 2500); }); return;
  }
  if (m && q.method === 'POST') {
    let b = '', big = false; q.on('data', c => { b += c; if (b.length > 9000) { big = true; q.destroy(); } });
    q.on('end', () => { if (big) return; try { const o = JSON.parse(b), r = rooms.get(m[1]), me = r && r.get(o.id); if (me && o.q > me.q && o.p && typeof o.p === 'object') { me.q = o.q; me.p = o.p; cast(r, { id: o.id, p: o.p }, o.id); } a.writeHead(204); } catch { a.writeHead(400); } a.end(); }); return;
  }
  const f = u.pathname === '/' ? '/index.html' : u.pathname; if (!OPEN.test(f)) { a.writeHead(404); return a.end('404'); }
  fs.readFile(path.join(ROOT, f), (e, d) => { if (e) { a.writeHead(404); return a.end('404'); } a.writeHead(200, { 'content-type': MIME[f.split('.').pop()] + '; charset=utf-8', 'cache-control': 'no-cache' }); a.end(d); });
}).listen(PORT, () => {
  console.log(`Игра: http://localhost:${PORT}`); for (const l of Object.values(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal) console.log(`Для друзей в той же сети: http://${i.address}:${PORT}`);
});
