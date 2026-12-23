'use strict';
// Правила игры. Всё состояние боя — в S (чистый JSON). Баланс — в таблицах TYPES, AIR, TECH.
const TICK = .05;
const NATIONS = [{ n: 'Лазурия', c: '#35b8f0' }, { n: 'Багрия', c: '#f2495c' }, { n: 'Янтария', c: '#ffc02e' }, { n: 'Изумрия', c: '#4fd66b' }];
const TYPES = {
  city:     { n: 'Город', hp: 320, r: 15, power: 0, vis: 34, d: 'Приносит деньги и растёт. Без городов страна выбывает.' },
  factory:  { n: 'Завод', cost: 300, hp: 140, r: 7, power: -2, vis: 20, d: 'Делает боеприпасы и немного денег.' },
  plant:    { n: 'Электро­станция', cost: 250, hp: 120, r: 7, power: 6, vis: 20, d: 'Без энергии заводы и ЗРК работают хуже.' },
  solar:    { n: 'Солнечная станция', cost: 150, hp: 60, r: 6, power: 3, vis: 16, d: 'Дешёвая энергия, но хрупкая.' },
  farm:     { n: 'Агроферма', cost: 180, hp: 80, r: 7, power: 0, vis: 16, d: 'Приносит деньги, города рядом растут быстрее.' },
  refinery: { n: 'Нефтезавод', cost: 380, hp: 130, r: 8, power: -1, vis: 20, d: 'Заводы работают на 40% лучше. Взрывается вместе с соседями.' },
  repair:   { n: 'Ремонтная база', cost: 240, hp: 120, r: 6, power: -1, vis: 24, d: 'Быстро чинит части и здания вокруг.' },
  shelter:  { n: 'Убежище', cost: 160, hp: 220, r: 5, power: 0, vis: 18, d: 'Город рядом получает на 35% меньше урона.' },
  depot:    { n: 'Склад', cost: 150, hp: 90, r: 6, power: 0, vis: 20, d: 'Плюс 150 к запасу боеприпасов. Детонирует, если его разбить.' },
  pad:      { n: 'Пусковая', cost: 200, hp: 110, r: 6, power: 0, vis: 20, d: 'Запускает дроны и ракеты.' },
  airfield: { n: 'Аэродром', cost: 420, hp: 180, r: 10, power: -1, vis: 28, d: 'Нужен для бомбардировщиков и истребителей.' },
  yard:     { n: 'Верфь', cost: 380, hp: 160, r: 7, power: -1, vis: 28, coast: 1, d: 'Строится на берегу и спускает корветы.' },
  radar:    { n: 'Радар', cost: 180, hp: 60, r: 5, power: -1, vis: 30, air: 100, d: 'Издалека видит всё, что летит.' },
  sam:      { n: 'ЗРК', cost: 350, hp: 90, r: 5, power: -1, vis: 30, range: 54, d: 'Сбивает всё, что летит. Выстрел стоит 6 боеприпасов.' },
  gun:      { n: 'Мобильная группа', cost: 90, hp: 45, r: 5, power: 0, vis: 30, range: 26, d: 'Дешёвая защита от дронов вблизи.' },
  ew:       { n: 'РЭБ', cost: 240, hp: 60, r: 5, power: -2, vis: 24, range: 36, d: 'Сбивает с курса дроны и разведчиков.' },
  bunker:   { n: 'Дот', cost: 140, hp: 280, r: 5, power: 0, vis: 26, ground: 17, d: 'Держит оборону против наземных частей.' },
  inf:      { n: 'Мотопехота', cost: 160, hp: 100, unit: 1, vis: 34, sp: 5, reach: 11, dps: 5, d: 'Занимает землю и города.' },
  tank:     { n: 'Танки', cost: 320, hp: 200, unit: 1, vis: 32, sp: 6.5, reach: 13, dps: 10, d: 'Быстрый и прочный кулак для прорыва.' },
  art:      { n: 'Артиллерия', cost: 300, hp: 70, unit: 1, vis: 26, sp: 4, shell: 48, d: 'Бьёт далеко по разведанным целям.' },
  ship:     { n: 'Корвет', cost: 480, hp: 280, unit: 1, sea: 1, vis: 40, air: 55, sp: 8, shell: 42, range: 36, d: 'Обстреливает берег и прикрывает от воздуха.' },
};
const AIR = {
  recon:   { n: 'Разведчик', cost: 60, ammo: 0, sp: 24, pk: .8, gun: .1, from: 'pad', d: 'Открывает постройки врага вдоль маршрута.' },
  decoy:   { n: 'Приманка', cost: 14, ammo: 1, sp: 17, dmg: 4, r: 3, pk: .9, gun: .25, from: 'pad', d: 'Похожа на дрон, отвлекает ПВО на себя.' },
  drone:   { n: 'Ударный дрон', cost: 40, ammo: 5, sp: 16, dmg: 34, r: 6, pk: .85, gun: .2, from: 'pad', d: 'Дешёвый и медленный. Берите количеством.' },
  cruise:  { n: 'Крылатая ракета', cost: 210, ammo: 22, sp: 38, dmg: 115, r: 8, pk: .62, gun: .04, from: 'pad', d: 'Быстрая. Обходит ПВО по точкам маршрута.' },
  ball:    { n: 'Баллистика', cost: 430, ammo: 45, sp: 80, dmg: 210, r: 11, pk: .3, gun: 0, from: 'pad', d: 'Летит по прямой, сбить её почти нельзя.' },
  bomber:  { n: 'Бомбарди­ровщик', cost: 260, ammo: 30, sp: 34, pk: .6, gun: .03, from: 'airfield', d: 'Сбрасывает две планирующие бомбы издалека. Вернётся – вернёт часть цены.' },
  fighter: { n: 'Истребитель', cost: 130, ammo: 10, sp: 46, pk: .5, gun: .02, from: 'airfield', d: 'Патрулирует точку и сбивает всё чужое.' },
  bomb:    { n: 'Бомба', sp: 27, dmg: 85, r: 9, pk: .25, gun: 0 },
};
const TECH = {
  eng: { n: 'Двигатели', d: 'Дроны и ракеты быстрее на 12%' }, war: { n: 'Боевая часть', d: 'Урон ударов больше на 18%' },
  aim: { n: 'Наведение ПВО', d: 'ПВО попадает на 10% чаще' }, eco: { n: 'Промышленность', d: 'Доход выше на 15%' },
  arm: { n: 'Броня', d: 'Части получают на 14% меньше урона' }, net: { n: 'Защита связи', d: 'РЭБ врага слабее на треть' },
};
const AD_MODES = ['Огонь по всему', 'Беречь ракеты', 'Только по ракетам'];
let S = null, EV = [], OWNV = 0; // EV — события для картинки и звука, на бой не влияют
const ev = (k, x, y, o) => { if (EV.length < 400) EV.push(Object.assign({ k, x, y }, o)); };
const say = (s, m, bad, x, y) => ev('say', x, y, { s, m, bad });
function rnd() { let t = S.r = (S.r + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const byId = id => S.ents.find(e => e.id === id);
const mine = (s, t) => S.ents.filter(e => e.s === s && (!t || e.t === t));
const team = s => S.sides[s].team, foes = (a, b) => S.sides[a].team !== S.sides[b].team;
const tech = (s, k) => S.sides[s].tech[k] || 0;
const maxHp = e => TYPES[e.t].hp + (e.t === 'city' ? (e.lvl - 1) * 150 : 0);
const seenBy = (e, tm) => S.sides[e.s].team === tm || (e.seen >> tm & 1) === 1;
const airSeen = (a, tm) => S.sides[a.s].team === tm || (S.avis[cellAt(a.x, a.y)] >> tm & 1) === 1;

// cfg: { seed, map, sides: [{ name, kind: 'human'|'ai', team, k, tok }] }
function newGame(cfg) {
  buildMap(cfg.seed, cfg.map); const n = cfg.sides.length;
  S = { v: 3, gid: cfg.gid || '', seed: cfg.seed, map: cfg.map, tick: 0, t: 0, id: 1, r: cfg.seed | 0, paused: false, over: null, ents: [], air: [], shots: [], queue: [], own: [], vis: [], avis: [],
    sides: cfg.sides.map((c, i) => ({ name: c.name, kind: c.kind, tok: c.tok || '', team: c.team, k: c.k, human: c.kind === 'human', ep: 0, tk: 0, alive: true, money: 750, ammo: 130, ad: 0, eff: 1, tech: {}, res: null, think: 3 + i, strike: (36 + i * 4) / (c.k * c.k), stat: { down: 0, sent: 0, razed: 0, lost: 0 } })) };
  EV = [];
  const cx = [W / 2, H / 2], base = [];
  for (let i = 0; i < n; i++) { const p = n === 2 ? [[.2, .5], [.8, .5]][i] : n === 3 ? [[.18, .3], [.82, .3], [.5, .78]][i] : [[.2, .27], [.8, .73], [.8, .27], [.2, .73]][i]; base.push({ x: p[0] * W, y: p[1] * H }); }
  const want = n === 2 ? 4 : 3, spots = base.map(() => []); let gap = n === 2 ? 46 : 42;
  for (let tr = 0; tr < 9000 && spots.some(l => l.length < want); tr++) {
    if (tr % 500 === 499) gap -= 2;
    for (let s = 0; s < n; s++) {
      if (spots[s].length >= want) continue;
      const p = { x: Math.round(22 + rnd() * (W - 44)), y: Math.round(22 + rnd() * (H - 44)) }, d = dist(p, base[s]);
      if (d > (n === 2 ? 105 : 72) + tr / 200 || base.some((b, i) => i !== s && dist(p, b) < d + 26)) continue;
      if (ringAll(p.x, p.y, tr < 5000 ? 11 : 6, 1) && spots.every(l => l.every(q => dist(p, q) > gap))) spots[s].push(p);
    }
  }
  spots.forEach((l, s) => { l.sort((a, b) => dist(a, base[s]) - dist(b, base[s])); l.forEach((p, i) => { const c = add('city', s, p.x, p.y); c.lvl = i ? 1 : 2; c.cap = !i; c.hp = maxHp(c); c.seen = 255; }); });
  const cs = S.ents.slice();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const p = { x: i * CELL + 2, y: j * CELL + 2 }; let b = 1e9, o = 0;
    for (const c of cs) { const d = dist(p, c) + noise(i / 5, j / 5, cfg.seed) * 26; if (d < b) { b = d; o = c.s; } }
    S.own.push(o); S.vis.push(0); S.avis.push(0);
  }
  for (let s = 0; s < n; s++) {
    for (const t of ['plant', 'factory', 'farm', 'depot', 'pad', 'radar', 'sam', 'gun', 'gun']) autoBuild(s, t, true);
    ['inf', 'tank', 'inf', 'inf'].forEach((t, i) => {
      const cc = mine(s, 'city'), c = cc[(i + 1) % cc.length]; if (!c) return;
      const f = cs.filter(q => q.s !== s).sort((a, b) => dist(a, c) - dist(b, c))[0]; let best = { x: c.x, y: c.y + 14 };
      for (let q = .1; q < .3; q += .03) { const p = { x: c.x + (f.x - c.x) * q + (i - 1.5) * 5, y: c.y + (f.y - c.y) * q + (i - 1.5) * 9 }; if (clsAt(p.x, p.y) === 1 && S.own[cellAt(p.x, p.y)] === s) best = p; }
      add(t, s, best.x, best.y);
    });
  }
  vision(); EV = []; return S;
}
function add(t, s, x, y) { const e = { id: S.id++, t, s, x, y, hp: TYPES[t].hp, cd: rnd() * 2, seen: 0, a: 0 }; if (TYPES[t].range && t !== 'gun' && t !== 'ew') e.mag = 4; S.ents.push(e); return e; }
function canBuild(t, s, x, y) {
  const T = TYPES[t]; if (!T || !T.cost) return 'Это нельзя построить';
  if (T.sea) return mine(s, 'yard').some(y0 => dist(y0, { x, y }) < 60) ? (M.cell[cellAt(x, y)] === 0 && clsAt(x, y) === 0 ? null : 'Кораблю нужна вода') : 'Нужна верфь рядом';
  if (S.own[cellAt(x, y)] !== s) return 'Это не ваша земля';
  if (T.unit) return clsAt(x, y) === 1 ? null : 'Нужна ровная суша';
  if (!ringAll(x, y, T.r * .6, 1)) return 'Нужна ровная суша';
  if (T.coast && !nearCls(x, y, 15, 0)) return 'Верфь ставят у воды';
  for (const e of S.ents) if (!TYPES[e.t].unit && dist(e, { x, y }) < TYPES[e.t].r + T.r) return 'Слишком тесно';
  return null;
}
function build(t, s, x, y, free) {
  const p = S.sides[s], T = TYPES[t], err = canBuild(t, s, x, y); if (err) return err;
  if (!free) { if (p.money < T.cost) return 'Не хватает денег'; p.money -= T.cost; }
  const e = add(t, s, Math.round(x), Math.round(y)); if (!free) { ev('build', e.x, e.y, { s }); if (!T.unit) e.hp = T.hp * .4; } return null;
}
function autoBuild(s, t, free) {
  const cs = mine(s, 'city'); if (!cs.length) return false;
  for (let i = 0; i < 70; i++) {
    const c = cs[rnd() * cs.length | 0], a = rnd() * TAU, d = 20 + rnd() * ((TYPES[t].coast || TYPES[t].sea ? 45 : 14) + i / 3);
    if (!build(t, s, c.x + dcos(a) * d, c.y + dsin(a) * d, free)) return true;
  }
  return false;
}
function econ(s) {
  let make = 0, use = 0, money = 0, cap = 150, fac = 0, oil = 0;
  for (const e of S.ents) if (e.s === s) {
    const w = TYPES[e.t].power || 0, h = e.hp / maxHp(e); if (w > 0) make += w * h; else use -= w;
    if (e.t === 'city') money += (1.7 + 1.2 * e.lvl) * h; else if (e.t === 'factory') fac++; else if (e.t === 'depot') cap += 150; else if (e.t === 'farm') money += 1.7 * h; else if (e.t === 'refinery') oil++;
  }
  const eff = use ? Math.min(1, make / use) : 1, k = S.sides[s].k * (1 + .15 * tech(s, 'eco'));
  fac *= 1 + .4 * Math.min(oil, 2);
  return { make, use, eff, cap, money: (money + fac * 1.5 * eff) * k, ammo: (.4 + fac * 1.3 * eff) * k };
}
function launch(s, k, n, path, tgt, tid) {
  const A = AIR[k], p = S.sides[s], b0 = mine(s, A.from); if (!b0.length) return A.from === 'pad' ? 'Нужна пусковая' : 'Нужен аэродром';
  if (p.money < A.cost * n) return 'Не хватает денег'; if (p.ammo < A.ammo * n) return 'Не хватает боеприпасов';
  p.money -= A.cost * n; p.ammo -= A.ammo * n; p.stat.sent += n;
  const first = path[0] || tgt; b0.sort((a, b) => dist(a, first) - dist(b, first));
  for (let i = 0; i < n; i++) {
    const b = b0[i % Math.min(b0.length, 3)], j = () => (rnd() - .5) * (n > 1 ? 14 : 0);
    const pts = (k === 'ball' ? [] : path).map(q => ({ x: q.x + j(), y: q.y + j() })); pts.push({ x: tgt.x, y: tgt.y });
    S.queue.push({ at: S.tick + i * (A.from === 'pad' ? 8 : 30), s, k, x: b.x, y: b.y, path: pts, tid: tid || 0 });
  }
  return null;
}
function boom(x, y, r, z) { ev('boom', x, y, { r, z: z || 0 }); }
function hurt(e, d, s) {
  if (e.hp <= 0) return; if (e.t === 'city' && S.ents.some(o => o.t === 'shelter' && !foes(o.s, e.s) && dist(o, e) < 34)) d *= .65; if (TYPES[e.t].unit) d *= 1 - .14 * tech(e.s, 'arm'); e.hp -= d; e.hit = S.tick; if (e.hp > 0) return;
  boom(e.x, e.y, e.t === 'city' ? 20 : TYPES[e.t].unit ? 6 : 11); ev('razed', e.x, e.y, { t: e.t, a: e.a, s: e.s, id: e.id });
  // цепная детонация: топливо и боеприпасы задевают всех вокруг
  if (e.t === 'refinery' || e.t === 'depot') { boom(e.x, e.y, 17); for (const o of S.ents) if (o !== e && o.hp > 0) { const q = dist(o, e) - (o.t === 'city' ? 8 : 0); if (q < 17) hurt(o, e.t === 'refinery' ? 70 : 45, s); } }
  S.sides[e.s].stat.lost++; if (s >= 0) S.sides[s].stat.razed++;
  say(e.s, 'Потеряно: ' + TYPES[e.t].n.toLowerCase(), 1, e.x, e.y); if (s >= 0 && seenBy(e, team(s))) say(s, 'Уничтожено: ' + TYPES[e.t].n.toLowerCase(), 0, e.x, e.y);
}
function splash(x, y, r, dmg, s) { for (const e of S.ents) if (foes(e.s, s)) { const q = len(e.x - x, e.y - y) - (e.t === 'city' ? 8 : 0); if (q < r + 3) hurt(e, dmg * (q < 4 ? 1 : .5), s); } }
function airAdd(k, s, x, y, path, tid) { const a = { id: S.id++, k, s, x, y, x0: x, y0: y, path, a: datan2(path[0].y - y, path[0].x - x), aim: 0, tid: tid || 0, cd: 0 }; S.air.push(a); return a; }
function down(a, s) { if (a.dead) return; a.dead = 1; ev('down', a.x, a.y, { a }); S.sides[s].stat.down++; }

// ---- команды игроков: массивы, проверяются, потому что приходят по сети ----
const num = v => typeof v === 'number' && v === v && Math.abs(v) < 1e6;
const pts = l => { const o = []; if (Array.isArray(l)) for (let i = 0; i + 1 < l.length && o.length < 40; i += 2) if (num(l[i]) && num(l[i + 1])) o.push({ x: clamp(l[i], 2, W - 2), y: clamp(l[i + 1], 2, H - 2) }); return o; };
function apply(s, c) {
  const p = S.sides[s]; if (!p || !Array.isArray(c)) return 'нет'; const k = c[0];
  if (k === 'take') { const q = S.sides[c[1]]; if (q && q.human) { q.kind = 'human'; q.ep++; q.tk = S.tick; } return null; }
  if (k === 'z') { S.paused = !S.paused; ev('pause', 0, 0, { s }); return null; }
  if (k === 'p' && num(c[1]) && num(c[2])) { ev('ping', c[1], c[2], { s }); return null; }
  if (!p.alive || S.over !== null) return 'Бой окончен';
  if (k === 'gg') { for (const e of S.ents) if (e.s === s && e.t === 'city') e.hp = 0; return null; }
  if (k === 'b') return Object.hasOwn(TYPES, c[1]) && num(c[2]) && num(c[3]) ? build(c[1], s, c[2], c[3]) : 'нет';
  if (k === 'a') { p.ad = clamp(c[1] | 0, 0, 2); return null; }
  if (k === 'l') {
    if (!Object.hasOwn(AIR, c[1]) || !AIR[c[1]].from || !num(c[4]) || !num(c[5])) return 'нет';
    let t = { x: clamp(c[4], 0, W), y: clamp(c[5], 0, H) }; const e = byId(c[6]); if (e && foes(e.s, s) && seenBy(e, p.team)) t = e;
    return launch(s, c[1], clamp(c[2] | 0, 1, 10), pts(c[3]).slice(0, 8), t, t === e ? e.id : 0);
  }
  if (k === 't') {
    if (!Object.hasOwn(TECH, c[1])) return 'нет'; const l = tech(s, c[1]), cost = 300 * (l + 1); if (l >= 3) return 'Изучено полностью'; if (p.res) return 'Уже идёт другое исследование'; if (p.money < cost) return 'Не хватает денег';
    p.money -= cost; p.res = { k: c[1], left: 28 * (l + 1), all: 28 * (l + 1) }; return null;
  }
  if (k === 'x') { const e = byId(c[1]); if (e && e.s === s && e.t !== 'city') { p.money += Math.round(TYPES[e.t].cost * .4 * e.hp / maxHp(e)); e.gone = 1; ev('build', e.x, e.y, { s }); } return null; }
  if (k === 'm' || k === 'g') {
    const us = (Array.isArray(c[1]) ? c[1] : []).slice(0, 40).map(byId).filter(e => e && e.s === s && TYPES[e.t].unit), way = pts(k === 'm' ? c[2] : [c[2], c[3]]); if (!us.length || !way.length) return 'нет';
    order(us, way, k === 'g'); return null;
  }
  return 'нет';
}
function order(us, way, find) {
  const l = us[0], end = way[way.length - 1];
  us.forEach((u, i) => {
    const q = i ? Math.sqrt(i) * 6 : 0, a = i * 2.4, ox = dcos(a) * q, oy = dsin(a) * q;
    if (find || TYPES[u.t].sea) u.path = findPath(u.x, u.y, clamp(end.x + ox, 2, W - 2), clamp(end.y + oy, 2, H - 2), TYPES[u.t].sea);
    else u.path = way.map(p => ({ x: clamp(p.x + clamp(u.x - l.x, -14, 14), 2, W - 2), y: clamp(p.y + clamp(u.y - l.y, -14, 14), 2, H - 2) }));
  });
}
// ---- один шаг боя: 1/20 секунды ----
function step(cmds) {
  S.tick++; if (cmds) for (const [s, c, me] of cmds) { const e = apply(s, c); if (e && me) ev('err', 0, 0, { m: e }); }
  if (S.paused) return; const dt = TICK; S.t += dt;
  for (const o of S.ents) { o.px = o.x; o.py = o.y; } for (const o of S.air) { o.px = o.x; o.py = o.y; } for (const o of S.shots) { o.px = o.x; o.py = o.y; }
  if (S.tick % 10 === 0) vision();
  S.sides.forEach((p, s) => {
    if (!p.alive) return;
    if (S.tick % 10 === s) { const q = econ(s); p.inc = q.money; p.ainc = q.ammo; p.cap = q.cap; p.eff = q.eff; }
    p.money += (p.inc || 0) * dt; p.ammo = Math.min(p.cap || 150, p.ammo + (p.ainc || 0) * dt);
    if (p.res && (p.res.left -= dt) <= 0) { p.tech[p.res.k] = tech(s, p.res.k) + 1; say(s, 'Изучено: ' + TECH[p.res.k].n.toLowerCase()); ev('tech', 0, 0, { s }); p.res = null; }
    if (p.kind === 'ai' && S.over === null) think(s, dt);
  });
  S.queue = S.queue.filter(q => { if (q.at > S.tick) return true; const a = airAdd(q.k, q.s, q.x, q.y, q.path, q.tid); ev('launch', q.x, q.y, { a }); return false; });
  for (const e of S.ents) if (e.hp > 0) stepEnt(e, dt);
  for (const a of S.air) if (!a.dead) stepAir(a, dt);
  for (const m of S.shots) {
    const a = S.air.find(q => q.id === m.tid && !q.dead); if (!a) { m.dead = 1; continue; }
    const d = dist(a, m), v = 120 * dt; if (d <= v + 1) { m.dead = 1; a.aim--; if (rnd() < AIR[a.k].pk * m.pk) down(a, m.s); else ev('miss', a.x, a.y, { a }); } else { m.x += (a.x - m.x) / d * v; m.y += (a.y - m.y) / d * v; }
  }
  S.ents = S.ents.filter(e => e.hp > 0 && !e.gone); S.air = S.air.filter(a => !a.dead); S.shots = S.shots.filter(m => !m.dead);
  if (S.tick % 10 === 5 && S.over === null) {
    S.sides.forEach((p, s) => {
      if (!p.alive || mine(s, 'city').length) return; p.alive = false; ev('out', 0, 0, { s });
      for (const e of S.ents) if (e.s === s) { e.hp = 0; boom(e.x, e.y, 7); } S.ents = S.ents.filter(e => e.hp > 0); S.queue = S.queue.filter(q => q.s !== s);
    });
    const alive = [...new Set(S.sides.filter(p => p.alive).map(p => p.team))]; if (alive.length < 2) { S.over = alive.length ? alive[0] : -1; ev('over', 0, 0, {}); }
  }
}
function vision() {
  const v = S.vis, a = S.avis; v.fill(0); a.fill(0);
  const disc = (g, x, y, r, b) => { const q = r / CELL, cx = x / CELL, cy = y / CELL; for (let j = Math.max(0, Math.ceil(cy - q - .5)); j <= Math.min(GH - 1, cy + q - .5); j++) for (let i = Math.max(0, Math.ceil(cx - q - .5)); i <= Math.min(GW - 1, cx + q - .5); i++) { const dx = i + .5 - cx, dy = j + .5 - cy; if (dx * dx + dy * dy <= q * q) g[j * GW + i] |= b; } };
  for (const e of S.ents) { const T = TYPES[e.t], b = 1 << team(e.s); disc(v, e.x, e.y, T.vis, b); disc(a, e.x, e.y, T.air || T.vis, b); }
  for (const f of S.air) { const b = 1 << team(f.s); if (f.k === 'recon') { disc(v, f.x, f.y, 40, b); disc(a, f.x, f.y, 40, b); } else if (f.k === 'fighter' || f.k === 'bomber') disc(a, f.x, f.y, 45, b); }
  for (const e of S.ents) { const q = v[cellAt(e.x, e.y)]; if (TYPES[e.t].unit) e.seen = q; else { if (q & ~e.seen) S.sides.forEach((p, s) => { if (foes(s, e.s) && (q >> p.team & 1) && !(e.seen >> p.team & 1)) say(s, 'Обнаружено: ' + TYPES[e.t].n.toLowerCase(), 0, e.x, e.y); }); e.seen |= q; } }
}
function stepAir(a, dt) {
  const A = AIR[a.k], last = a.path.length === 1, p = a.path[0], strike = A.dmg > 0;
  if (strike && a.tid && last && a.k !== 'ball' && !a.jam) { const e = byId(a.tid); if (e) { p.x = e.x; p.y = e.y; } }
  const d = dist(a, p), v = A.sp * (strike || a.k === 'recon' ? 1 + .12 * tech(a.s, 'eng') : 1) * dt; a.cd -= dt;
  if (a.k === 'bomber' && !a.home && last && d < 48) {
    for (const o of [-3, 3]) airAdd('bomb', a.s, a.x, a.y, [{ x: p.x + o, y: p.y + o * .5 }], 0); ev('drop', a.x, a.y, { a }); a.home = 1; a.path = [{ x: a.x0, y: a.y0 }]; return;
  }
  if (a.k === 'fighter') {
    if (a.stay > 0) { a.stay -= dt; if (a.stay <= 0) { a.home = 1; a.path = [{ x: a.x0, y: a.y0 }]; return; } }
    if (a.cd <= 0 && !a.home && (a.mag = a.mag ?? 6) > 0) {
      let b = null, bd = 46; for (const o of S.air) if (foes(o.s, a.s) && o.aim < 1 && o.k !== 'ball' && o.k !== 'bomb') { const q = dist(o, a); if (q < bd) { bd = q; b = o; } }
      if (b) { a.cd = 1.4; a.mag--; b.aim++; S.shots.push({ id: S.id++, s: a.s, x: a.x, y: a.y, px: a.x, py: a.y, tid: b.id, pk: 1.05, d0: bd + 1, hi: 1 }); ev('missile', a.x, a.y, { hi: 1 }); }
    }
  }
  if (d <= v + .3) {
    a.path.shift(); if (a.path.length) return;
    if (a.k === 'recon') { if (a.home) { a.dead = 1; return; } a.home = 1; for (let i = 1; i <= 6; i++) a.path.push({ x: p.x + dcos(i) * 18, y: p.y + dsin(i) * 18 }); a.path.push({ x: a.x0, y: a.y0 }); return; }
    if (a.k === 'bomber') { a.dead = 1; S.sides[a.s].money += 130; return; }
    if (a.k === 'fighter') { if (a.home) { a.dead = 1; S.sides[a.s].money += 60; return; } if (!a.stay) { a.stay = 38; a.cx = p.x; a.cy = p.y; a.turn = a.a; } a.turn += .5; a.path = [{ x: a.cx + dcos(a.turn) * 20, y: a.cy + dsin(a.turn) * 20 }]; return; }
    a.dead = 1; boom(p.x, p.y, A.r + 3); splash(p.x, p.y, A.r, A.dmg * (1 + .18 * tech(a.s, 'war')), a.s); return;
  }
  if ((a.k === 'drone' || a.k === 'decoy' || a.k === 'recon') && !a.jam && S.tick % 10 === a.id % 10) for (const e of S.ents) if (e.t === 'ew' && foes(e.s, a.s) && dist(e, a) < TYPES.ew.range) {
    if (rnd() < .075 * (1 - .33 * tech(a.s, 'net')) * (.4 + .6 * S.sides[e.s].eff)) { a.jam = 1; a.tid = 0; a.home = 1; if (a.k === 'recon') a.k = 'decoy'; const g = a.a + (rnd() - .5) * 3; a.path = [{ x: a.x + dcos(g) * 16, y: a.y + dsin(g) * 16 }]; S.sides[e.s].stat.down++; ev('jam', a.x, a.y, { a }); return; }
  }
  const w = datan2(p.y - a.y, p.x - a.x); let df = w - a.a; df -= Math.floor(df / TAU + .5) * TAU; a.a += clamp(df, -4 * dt, 4 * dt);
  a.x += (p.x - a.x) / d * v; a.y += (p.y - a.y) / d * v;
}
function stepEnt(e, dt) {
  const T = TYPES[e.t], p = S.sides[e.s], mh = maxHp(e); e.cd -= dt;
  if (e.hp < mh) { const rest = !T.unit || (S.own[cellAt(e.x, e.y)] === e.s || T.sea) && !e.path && p.ammo > 5; const fix = S.tick % 20 === e.id % 20 ? (e.fix = S.ents.some(o => o.t === 'repair' && !foes(o.s, e.s) && dist(o, e) < 42) ? 1 : 0) : e.fix; if ((rest || fix) && S.tick - (e.hit || 0) > (fix ? 40 : 80)) e.hp = Math.min(mh, e.hp + (T.unit ? 1.6 : e.t === 'city' ? .9 : 1.4) * (fix ? 3.5 : 1) * dt); }
  if (e.t === 'city') { e.grow = (e.grow || 0) + dt * (S.tick % 20 === e.id % 20 ? e.fed = S.ents.some(o => o.t === 'farm' && o.s === e.s && dist(o, e) < 40) ? 1.5 : 1 : e.fed || 1); if (e.grow > 100 && e.lvl < 4 && e.hp > mh * .9) { e.lvl++; e.grow = 0; say(e.s, 'Город вырос', 0, e.x, e.y); } }
  const hit = 1 + .1 * tech(e.s, 'aim');
  if (e.mag !== undefined) {
    if (e.mag < 4) { e.load = (e.load || 0) + dt * (T.sea ? .7 : .4 + .6 * p.eff); if (e.load > 3.2) { e.load = 0; e.mag++; } }
    if (e.cd <= 0 && e.mag > 0 && p.ammo >= 6) {
      let b = null, bd = T.range;
      for (const a of S.air) if (a.aim < 1 && foes(a.s, e.s)) { const d = dist(a, e), light = a.k === 'drone' || a.k === 'recon' || a.k === 'decoy'; if (light && (p.ad === 2 || p.ad === 1 && d > 20)) continue; if (d < bd) { bd = d; b = a; } }
      if (b) { b.aim++; e.mag--; e.cd = .7; p.ammo -= 6; e.seen |= 1 << team(b.s); e.a = datan2(b.y - e.y, b.x - e.x); S.shots.push({ id: S.id++, s: e.s, x: e.x, y: e.y, px: e.x, py: e.y, tid: b.id, pk: hit, d0: bd + 1 }); ev('missile', e.x, e.y); }
    }
  }
  if (e.t === 'gun' && e.cd <= 0 && p.ammo > 1) {
    let b = null, bd = T.range; for (const a of S.air) if (a.k !== 'ball' && a.k !== 'bomb' && foes(a.s, e.s)) { const d = dist(a, e); if (d < bd) { bd = d; b = a; } }
    if (b) { e.cd = .3; p.ammo -= .25; e.seen |= 1 << team(b.s); e.a = datan2(b.y - e.y, b.x - e.x); ev('flak', e.x, e.y, { a: b }); if (rnd() < AIR[b.k].gun * hit) down(b, e.s); }
  }
  if (T.ground) fight(e, T.ground, 12, dt);
  if (T.unit) stepUnit(e, T, p, dt);
}
function fight(e, r, dps, dt) {
  let f = null, fd = r; for (const o of S.ents) if (o.hp > 0 && TYPES[o.t].unit && !TYPES[o.t].sea && foes(o.s, e.s)) { const d = dist(o, e); if (d < fd) { fd = d; f = o; } }
  if (f) { e.a = datan2(f.y - e.y, f.x - e.x); hurt(f, dps * dt, e.s); if (e.cd <= 0) { e.cd = .3 + rnd() * .2; ev('fire', e.x, e.y, { x2: f.x, y2: f.y }); } }
}
function stepUnit(e, T, p, dt) {
  const fed = p.ammo > 1; let foe = null, fd = 1e9; const reach = T.reach || 0;
  for (const o of S.ents) if (o !== e && o.hp > 0) {
    const dx = o.x - e.x, dy = o.y - e.y; if (Math.abs(dx) > 34 || Math.abs(dy) > 34) continue; const d = len(dx, dy);
    if (!foes(o.s, e.s)) { if (TYPES[o.t].unit && d < 7) { const q = d || 1, x = e.x - (d ? dx / q : rnd() - .5) * 5 * dt, y = e.y - (d ? dy / q : rnd() - .5) * 5 * dt; if (clsAt(x, y) === (T.sea ? 0 : 1)) { e.x = x; e.y = y; } } }
    else if (!TYPES[o.t].sea) { const q = d - (o.t === 'city' ? 7 : 0) + (TYPES[o.t].unit || o.t === 'bunker' ? 0 : 3); if (q < reach && q < fd) { fd = q; foe = o; } }
  }
  if (T.shell && e.cd <= 0 && p.ammo > 4 && !(e.path && !T.sea)) {
    let b = null, bs = 0; for (const o of S.ents) if (o.hp > 0 && foes(o.s, e.s) && seenBy(o, p.team)) { const d = dist(o, e); if (d > T.shell || d < 6) continue; const w = (TYPES[o.t].unit ? 3 : o.t === 'bunker' || o.t === 'sam' ? 2 : 1) - d / 100; if (w > bs) { bs = w; b = o; } }
    if (b) { e.cd = T.sea ? 2.6 : 3.2; p.ammo -= 1.5; e.a = datan2(b.y - e.y, b.x - e.x); const x = b.x + (rnd() - .5) * 7, y = b.y + (rnd() - .5) * 7; ev('shell', e.x, e.y, { x2: x, y2: y }); S.queue.length; splash(x, y, 4, 24 * (1 + .18 * tech(e.s, 'war')), e.s); }
  }
  if (foe) {
    p.ammo = Math.max(0, p.ammo - .4 * dt); e.a = datan2(foe.y - e.y, foe.x - e.x);
    if (e.cd <= 0) { e.cd = (e.t === 'tank' ? 1 : .35) + rnd() * .3; ev(e.t === 'tank' ? 'cannon' : 'fire', e.x, e.y, { x2: foe.x + (rnd() - .5) * 5, y2: foe.y + (rnd() - .5) * 5 }); }
    const dmg = T.dps * (TYPES[foe.t].unit ? 1 : 1.5) * (fed ? 1 : .3) * (.5 + e.hp / T.hp * .5) * dt;
    if (foe.t === 'city') {
      hurt(e, 2.4 * dt, foe.s); foe.hit = S.tick;
      if (foe.hp > maxHp(foe) * .35) foe.hp -= dmg;
      else if (!S.ents.some(o => TYPES[o.t].unit && !foes(o.s, foe.s) && dist(o, foe) < 16)) {
        say(foe.s, 'Враг занял ваш город', 1, foe.x, foe.y); say(e.s, 'Город взят', 0, foe.x, foe.y); ev('capture', foe.x, foe.y, { s: e.s }); foe.s = e.s; foe.cap = false; claim(foe.x, foe.y, 18, e.s);
      } else foe.hp = Math.max(1, foe.hp - dmg * .2);
    } else hurt(foe, dmg, e.s);
  }
  if (e.path && e.path.length) {
    const q = e.path[0], d = dist(e, q), c = clsAt(e.x, e.y), v = T.sp * (T.sea ? 1 : c === 1 ? 1 : .35) * (fed ? 1 : .5) * (foe ? fd < 8 ? 0 : .35 : 1) * dt;
    if (d < v + 1) { e.path.shift(); if (!e.path.length) e.path = null; } else { if (!foe) e.a = datan2(q.y - e.y, q.x - e.x); const nx = e.x + (q.x - e.x) / d * v, ny = e.y + (q.y - e.y) / d * v; e.x = nx; e.y = ny; }
  }
  if (!T.sea && S.tick % 5 === e.id % 5) claim(e.x, e.y, 9, e.s);
}
function claim(x, y, r, s) {
  for (let j = -r; j <= r; j += CELL) for (let i = -r; i <= r; i += CELL) if (i * i + j * j <= r * r) {
    const px = x + i, py = y + j; if (!inMap(px, py)) continue; const c = cellAt(px, py), o = S.own[c]; if (o === s || !foes(o, s) && S.sides[o].alive) continue;
    const q = len(i, j) + 2; if (S.ents.some(u => TYPES[u.t].unit && foes(u.s, s) && Math.abs(u.x - px) < q && len(u.x - px, u.y - py) < q)) continue;
    S.own[c] = s; OWNV++;
  }
}
// отпечаток состояния: по нему игроки замечают расхождение
function stateHash() {
  let h = S.tick | 0; const f = v => { h = Math.imul(h ^ Math.round(v * 1024), 16777619) ^ (h >>> 15); };
  for (const e of S.ents) { f(e.id); f(e.x); f(e.y); f(e.hp); } for (const a of S.air) { f(a.id); f(a.x); f(a.y); } for (const p of S.sides) { f(p.money); f(p.ammo); } f(S.r / 4096); return h >>> 0;
}
