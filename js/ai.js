'use strict';
const PLAN = { plant: 1, factory: 1, gun: 3, sam: 2, pad: 1, radar: 1, depot: 1, ew: .5, farm: .9, solar: .4, refinery: .5, repair: .45, shelter: .4, airfield: .45, bunker: .8, yard: .3 };
function think(s, dt) {
  const p = S.sides[s]; p.strike -= dt; p.think -= dt; if (p.think > 0) return; p.think = 2.5 + rnd() * 2;
  const n = {}; for (const e of S.ents) if (e.s === s) n[e.t] = (n[e.t] || 0) + 1; const c = t => n[t] || 0, q = econ(s), big = 1 + S.t / 150;
  let want = null; const army = c('inf') + c('tank') + c('art');
  if (!c('pad')) want = 'pad'; else if (q.make < q.use) want = 'plant';
  else {
    let worst = 1; for (const t in PLAN) { if (t === 'yard' && p.noSea) continue; const f = c(t) / (PLAN[t] * big); if (PLAN[t] * big >= .75 && f < worst) { worst = f; want = t; } }
    if (army < Math.min(9, 4 + S.t / 100) && rnd() < .45) want = ['inf', 'tank', 'art'][rnd() * 3 | 0]; else if (c('yard') && c('ship') < 2 && rnd() < .2) want = 'ship';
  }
  if (want && p.money > TYPES[want].cost + (p.strike < 12 ? 150 : 0)) { if (!autoBuild(s, want) && want === 'yard') p.noSea = 1; }
  if (!p.res && S.t > 90 && p.money > 900 && rnd() < .3) { const k = Object.keys(TECH)[rnd() * 6 | 0]; apply(s, ['t', k]); }
  p.ad = p.ammo < 45 ? 1 : 0;
  // воздух: поднимаем истребители навстречу крупному налёту
  const raid = S.air.filter(a => foes(a.s, s) && airSeen(a, p.team) && AIR[a.k].dmg); if (c('airfield') && raid.length > 3 && p.money > 200 && !S.air.some(a => a.s === s && a.k === 'fighter')) { const r = raid[0], h = near(mine(s, 'city'), r); launch(s, 'fighter', 1, [], h ? { x: (r.x + h.x) / 2, y: (r.y + h.y) / 2 } : r); }
  if (p.strike <= 0) aiStrike(s, p);
  const cities = S.ents.filter(e => e.t === 'city' && foes(e.s, s)); if (!cities.length) return;
  for (const b of S.ents) {
    if (b.s !== s || !TYPES[b.t].unit || b.path) { if (b.s === s && b.path && b.hp < TYPES[b.t].hp * .25) { const h = near(mine(s, 'city'), b); if (h && !TYPES[b.t].sea) order([b], [{ x: h.x, y: h.y + 14 }], true); } continue; }
    if (TYPES[b.t].sea) { if (rnd() < .1) { const f = near(cities, b), w = f && nearCls(f.x, f.y, 40, 0); if (w) order([b], [w], true); } continue; }
    if (b.hp < TYPES[b.t].hp * .65 || S.t < 50 / (p.k * p.k) || rnd() > .09 * p.k) continue;
    const f = near(cities, b), d = dist(f, b), k = b.t === 'art' ? clamp((d - 34) / d, 0, 1) : rnd() < .45 ? 1 : .4, g = [b];
    for (const o of S.ents) if (o !== b && o.s === s && o.t !== 'art' && b.t !== 'art' && TYPES[o.t].unit && !TYPES[o.t].sea && dist(o, b) < 26) g.push(o);
    order(g, [{ x: b.x + (f.x - b.x) * k, y: b.y + (f.y - b.y) * k }], true);
  }
}
const near = (l, p) => { let b = null, d = 1e9; for (const e of l) { const q = dist(e, p); if (q < d) { d = q; b = e; } } return b; };
function aiStrike(s, p) {
  const w = { refinery: 5, solar: 2, farm: 1, repair: 2, shelter: 1, plant: 5, factory: 4, sam: 3, pad: 3, airfield: 3, depot: 2, radar: 2, city: 2, yard: 2, ew: 2, gun: 1, bunker: 1, inf: 1, tank: 2, art: 2, ship: 2 }, home = mine(s, 'city')[0]; if (!home) return;
  let t = null, b = -1; for (const e of S.ents) if (foes(e.s, s)) { const v = w[e.t] * rnd() * (S.sides.length > 2 ? 80 / (60 + dist(e, home)) : 1); if (v > b) { b = v; t = e; } } if (!t) return;
  const m = { x: (home.x + t.x) / 2, y: (home.y + t.y) / 2 }, way = [{ x: clamp(m.x + (rnd() - .5) * 90, 8, W - 8), y: clamp(m.y + (rnd() - .5) * 130, 8, H - 8) }];
  const n = Math.min(3 + S.t / 60 | 0, 10, p.money / 45 | 0, p.ammo / 6 | 0);
  if (S.t > 150 && n > 3 && rnd() < .6) launch(s, 'decoy', Math.min(n, 6), way, t, t.id);
  if (n > 1) launch(s, 'drone', n, way, t, t.id);
  if (S.t > 110 && rnd() < .5) launch(s, 'cruise', S.t > 300 ? 2 : 1, way, t, t.id);
  if (S.t > 140 && rnd() < .5) launch(s, 'bomber', 1, [], t, t.id);
  if (S.t > 240 && rnd() < .3) launch(s, 'ball', 1, [], t, t.id);
  p.strike = (24 + rnd() * 20) / p.k;
}
