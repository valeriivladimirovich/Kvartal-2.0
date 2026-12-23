'use strict';
// Сетевая игра. Каждый считает бой у себя, по сети идут только команды (lockstep).
// Комната — это набор «карточек»: у каждого игрока своя, все видят последнюю версию. Потеря сообщения не страшна: карточка всегда полная.
const DELAY = 8, CHUNK = 2000; // команда срабатывает через 8 шагов = 0,4 с

// ---- транспорт 1: живая комната страницы на claude.ai ----
function claudeTransport(ns) {
  return { kind: 'claude', async join(code) {
    const r = await ns.join('ns-' + code); let keys = [], cb = () => {}; const off = r.onPeers(() => cb(), () => cb('lost'));
    return { get me() { const p = r.peers().find(q => q.sameTab); return p ? p.peer : null; }, peers: () => r.peers().filter(q => q.kind === 'viewer').map(q => ({ id: q.peer, p: q.presence || {} })),
      set(o) { const patch = {}; for (const k of keys) if (!(k in o)) patch[k] = null; keys = Object.keys(o); r.presence(Object.assign(patch, o)).catch(() => {}); },
      on(f) { cb = f; }, leave() { off(); r.leave().catch(() => {}); } };
  } };
}
// ---- транспорт 2: свой сервер (node server.js) ----
function httpTransport() {
  return { kind: 'http', join(code) {
    const me = Math.random().toString(36).slice(2, 12), all = new Map(); let cb = () => {}, busy = false, next = null, q = 0, left = false;
    const send = () => { if (busy || !next || left) return; const body = JSON.stringify({ id: me, q: ++q, p: next }); next = null; busy = true; fetch('api/r/' + code, { method: 'POST', body, headers: { 'content-type': 'application/json' } }).catch(() => {}).finally(() => { busy = false; send(); }); };
    let last = {}; const es = new EventSource('api/r/' + code + '?id=' + me);
    return new Promise((ok, no) => {
      const room = { me, peers: () => [...all].map(([id, p]) => ({ id, p })), set(o) { last = next = o; all.set(me, o); send(); }, on(f) { cb = f; }, leave() { left = true; es.close(); } };
      es.onmessage = e => { const m = JSON.parse(e.data); if (m.all) { all.clear(); for (const [id, p] of m.all) if (id !== me) all.set(id, p); all.set(me, last); next = last; send(); ok(room); } else if (m.gone) all.delete(m.gone); else if (m.id !== me) all.set(m.id, m.p); cb(); };
      setTimeout(() => no(new Error('timeout')), 8000);
    });
  } };
}
async function findTransport() {
  if (typeof window !== 'undefined' && window.claude && window.claude.use) { const r = await window.claude.use('room').catch(() => null); return r && r.join ? claudeTransport(r) : null; }
  if (location.protocol.startsWith('http')) { try { const r = await (await fetch('api/ping')).json(); if (r.nightswarm) return httpTransport(); } catch { /* обычный хостинг без сервера */ } }
  return null;
}

// ---- упаковка снимка боя ----
// сохранение и снимок: сетки земли и обзора сжаты повторами
const GRIDS = ['own', 'vis', 'avis'];
function dump(s) { const o = { ...s }; for (const g of GRIDS) { const a = s[g], l = []; for (let i = 0; i < a.length;) { let n = 1; while (a[i + n] === a[i]) n++; l.push(a[i], n); i += n; } o[g] = l; } return o; }
function undump(s) { const o = { ...s }; for (const g of GRIDS) { const a = [], l = s[g]; for (let i = 0; i < l.length; i += 2) for (let n = l[i + 1]; n > 0; n--) a.push(l[i]); o[g] = a; } return o; }
async function pack(s) { const b = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let o = ''; for (let i = 0; i < b.length; i += 8192) o += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(o); }
async function unpack(t) { const b = Uint8Array.from(atob(t), c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }

class Session {
  // rejoin: игрок вернулся и ждёт снимок, S ещё нет
  constructor(room, gid, me, tok, o = {}) {
    Object.assign(this, { room, gid, me, tok, want: !!o.rejoin, hooks: o.hooks || {}, hz: DELAY, out: [], info: {}, drops: {}, hist: {}, peerHash: null, tx: null, sent: {}, rx: null, taking: {}, waiting: -1, stall: 0, acc: 0, extra: o.extra || {}, chat: null, heard: {}, pubAt: 0, dirty: true, syncs: 0, now: 0 });
    room.on(e => { if (e === 'lost') this.lost = true; this.read(); }); this.read();
  }
  cmd(c) { if (!this.want && this.out.length < 24 && JSON.stringify(this.out).length < 1100) { this.out.push([this.hz + 1, c]); this.dirty = true; return true; } return false; }
  say(t) { this.chat = [Math.random().toString(36).slice(2, 8), String(t).slice(0, 120)]; this.dirty = true; }
  read() {
    const seen = {};
    for (const { p } of this.room.peers()) {
      if (!p || p.g !== this.gid || typeof p.tok !== 'string') continue;
      let s = S && !this.want0() ? S.sides.findIndex(q => q.tok === p.tok) : p.s; if (!(s >= 0 && s < 8)) continue;
      if (Array.isArray(p.m) && p.m[0] !== this.heard[s]) { this.heard[s] = p.m[0]; if (this.hooks.chat && s !== this.me) this.hooks.chat(s, String(p.m[1]).slice(0, 120)); }
      if (s === this.me) continue;
      const o = seen[s], c = { ep: p.e | 0, k: +p.k || 0, n: +p.n || 0, c: Array.isArray(p.c) ? p.c.filter(q => Array.isArray(q) && Array.isArray(q[1])) : [], w: p.w, h: p.h, x: p.x, xa: p.xa };
      if (!o || c.ep > o.ep || c.ep === o.ep && c.k > o.k) seen[s] = c;
      if (S && p.d) for (const i in p.d) if (S.sides[i] && !this.drops[i] && p.d[i][0] === S.sides[i].ep) this.drops[i] = p.d[i];
    }
    for (let s = 0; s < 8; s++) { const c = seen[s], o = this.info[s]; if (c) { c.here = true; this.info[s] = c; this.transfer(s, c); } else if (o) o.here = false; }
  }
  want0() { return this.want && !S; }
  authority() { for (let s = 0; s < S.sides.length; s++) if (s === this.me) { if (!this.want) return s; } else { const i = this.info[s]; if (S.sides[s].human && i && i.here && !i.w) return s; } return this.me; }
  transfer(s, c) {
    // отправитель: по одному куску, следующий — после подтверждения
    const t = this.tx; if (t && t.to === s && c.xa && c.xa[0] === t.id && c.xa[1] === t.i) { t.i++; this.dirty = true; if (t.i >= t.parts.length) { this.tx = null; } }
    if (this.taking[s] && !c.w) delete this.taking[s];
    const x = c.x; if (!this.want || !Array.isArray(x) || x[0] !== this.me) return;
    if (!this.rx || this.rx.id !== x[1]) this.rx = { id: x[1], parts: [], ack: -1, n: x[3] };
    if (x[2] === this.rx.parts.length) { this.rx.parts.push(x[4]); this.rx.ack = x[2]; this.dirty = true; if (this.hooks.progress) this.hooks.progress(this.rx.parts.length / this.rx.n); if (this.rx.parts.length === x[3]) this.load(this.rx.parts.join('')); }
  }
  async load(t) {
    try { let s = JSON.parse(await unpack(t)); if (s.gid !== this.gid) return; s = undump(s); buildMap(s.seed, s.map, s.size); S = s; } catch { this.rx = null; return; }
    this.me = S.sides.findIndex(q => q.tok === this.tok); this.want = false; this.hz = S.tick + DELAY; this.out = []; this.drops = {}; this.hist = {}; this.stall = 0; this.syncs++; this.dirty = true; if (this.hooks.loaded) this.hooks.loaded(); this.read(); this.publish();
  }
  ready(T) {
    for (let s = 0; s < S.sides.length; s++) {
      const p = S.sides[s]; if (s === this.me || p.kind !== 'human') continue; const i = this.info[s], d = this.drops[s], dr = d && d[0] === p.ep;
      if (dr && T > d[1]) continue; if (!i || i.ep !== p.ep || i.k < T) { this.waiting = s; return false; }
    }
    this.waiting = -1; return true;
  }
  tick() {
    const T = S.tick + 1, cmds = [];
    for (let s = 0; s < S.sides.length; s++) {
      const p = S.sides[s]; if (p.kind !== 'human') continue; const d = this.drops[s];
      if (s !== this.me && d && d[0] === p.ep && T > d[1]) { p.kind = 'ai'; p.k = 1; ev('left', 0, 0, { s }); continue; }
      for (const [t, c] of s === this.me ? this.out : this.info[s].c) if (t === T) cmds.push([s, c, s === this.me]);
    }
    const eps = S.sides.map(p => p.ep); step(cmds); this.hz = S.tick + DELAY;
    S.sides.forEach((p, s) => { if (p.ep === eps[s]) return; delete this.drops[s]; if (s !== this.me) { ev('back', 0, 0, { s }); if (this.taking[s]) this.give(s); } });
    if (S.tick % 100 === 0) { this.hist[S.tick] = stateHash(); delete this.hist[S.tick - 1000]; }
    // команды нужны, пока их не выполнили все
    let n = S.tick; for (let s = 0; s < S.sides.length; s++) if (s !== this.me && S.sides[s].kind === 'human') { const i = this.info[s]; n = Math.min(n, i && i.ep === S.sides[s].ep ? i.n : S.sides[s].tk); }
    this.out = this.out.filter(c => c[0] > n);
  }
  async give(s) { const raw = JSON.stringify(dump(S)), id = Math.random().toString(36).slice(2, 8), t = await pack(raw), parts = []; for (let i = 0; i < t.length; i += CHUNK) parts.push(t.slice(i, i + CHUNK)); const go = () => { if (this.tx && this.tx.to !== s) return setTimeout(go, 100); this.tx = { to: s, id, parts, i: 0 }; this.dirty = true; }; go(); }
  // вызывается по таймеру; dt — секунды реального времени
  pump(dt) {
    this.now += dt; this.pubAt -= dt;
    if (!this.want && S) {
      let ahead = 0; for (const s in this.info) if (S.sides[s] && S.sides[s].kind === 'human' && !this.info[s].w) ahead = Math.max(ahead, this.info[s].n - S.tick);
      this.acc = Math.min(this.acc + dt * (ahead > 6 ? 2.5 : 1), 3); let did = 0;
      while (this.acc >= TICK && did < 40) { if (!this.ready(S.tick + 1)) { this.acc = Math.min(this.acc, TICK * 2); break; } this.acc -= TICK; this.tick(); did++; }
      if (did) { this.stall = 0; this.dirty = true; } else if (this.waiting >= 0) this.stall += dt;
      const a = this.authority();
      if (a === this.me) {
        if (this.waiting >= 0 && this.stall > (this.info[this.waiting] && this.info[this.waiting].here ? 14 : 5)) { const s = this.waiting, i = this.info[s], p = S.sides[s]; this.drops[s] = [p.ep, i && i.ep === p.ep ? i.k : p.tk]; this.dirty = true; if (this.tx && this.tx.to === s) this.tx = null; delete this.taking[s]; }
        for (const s in this.info) if (this.info[s].w && this.info[s].here && !this.taking[s] && S.sides[s]) { this.taking[s] = 1; this.cmd(['take', +s]); }
      } else {
        const i = this.info[a], h = i && i.h; if (h && this.hist[h[0]] !== undefined && this.hist[h[0]] !== h[1] && i.here) { this.want = true; this.rx = null; this.dirty = true; if (this.hooks.desync) this.hooks.desync(); }
        if (this.stall > 24) { this.want = true; this.rx = null; this.stall = 0; this.dirty = true; }
      }
    }
    if (this.pubAt <= 0 && (this.dirty || this.pubAt < -1)) this.publish();
  }
  publish() {
    this.dirty = false; this.pubAt = .08; const o = Object.assign({}, this.extra, { v: 4, g: this.gid, tok: this.tok, s: this.me, e: S ? S.sides[this.me].ep : 0, n: S ? S.tick : 0, k: this.want ? 1e9 : this.hz, c: this.out });
    const t = S && Math.floor(S.tick / 100) * 100; if (t && this.hist[t] !== undefined) o.h = [t, this.hist[t]];
    if (this.want) o.w = 1; if (Object.keys(this.drops).length) o.d = this.drops; if (this.tx) o.x = [this.tx.to, this.tx.id, this.tx.i, this.tx.parts.length, this.tx.parts[this.tx.i]]; if (this.rx) o.xa = [this.rx.id, this.rx.ack]; if (this.chat) o.m = this.chat;
    this.room.set(o);
  }
  close() { this.closed = true; this.room.leave(); }
}

// ---- состав сторон: одинаково считает хост. teams[i] — команда участника, bots — [{ k: сила, t: команда }] ----
const BOTS = ['Генерал Осокин', 'Генерал Рейн', 'Генерал Вальд', 'Адмирал Лунд', 'Маршал Кассель', 'Полковник Дорн', 'Генерал Сайто'];
function makeSides(humans, bots, teams) {
  const l = humans.slice(0, 8).map((h, i) => ({ name: h.name, tok: h.tok, kind: 'human', k: 1, team: teams && teams[i] !== undefined ? teams[i] : i }));
  bots.slice(0, 8 - l.length).forEach((b, i) => l.push({ name: BOTS[i], tok: '', kind: 'ai', k: b.k, team: b.t === undefined ? l.length : b.t })); return l;
}
