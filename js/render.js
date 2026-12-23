'use strict';
const cv = document.getElementById('map'), ctx = cv.getContext('2d');
const cam = { x: W / 2, y: H / 2, z: 4 }; let dpr = 1, borderT = 0;
const ui = { tool: null, kind: null, route: [], draw: null, mouse: null, sel: null };
function resize() {
  dpr = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); clampCam();
}
const minZ = () => Math.max(2, Math.ceil(Math.max(cv.width / W, cv.height / H) * .8));
function clampCam() {
  cam.z = Math.max(minZ(), Math.min(14 * dpr, cam.z)); const z = Math.round(cam.z), hw = cv.width / z / 2, hh = cv.height / z / 2;
  const f = (v, h, m, pad) => h * 2 > m + pad * 2 ? m / 2 : Math.max(h - pad, Math.min(m - h + pad, v));
  cam.x = f(cam.x, hw, W, 6); const bar = id => document.getElementById(id).offsetHeight * dpr / z + 4;
  cam.y = Math.max(Math.min(hh, H / 2) - bar('top'), Math.min(Math.max(H - hh, H / 2) + bar('bot'), cam.y));
}
const Z = () => Math.round(cam.z);
const toWorld = (px, py) => ({ x: cam.x + (px * dpr - cv.width / 2) / Z(), y: cam.y + (py * dpr - cv.height / 2) / Z() });
const night = () => { const c = (S.t % 160) / 160; return Math.max(0, Math.min(1, (Math.cos((c - .72) * 2 * Math.PI) + .15) * 1.6)); };
const snap = v => Math.round(v * Z()) / Z();
const TOWNS = [[['house1', -9, 2], ['house2', 0, 3], ['house1', 6, 4], ['house1', -3, 8]], [['house2', -8, -1], ['house1', 5, -3]], [['house2', 8, 9], ['house1', -12, 8]], [['tower', 3, -2], ['house1', -14, -3]]];
function townParts(e) { const l = []; if (e.cap) l.push(['tower', -1, 1]); for (let i = 0; i < e.lvl; i++) l.push(...TOWNS[i]); return l.sort((a, b) => a[2] - b[2]); }
function img(c, x, y) { ctx.drawImage(c, snap(x), snap(y)); }
function drawEnt(e, x, y) {
  if (e.t === 'city') { for (const [n, dx, dy] of townParts(e)) { const c = spr(n, e.s); img(c, x + dx - (c.width >> 1), y + dy - c.height); } return; }
  const c = spr(e.t, e.s); img(c, x - (c.width >> 1), y - c.height + 4);
}
function line(pts, col, w = 1) { // пиксельный пунктир со стрелкой
  ctx.fillStyle = col; let n = 0;
  for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = dist(a, b); for (let q = 0; q < d; q++, n++) if (n % 5 < 3) ctx.fillRect(Math.round(a.x + (b.x - a.x) * q / d), Math.round(a.y + (b.y - a.y) * q / d), w, w); }
}
function head(pts, col) { const b = pts[pts.length - 1]; let a = pts[Math.max(0, pts.length - 4)]; const an = Math.atan2(b.y - a.y, b.x - a.x); ctx.fillStyle = col; for (const s of [-2.5, 2.5]) for (let i = 0; i < 6; i++) ctx.fillRect(Math.round(b.x + Math.cos(an + s) * i), Math.round(b.y + Math.sin(an + s) * i), 2, 2); }
function ring(x, y, r, col) { ctx.fillStyle = col; const n = Math.round(r * 6.28); for (let i = 0; i < n; i++) if (i % 4 < 2) ctx.fillRect(Math.round(x + Math.cos(i / r) * r), Math.round(y + Math.sin(i / r) * r), 1, 1); }

function render(dt) {
  borderT -= dt; if (borderDirty && borderT <= 0) { drawBorder(); borderDirty = false; borderT = .35; }
  const z = Z(), T = performance.now() / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#1f5a86'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(z, 0, 0, z, Math.round(cv.width / 2 - cam.x * z), Math.round(cv.height / 2 - cam.y * z));
  ctx.drawImage(terrain, 0, 0); if (border) ctx.drawImage(border, 0, 0);
  ctx.fillStyle = '#ffffff50'; for (let i = 0; i < 160; i++) { const x = hash(i, 1, 3) * W | 0, y = hash(i, 2, 3) * H | 0; if (!landAt(x, y) && !landAt(x + 3, y) && Math.sin(T * 1.3 + i) > .3) ctx.fillRect(x, y, 3, 1); }

  const seen = S.ents.filter(visible).sort((a, b) => a.y - b.y);
  if (ui.tool === 'air') for (const e of seen) if (e.s && TYPES[e.t].range) ring(e.x, e.y, TYPES[e.t].range, '#f0566ab0');
  if (ui.tool === 'build') for (const e of seen) if (!e.s && TYPES[e.t].range) ring(e.x, e.y, TYPES[e.t].range, '#4cc3e8b0');
  for (const e of seen) if (e.t === 'brig' && e.path && (!e.s || S.demo)) { const p = [e, ...e.path]; line(p, SIDES[e.s].c); head(p, SIDES[e.s].c); }
  for (const e of seen) {
    drawEnt(e, e.x, e.y);
    const h = e.hp / maxHp(e); if (h < .97) { const w = 10, y = e.y + 6; ctx.fillStyle = '#241a2c'; ctx.fillRect(snap(e.x) - 6, snap(y), w + 2, 3); ctx.fillStyle = h > .5 ? '#a6e06a' : h > .25 ? '#ffc04a' : '#ff5a4a'; ctx.fillRect(snap(e.x) - 5, snap(y) + 1, Math.max(1, Math.round(w * h)), 1); }
  }
  if (ui.sel) { const e = byId(ui.sel); if (e) ring(e.x, e.y, TYPES[e.t].range || (e.t === 'radar' ? 95 : 13), '#fff6dc'); }
  const air = S.air.filter(airSeen);
  ctx.globalAlpha = .28; for (const a of air) { ctx.fillStyle = '#000'; ctx.fillRect(snap(a.x) - 2, snap(a.y) + 5, 4, 1); } ctx.globalAlpha = 1;
  for (const f of fx) if (f.k === 'smoke') { const q = f.t / f.l, r = Math.max(1, Math.round(f.r * (1 + q))); ctx.globalAlpha = .5 * (1 - q); ctx.fillStyle = q < .15 ? '#e8b070' : '#4d4650'; ctx.fillRect(snap(f.x) - r / 2, snap(f.y) - r / 2, r, r); }
  ctx.globalAlpha = 1;
  const nt = night(); if (nt > 0) { ctx.fillStyle = `rgba(22,12,58,${.58 * nt})`; ctx.fillRect(-300, -300, W + 600, H + 600); }
  // всё светящееся — поверх ночи
  ctx.globalCompositeOperation = 'lighter';
  const gl = (c, x, y, s, a) => { ctx.globalAlpha = a; ctx.drawImage(glow(c), snap(x - s / 2), snap(y - s / 2), s, s); };
  if (nt > .1) for (const e of seen) { if (e.t === 'city') gl('#ffb860', e.x, e.y, 44 + e.lvl * 4, .5 * nt * e.hp / maxHp(e)); else if (e.t === 'factory' || e.t === 'plant') gl('#ffb860', e.x, e.y, 22, .45 * nt); }
  for (const a of air) if (a.k !== 'recon') gl('#ff8a3c', a.x - Math.cos(a.a) * 4, a.y - Math.sin(a.a) * 4 - lift(a), a.k === 'drone' ? 9 : 17, .35 + .5 * nt);
  for (const m of S.shots) gl('#ffe0a0', m.x, m.y, 17, .8);
  for (const e of seen) if (e.t !== 'brig' && e.hp < maxHp(e) * .55) gl('#ff6a2c', e.x, e.y - 2, 24 + Math.sin(T * 9 + e.id) * 4, .4 + .4 * nt);
  for (const f of fx) if (f.k === 'boom') gl('#ff8a3c', f.x, f.y, f.r * 6, (1 - f.t / f.l) * (.5 + .5 * nt));
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (nt > .25) { ctx.fillStyle = '#ffe08a'; for (const e of seen) if (e.t === 'city') for (const [n, dx, dy] of townParts(e)) { const hh = ART[n][1]; if (n !== 'house1') for (let i = 3; i < hh - 3; i += 2) if (hash(e.id + dx, i, 7) > .35) ctx.fillRect(snap(e.x) + dx - (n === 'tower' ? 2 : 2) + (i % 4 ? 0 : 2), snap(e.y) + dy - hh + i + (n === 'tower' ? 4 : 0), 1, 1); } }
  for (const e of seen) if (e.t !== 'brig' && e.hp < maxHp(e) * .55) for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#ffd98a', '#ff8a3c', '#e8482f'][(T * 8 + i | 0) % 3]; const fh = 2 + ((T * 9 + i * 3 | 0) % 3); ctx.fillRect(snap(e.x) - 5 + i * 3, snap(e.y) + (i % 2) * 2 - fh, 2, fh); }
  for (const a of air) { const y = a.y - lift(a); img(a.k === 'ball' || a.k === 'cruise' ? rot(a.k, a.s, a.a) : rot(a.k, a.s, a.a), a.x - 6, y - 6); if (a.k !== 'recon') { ctx.fillStyle = '#ffb14a'; ctx.fillRect(snap(a.x - Math.cos(a.a) * 5), snap(y - Math.sin(a.a) * 5), 1, 1); } }
  ctx.fillStyle = '#fff6dc'; for (const m of S.shots) for (let i = 0; i < 4; i++) ctx.fillRect(snap(m.x - Math.cos(m.a) * i), snap(m.y - Math.sin(m.a) * i), 1, 1);
  for (const f of fx) {
    const q = f.t / f.l; if (f.t < 0) continue;
    if (f.k === 'bit') { ctx.fillStyle = f.c; ctx.fillRect(snap(f.x), snap(f.y), 1, 1); }
    if (f.k === 'tracer') { ctx.fillStyle = '#ffe08a'; for (let i = 0; i < 4; i++) { const w = Math.min(1, q + i * .05); ctx.fillRect(snap(f.x + (f.x2 - f.x) * w), snap(f.y + (f.y2 - f.y) * w), 1, 1); } }
    if (f.k === 'boom') { const r = Math.round(f.r * Math.min(1, .35 + q * 1.4) * (q > .6 ? 1 - (q - .6) : 1)); for (const [m, c] of q < .2 ? [[1, '#fff6dc']] : q < .55 ? [[1, '#e8482f'], [.75, '#ff8a3c'], [.45, '#ffd98a']] : [[.8, '#55474d'], [.5, '#e8482f']]) { ctx.fillStyle = c; const k = Math.round(r * m); for (let y = -k; y <= k; y++) { const w = Math.floor(Math.sqrt(k * k - y * y)); ctx.fillRect(Math.round(f.x) - w, Math.round(f.y) + y, 2 * w + 1, 1); } } }
  }
  // подсказки управления
  const m = ui.mouse;
  if (ui.tool === 'build' && m) { const bad = canBuild(ui.kind, 0, m.x, m.y); ctx.globalAlpha = .75; drawEnt({ t: ui.kind, s: 0 }, m.x, m.y); ctx.globalAlpha = 1; ring(m.x, m.y, TYPES[ui.kind].range || 9, bad ? '#ff5a4a' : '#a6e06a'); }
  if (ui.tool === 'air') {
    for (const e of seen) if (e.s && ui.kind !== 'recon') { const k = 9 + Math.round(Math.sin(T * 5)); ctx.fillStyle = '#fff6dc'; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.fillRect(Math.round(e.x) + a * k, Math.round(e.y) + b * k, 1, 1); ctx.fillRect(Math.round(e.x) + a * (k - 1), Math.round(e.y) + b * k, 1, 1); ctx.fillRect(Math.round(e.x) + a * k, Math.round(e.y) + b * (k - 1), 1, 1); } }
    const f = ui.route[0] || m, pads = mine(0, 'pad'); if (f && pads.length) { const s = pads.sort((a, b) => dist(a, f) - dist(b, f))[0], l = [s, ...ui.route]; if (m) l.push(m); if (l.length > 1) { line(l, '#fff6dc'); for (const q of ui.route) { ctx.fillStyle = '#ff8a3c'; ctx.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, 3, 3); } } }
  }
  if (ui.draw && ui.draw.pts.length > 1) { line(ui.draw.pts, '#fff6dc', 2); head(ui.draw.pts, '#fff6dc'); }
}
function stepFx(dt) { for (const f of fx) { f.t += dt; if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; if (f.k === 'bit') f.vy += 30 * dt; } } fx = fx.filter(f => f.t < f.l); if (fx.length > 900) fx.splice(0, fx.length - 900); }
