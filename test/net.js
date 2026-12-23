'use strict';
// node test/net.js — игроки в одной комнате: задержки, потери, расхождение, вылет, возвращение
const fs = require('fs'), path = require('path');
const src = ['det', 'map', 'sim', 'ai', 'net'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const G = { Math, console, setTimeout, CompressionStream, DecompressionStream, Blob, Response, Uint8Array, btoa, atob, JSON, Object, Array };
const mk = () => new Function(...Object.keys(G), src + `;return {newGame,stateHash,Session,makeSides,get S(){return S},clearEv(){const e=EV;EV=[];return e}}`)(...Object.values(G));
const cards = new Map(), rooms = []; let clock = 0; const mail = [];
function room(id) { const view = new Map(); let cb = () => {}, on = true; const r = { me: id, view, peers: () => [...view].map(([i, p]) => ({ id: i, p })), on(f) { cb = f; }, fire: () => on && cb(),
  set(o) { if (!on) return; const t = JSON.stringify(o), size = Buffer.byteLength(t); if (size > 4096) { console.error('ПРОВАЛ: карточка больше 4 КБ: ' + size); process.exitCode = 1; } room.max = Math.max(room.max || 0, size); cards.set(id, t); view.set(id, JSON.parse(t)); for (const q of rooms) if (q !== r) mail.push({ at: clock + .05 + Math.random() * .15, q, id, t, drop: Math.random() < .15 }); },
  leave() { on = false; rooms.splice(rooms.indexOf(r), 1); cards.delete(id); for (const q of rooms) mail.push({ at: clock + .2, q, id, t: null }); } };
  for (const [i, t] of cards) view.set(i, JSON.parse(t)); rooms.push(r); return r; }
function deliver() { const now = mail.filter(m => m.at <= clock).sort((a, b) => a.at - b.at); for (const m of now) { mail.splice(mail.indexOf(m), 1); if (m.drop) continue; if (m.t) { const old = m.q.view.get(m.id), p = JSON.parse(m.t); if (old && old.g && (p.e < old.e || p.e === old.e && p.n < old.n)) continue; m.q.view.set(m.id, p); } else m.q.view.delete(m.id); m.q.fire(); } }
const assert = (c, m) => { if (!c) { console.error('ПРОВАЛ: ' + m); process.exitCode = 1; } else console.log('ок: ' + m); };
(async () => {
  const seat = [0, 1, 2].map(i => ({ name: 'И' + i, tok: 'tok' + i })), base = mk(), cfg = { gid: 'g1', seed: 77, map: 'cont', size: 's', rule: { truce: 0, start: 'rich' }, sides: base.makeSides(seat, [{ k: 1 }]) };
  const P = seat.map((q, i) => { const g = mk(); g.newGame(JSON.parse(JSON.stringify(cfg))); g.S.wait = 0; return { g, tok: q.tok, se: new g.Session(room('p' + i), 'g1', i, q.tok) }; });
  let sent = 0;
  const run = async (sec, f) => { const end = clock + sec; while (clock < end) { clock += .025; deliver(); for (const p of P) if (p && !p.off) { p.se.pump(.025 * (.9 + Math.random() * .2)); p.g.clearEv(); if (p.g.S && !p.se.want && Math.random() < .02) { const S = p.g.S, c = S.ents.find(e => e.s === p.se.me && e.t === 'city'), u = S.ents.filter(e => e.s === p.se.me && e.dps !== 0 && ['inf', 'tank'].includes(e.t)); if (c && p.se.cmd(Math.random() < .5 ? ['b', 'gun', c.x + Math.random() * 60 - 30, c.y + Math.random() * 60 - 30] : ['g', u.map(e => e.id), Math.random() * 400, Math.random() * 240])) sent++; } } if (Math.round(clock * 40) % 20 === 0) await new Promise(r => setTimeout(r, 0)); if (f) f(); } };
  const same = async () => { for (let i = 0; i < 400; i++) { const l = P.filter(p => p && !p.off && !p.se.want), t = Math.min(...l.map(p => Math.floor(p.g.S.tick / 100) * 100)), h = l.map(p => p.se.hist[t]); if (l.length > 1 && h.every(x => x !== undefined)) return { t, ok: h.every(x => x === h[0]), n: l.length }; await run(.2); } return { ok: false }; };
  await run(60); let q = await same(); assert(q.ok && q.t > 900, `трое играют минуту с задержкой 50–200 мс и потерей 15% карточек: одно состояние на шаге ${q.t}, команд ${sent}`);
  P[2].g.S.sides[0].money += 500; await run(25); q = await same(); assert(P[2].se.syncs === 1 && q.ok && q.n === 3, 'испорченное состояние замечено и исправлено снимком');
  P[1].off = 1; P[1].se.close(); const t0 = P[0].g.S.tick; await run(20); assert(P[0].g.S.sides[1].kind === 'ai' && P[0].g.S.tick > t0 + 150, 'вылетевшего игрока заменил ИИ, бой продолжился');
  { const g = mk(); P[1] = { g, tok: 'tok1', se: new g.Session(room('p1b'), 'g1', 1, 'tok1', { rejoin: true }) }; } await run(25); q = await same();
  assert(P[1].g.S && P[0].g.S.sides[1].kind === 'human' && q.ok && q.n === 3, 'вернулся и снова управляет своей страной');
  P[0].off = 1; P[0].se.close(); await run(25); q = await same(); assert(P[1].g.S.sides[0].kind === 'ai' && q.ok && q.n === 2, 'хост ушёл, остальные играют дальше');
  { const g = mk(); P[0] = { g, tok: 'tok0', se: new g.Session(room('p0b'), 'g1', 0, 'tok0', { rejoin: true }) }; } await run(25); q = await same(); assert(q.ok && q.n === 3, 'хост вернулся');
  console.log('самая большая карточка, байт: ' + room.max); process.exit();
})();
