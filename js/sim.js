'use strict';
// Баланс — всё, что хочется крутить, лежит здесь.
const TYPES = {
  city:    { n: 'Город', hp: 300, power: 0, vis: 30, d: 'Даёт деньги и сам растёт. Потеряете все города — проиграете.' },
  factory: { n: 'Завод', cost: 300, hp: 130, power: -2, vis: 20, d: 'Делает боеприпасы и немного денег.' },
  plant:   { n: 'Станция', cost: 250, hp: 110, power: 6, vis: 20, d: 'Питает заводы, ЗРК и радары.' },
  depot:   { n: 'Склад', cost: 150, hp: 90, power: 0, vis: 20, d: 'Плюс 150 к запасу боеприпасов.' },
  pad:     { n: 'Пусковая', cost: 200, hp: 100, power: 0, vis: 20, d: 'Отсюда взлетают дроны и ракеты.' },
  radar:   { n: 'Радар', cost: 180, hp: 60, power: -1, vis: 95, d: 'Издалека видит всё, что летит к вам.' },
  sam:     { n: 'ЗРК', cost: 350, hp: 90, power: -1, vis: 30, range: 54, d: 'Сбивает дроны и ракеты. Выстрел стоит 6 боеприпасов.' },
  gun:     { n: 'Мобильная группа', cost: 90, hp: 45, power: 0, vis: 30, range: 26, d: 'Дёшево сбивает дроны вблизи.' },
  brig:    { n: 'Бригада', cost: 220, hp: 100, power: 0, vis: 34, d: 'Двигает фронт. Проведите от неё стрелку пальцем.' },
};
const AIR = {
  recon:  { n: 'Разведчик', cost: 60, ammo: 0, sp: 24, pk: .75, gun: .1, d: 'Открывает постройки врага вдоль маршрута.' },
  drone:  { n: 'Ударный дрон', cost: 40, ammo: 5, sp: 16, dmg: 34, r: 6, pk: .85, gun: .2, d: 'Дешёвый и медленный. Берите количеством.' },
  cruise: { n: 'Крылатая ракета', cost: 210, ammo: 22, sp: 38, dmg: 115, r: 8, pk: .6, gun: .04, d: 'Огибает ПВО по точкам маршрута.' },
  ball:   { n: 'Баллистика', cost: 430, ammo: 45, sp: 85, dmg: 210, r: 11, pk: .3, gun: 0, d: 'Летит по прямой, её почти не сбить.' },
};
const AD_MODES = ['Огонь по всему', 'Беречь ракеты', 'Только по ракетам'];
let S, fx = [], borderDirty = true, sfx = () => {};
const R = Math.random, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const byId = id => S.ents.find(e => e.id === id);
const mine = (s, t) => S.ents.filter(e => e.s === s && (!t || e.t === t));

function newGame(seed, diff, demo) {
  buildTerrain(seed);
  S = { v: 1, seed, diff, demo, t: 0, id: 1, ents: [], air: [], shots: [], queue: [], own: [], over: null, log: [], stat: { down: 0, sent: 0, razed: 0 }, scout: 0, moved: 0, built: 0,
    side: [0, 1].map(i => ({ money: 700, ammo: 120, ad: 0, k: i ? diff : 1, think: 3 + i, strike: (32 + R() * 10) / (i ? diff * diff : 1) })) };
  fx = [];
  for (const s of [0, 1]) {
    let spots = [], need = 26;
    for (let tr = 0; spots.length < 4 && tr < 6000; tr++) {
      const x = 28 + R() * (W * .5 - 62), p = { x: Math.round(s ? W - x : x), y: Math.round(28 + R() * (H - 60)) };
      if (tr % 600 === 599) need -= 2;
      if (solid(p.x, p.y, 7) && spots.every(q => dist(p, q) > need + 16)) spots.push(p);
    }
    spots.sort((a, b) => s ? b.x - a.x : a.x - b.x);
    spots.forEach((p, i) => { const c = add('city', s, p.x, p.y); c.lvl = i ? 1 : 2; c.cap = !i; if (!i) c.hp = 450; });
  }
  const cs = S.ents.slice();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const p = { x: i * CELL + 2, y: j * CELL + 2 }; let b = 1e9, o = 0;
    for (const c of cs) { const d = dist(p, c) + noise(i / 5, j / 5, seed) * 26; if (d < b) { b = d; o = c.s; } }
    S.own.push(o);
  }
  for (const s of [0, 1]) {
    for (const t of ['plant', 'factory', 'depot', 'pad', 'radar', 'sam', 'gun', 'gun']) autoBuild(s, t, true);
    const cc = mine(s, 'city');
    for (let i = 0; i < 4; i++) {
      const foe = cs.filter(c => c.s !== s), c = cc[(i + 1) % cc.length]; if (!c) break;
      const f = foe.sort((a, b) => dist(a, c) - dist(b, c))[0]; let best = { x: c.x, y: c.y + 10 };
      for (let q = 0; q < .5; q += .04) { const p = { x: c.x + (f.x - c.x) * q + (i - 1.5) * 4, y: c.y + (f.y - c.y) * q + (i - 1.5) * 9 }; if (landAt(p.x, p.y) === 1 && S.own[cellAt(p.x, p.y)] === s) best = p; }
      add('brig', s, best.x, best.y);
    }
  }
  borderDirty = true; return S;
}
const solid = (x, y, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => landAt(x + a, y + b) === 1);
function add(t, s, x, y) { const e = { id: S.id++, t, s, x, y, hp: TYPES[t].hp, cd: R() * 2, seen: t === 'city' }; if (t === 'sam') e.mag = 4; S.ents.push(e); return e; }
const maxHp = e => TYPES[e.t].hp + (e.t === 'city' ? (e.lvl - 1) * 150 : 0);
function canBuild(t, s, x, y) {
  if (!solid(x, y, 4)) return 'Нужна ровная суша';
  if (S.own[cellAt(x, y)] !== s) return 'Это не ваша земля';
  if (t !== 'brig' && S.ents.some(e => e.t !== 'brig' && dist(e, { x, y }) < (e.t === 'city' ? 17 : 12))) return 'Слишком тесно';
  return null;
}
function build(t, s, x, y, free) {
  const p = S.side[s], T = TYPES[t], err = canBuild(t, s, x, y); if (err) return err;
  if (!free) { if (p.money < T.cost) return 'Не хватает денег'; p.money -= T.cost; }
  add(t, s, Math.round(x), Math.round(y)); return null;
}
function autoBuild(s, t, free) {
  const cs = mine(s, 'city'); if (!cs.length) return false;
  for (let i = 0; i < 60; i++) {
    const c = cs[R() * cs.length | 0], a = R() * 6.3, d = 16 + R() * (20 + i / 3);
    if (!build(t, s, c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, free)) return true;
  }
  return false;
}
function econ(s) {
  let make = 0, use = 0, money = 0, cap = 150, fac = 0;
  for (const e of S.ents) if (e.s === s) {
    const w = TYPES[e.t].power, h = e.hp / maxHp(e); if (w > 0) make += w * h; else use -= w;
    if (e.t === 'city') money += (1.6 + 1.2 * e.lvl) * h; if (e.t === 'factory') fac++; if (e.t === 'depot') cap += 150;
  }
  const eff = use ? Math.min(1, make / use) : 1, k = S.side[s].k;
  return { make, use, eff, cap, money: (money + fac * 1.5 * eff) * k, ammo: (.4 + fac * 1.3 * eff) * k };
}
// Запуск залпа. path — точки маршрута, tgt — цель (или точка для разведчика)
function launch(s, k, n, path, tgt) {
  const A = AIR[k], p = S.side[s], pads = mine(s, 'pad'); if (!pads.length) return 'Нужна пусковая';
  if (p.money < A.cost * n) return 'Не хватает денег'; if (p.ammo < A.ammo * n) return 'Не хватает боеприпасов';
  p.money -= A.cost * n; p.ammo -= A.ammo * n;
  const first = path[0] || tgt; pads.sort((a, b) => dist(a, first) - dist(b, first));
  for (let i = 0; i < n; i++) {
    const b = pads[i % Math.min(pads.length, 3)], j = () => (R() - .5) * (n > 1 ? 12 : 0);
    const pts = (k === 'ball' ? [] : path).map(q => ({ x: q.x + j(), y: q.y + j() })); pts.push({ x: tgt.x, y: tgt.y });
    S.queue.push({ at: S.t + i * .45, s, k, x: b.x, y: b.y, path: pts });
  }
  if (!s && !S.demo) { S.stat.sent += n; if (k === 'recon') S.scout++; }
  return null;
}
function boom(x, y, r, big) {
  fx.push({ k: 'boom', x, y, r, t: 0, l: .45 + r * .03 });
  for (let i = 0; i < r * 2; i++) { const a = R() * 6.3, v = 6 + R() * r * 3; fx.push({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, t: 0, l: .3 + R() * .6, c: ['#ffd98a', '#ff8a3c', '#e8482f', '#55474d'][R() * 4 | 0] }); }
  for (let i = 0; i < r / 2; i++) puff(x + (R() - .5) * r, y, 1);
  if (big) scorch(x, y, r); sfx(big ? 'boom' : 'pop', x, y);
}
function puff(x, y, k) { fx.push({ k: 'smoke', x, y, vx: 2 + R() * 2, vy: -5 - R() * 4, t: 0, l: 1.2 + R() * 1.4, r: 1 + R() * 2 * k }); }
function say(s, m, bad) { if (S.demo) return; S.log.push({ m, bad: !!bad, t: S.t }); if (S.log.length > 4) S.log.shift(); }
function hurt(e, d, by) {
  if (e.hp <= 0) return; e.hp -= d; if (e.hp > 0) return;
  boom(e.x, e.y, e.t === 'city' ? 16 : 10, true);
  if (!e.s) say(0, `Потеряно: ${TYPES[e.t].n.toLowerCase()}`, true);
  else if (visible(e)) { if (!S.demo) S.stat.razed++; say(0, `Уничтожено: ${TYPES[e.t].n.toLowerCase()} врага`); }
}
const visible = e => S.demo || e.s === 0 || e.seen;

function step(dt) {
  S.t += dt;
  for (const s of [0, 1]) {
    const p = S.side[s], q = econ(s); p.money += q.money * dt; p.ammo = Math.min(q.cap, p.ammo + q.ammo * dt); p.eff = q.eff;
    if (s || S.demo) think(s, dt);
  }
  S.queue = S.queue.filter(q => { if (q.at > S.t) return true; const n = q.path[0]; S.air.push({ id: S.id++, k: q.k, s: q.s, x: q.x, y: q.y, x0: q.x, y0: q.y, path: q.path, a: Math.atan2(n.y - q.y, n.x - q.x), aim: 0, hold: 0, tr: 0 }); sfx('launch', q.x, q.y); return false; });
  for (const e of S.ents) stepEnt(e, dt);
  for (const a of S.air) stepAir(a, dt);
  for (const m of S.shots) {
    const a = S.air.find(q => q.id === m.tid); if (!a) { m.dead = 1; continue; }
    const an = Math.atan2(a.y - m.y, a.x - m.x); m.a = an; m.x += Math.cos(an) * 120 * dt; m.y += Math.sin(an) * 120 * dt;
    if (R() < .7) fx.push({ k: 'smoke', x: m.x, y: m.y, vx: 0, vy: -1, t: 0, l: .6, r: .6 });
    if (dist(a, m) < 4) { m.dead = 1; a.aim--; if (R() < AIR[a.k].pk) down(a); else boom(m.x, m.y, 3); }
  }
  // город, которому конец, остаётся руинами на карте
  S.ents = S.ents.filter(e => e.hp > 0); S.air = S.air.filter(a => !a.dead); S.shots = S.shots.filter(m => !m.dead);
  if (!S.over) { const a = mine(0, 'city').length, b = mine(1, 'city').length; if (!a || !b) S.over = a ? 'win' : 'lose'; }
}
function down(a) { if (a.dead) return; a.dead = 1; boom(a.x, a.y, 5); if (!S.demo && a.s) S.stat.down++; }

function stepAir(a, dt) {
  const A = AIR[a.k], p = a.path[0], d = dist(a, p), v = A.sp * dt;
  if (a.k === 'recon') for (const e of S.ents) if (e.s !== a.s && dist(e, a) < 40 && !e.seen) { if (e.t !== 'brig' && !a.s) { e.seen = true; say(0, `Разведка нашла: ${TYPES[e.t].n}`); } }
  a.tr -= dt; if (a.tr < 0 && a.k !== 'recon' && a.k !== 'drone') { a.tr = .05; if (!a.s || airSeen(a)) fx.push({ k: 'smoke', x: a.x, y: a.y - lift(a), vx: 0, vy: -1, t: 0, l: .8, r: .8 }); }
  if (d <= v + .5) {
    a.path.shift();
    if (a.path.length) return;
    if (a.k === 'recon') { if (a.home) { a.dead = 1; return; } a.home = 1; for (let i = 1; i <= 6; i++) a.path.push({ x: p.x + Math.cos(i) * 18, y: p.y + Math.sin(i) * 18 }); a.path.push({ x: a.x0, y: a.y0 }); return; }
    a.dead = 1; boom(p.x, p.y, A.r + 3, true);
    for (const e of S.ents) if (e.s !== a.s) { const q = dist(e, p); if (q < A.r + 3) hurt(e, A.dmg * (q < 4 ? 1 : .5)); }
    return;
  }
  const want = Math.atan2(p.y - a.y, p.x - a.x); let df = Math.atan2(Math.sin(want - a.a), Math.cos(want - a.a)); a.a += Math.max(-4 * dt, Math.min(4 * dt, df));
  a.x += (p.x - a.x) / d * v; a.y += (p.y - a.y) / d * v;
}
const lift = a => { if (a.k !== 'ball' || !a.path.length) return 0; const p = a.path[a.path.length - 1], q = Math.hypot(a.x - a.x0, a.y - a.y0), w = Math.hypot(p.x - a.x0, p.y - a.y0) || 1; return Math.sin(Math.min(1, q / w) * Math.PI) * Math.min(50, w * .3); };
const airSeen = a => S.demo || !a.s || S.ents.some(e => !e.s && dist(e, a) < TYPES[e.t].vis);

function stepEnt(e, dt) {
  const T = TYPES[e.t], p = S.side[e.s]; e.cd -= dt;
  if (e.hp < maxHp(e)) { e.hp = Math.min(maxHp(e), e.hp + (e.t === 'brig' ? (S.own[cellAt(e.x, e.y)] === e.s && !e.path && p.ammo > 5 ? 1.2 : 0) : .5) * dt); if (e.hp < maxHp(e) * .65 && R() < dt * 5 && e.t !== 'brig') puff(e.x + (R() - .5) * 8, e.y - 3, 1.3); }
  if (e.t === 'city') { e.grow = (e.grow || 0) + dt; if (e.grow > 95 && e.lvl < 4 && e.hp > maxHp(e) * .9) { e.lvl++; e.grow = 0; } }
  if (e.t === 'sam') {
    if (e.mag < 4) { e.load = (e.load || 0) + dt * (.4 + .6 * (p.eff ?? 1)); if (e.load > 3.2) { e.load = 0; e.mag++; } }
    if (e.cd <= 0 && e.mag > 0 && p.ammo >= 6) {
      let b = null, bd = T.range;
      for (const a of S.air) if (a.s !== e.s && a.aim < 1) {
        const d = dist(a, e), light = a.k === 'drone' || a.k === 'recon'; if (light && (p.ad === 2 || p.ad === 1 && d > 20)) continue;
        if (d < bd) { bd = d; b = a; }
      }
      if (b) { b.aim++; e.mag--; e.cd = .7; p.ammo -= 6; if (e.s) e.seen = true; S.shots.push({ x: e.x + 3, y: e.y - 5, tid: b.id, a: 0 }); sfx('launch', e.x, e.y); }
    }
  }
  if (e.t === 'gun' && e.cd <= 0 && p.ammo > 1) {
    let b = null, bd = T.range; for (const a of S.air) if (a.s !== e.s && a.k !== 'ball') { const d = dist(a, e); if (d < bd) { bd = d; b = a; } }
    if (b) { e.cd = .3; p.ammo -= .25; if (e.s) e.seen = true; for (let i = 0; i < 2; i++) fx.push({ k: 'tracer', x: e.x + 1, y: e.y - 3, x2: b.x + (R() - .5) * 7, y2: b.y + (R() - .5) * 7, t: -i * .08, l: .16 }); sfx('gun', e.x, e.y); if (R() < AIR[b.k].gun) down(b); }
  }
  if (e.t === 'brig') stepBrig(e, p, dt);
}
function stepBrig(e, p, dt) {
  const fed = p.ammo > 1; let foe = null, fd = 12;
  for (const o of S.ents) if (o !== e) {
    const d = dist(o, e);
    if (o.s === e.s) { if (o.t === 'brig' && d < 9) { const q = d || 1, x = e.x + ((e.x - o.x) / q || R() - .5) * 5 * dt, y = e.y + ((e.y - o.y) / q || R() - .5) * 5 * dt; if (landAt(x, y) === 1) { e.x = x; e.y = y; } } }
    else if (d < fd + (o.t === 'brig' ? 3 : 0)) { fd = d; foe = o; }
  }
  if (e.s) e.seen = S.ents.some(o => !o.s && dist(o, e) < TYPES[o.t].vis) || S.air.some(a => !a.s && a.k === 'recon' && dist(a, e) < 40);
  if (foe) {
    p.ammo = Math.max(0, p.ammo - .5 * dt);
    if (e.cd < 0) { e.cd = .35 + R() * .3; fx.push({ k: 'tracer', x: e.x + 2, y: e.y - 3, x2: foe.x + (R() - .5) * 6, y2: foe.y + (R() - .5) * 6, t: 0, l: .15 }); if (R() < .3) fx.push({ k: 'boom', x: foe.x + (R() - .5) * 8, y: foe.y + (R() - .5) * 6, r: 2, t: 0, l: .25 }); }
    const dmg = (foe.t === 'brig' ? 5 : 9) * (fed ? 1 : .3) * (.5 + e.hp / 200) * dt;
    if (foe.t === 'city') {
      hurt(e, 2.2 * dt);
      if (foe.hp > maxHp(foe) * .35) foe.hp -= dmg;
      else if (!S.ents.some(o => o.t === 'brig' && o.s === foe.s && dist(o, foe) < 15)) { say(0, e.s ? 'Враг занял ваш город' : 'Город взят', e.s); foe.s = e.s; foe.cap = false; foe.seen = true; claim(foe.x, foe.y, 16, e.s); }
      else foe.hp = Math.max(1, foe.hp - dmg * .2);
    } else hurt(foe, dmg);
  }
  if (e.path && e.path.length) {
    const q = e.path[0], d = dist(e, q); if (d < 2) { e.path.shift(); if (!e.path.length) e.path = null; }
    else { const g = landAt(e.x, e.y), v = (g === 1 ? 5.5 : 2) * (fed ? 1 : .5) * (foe && fd < 8 ? 0 : foe ? .35 : 1) * dt; e.x += (q.x - e.x) / d * v; e.y += (q.y - e.y) / d * v; }
  }
  claim(e.x, e.y, 8, e.s);
}
function claim(x, y, r, s) {
  for (let j = -r; j <= r; j += CELL) for (let i = -r; i <= r; i += CELL) if (i * i + j * j <= r * r) {
    const px = x + i, py = y + j; if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const c = cellAt(px, py); if (S.own[c] === s) continue;
    if (S.ents.some(o => o.t === 'brig' && o.s !== s && Math.hypot(o.x - px, o.y - py) < Math.hypot(i, j) + 2)) continue;
    S.own[c] = s; borderDirty = true;
  }
}
