'use strict';
// Противник: осваивает землю, строит хозяйство, обороняется и бьёт. Пользуется теми же правилами, что и игрок.
const PLAN = { plant: 1, factory: 1, gun: 2.4, sam: 1.6, pad: .9, radar: .7, depot: .8, ew: .4, farm: 1, solar: .3, refinery: .4, repair: .4, shelter: .3, airfield: .4, bunker: .5, yard: .25, port: .5, lab: .26, base: .3, npp: .26, silo: .25, abm: .28 };
function think(s, dt) {
  const p = S.sides[s]; p.strike -= dt; p.think -= dt; if (p.think > 0) return; p.think = (2.5 + rnd() * 2) / Math.min(1.3, p.k);
  const n = {}; for (const e of S.ents) if (e.s === s) n[e.t] = (n[e.t] || 0) + 1; const c = t => n[t] || 0, q = econ(s), nc = Math.max(1, c('city')), big = .55 + S.t / 230 + nc * .3;
  // новые земли
  for (const u of S.ents) if (u.s === s && u.t === 'col' && !u.path) { const z = townSite(s, 160); if (z) { u.goal = z; u.path = findPath(u.x, u.y, z.x, z.y, false); if (!u.path) u.goal = null; } else if (rnd() < .1) { u.gone = 1; p.money += 150; } }
  const limit = Math.min(9, 2 + p.k + S.t * p.k / 130); let want = null, save = 0; const free = nc + c('col') < limit && !p.full;
  if (free && c('factory') && c('col') < 2) { const cost = colCost(s); if (p.money > cost) { const z = townSite(s, 60 + S.t / 4); if (z) { apply(s, ['c', z.x, z.y]); return; } p.miss = (p.miss || 0) + 1; if (p.miss > 6) p.full = 1; } else if (rnd() < .5) save = cost * .8; }
  const army = c('inf') + c('tank') + c('art') + c('mlrs'), hunt = !truce();
  if (q.make < q.use) want = S.t > 420 && rnd() < .3 ? 'npp' : 'plant'; else if (!c('factory')) want = 'factory';
  else if (rnd() < .4 && M.spots.some(z => S.own[cellAt(z.x, z.y)] === s && !S.ents.some(e => e.x === z.x && e.y === z.y))) want = rnd() < .5 ? 'mine' : 'rig'; else if (!c('pad')) want = 'pad';
  else {
    let worst = 1; for (const t in PLAN) { if (!allowed(t) || p.noSea && TYPES[t].coast || (t === 'gun' || t === 'sam' || t === 'bunker') && S.t < S.rule.truce * .5) continue; const f = c(t) / (PLAN[t] * big); if (PLAN[t] * big >= .75 && f < worst) { worst = f; want = t; } }
    if (army < Math.min(16, 3 + S.t / 90 + nc) && rnd() < .45) want = ['inf', 'tank', 'art', 'inf', 'mlrs'][rnd() * 5 | 0]; else if (c('yard') && c('ship') < 3 && rnd() < .2) want = 'ship';
  }
  if (want && allowed(want) && p.money > price(s, want) + save + (hunt && p.strike < 12 ? 150 : 0)) { if (!autoBuild(s, want) && TYPES[want].coast) p.noSea = 1; }
  if (!p.res && S.t > 120 && p.money > 800 && rnd() < .3) { const k = Object.keys(TECH)[rnd() * 6 | 0]; apply(s, ['t', k]); }
  p.ad = p.ammo < 45 ? 1 : 0; if (!hunt) return;
  const raid = S.air.filter(a => foes(a.s, s) && airSeen(a, p.team) && AIR[a.k].dmg); if (c('airfield') && raid.length > 3 && p.money > 200 && !S.air.some(a => a.s === s && a.k === 'fighter')) { const r = raid[0], h = near(mine(s, 'city'), r); launch(s, 'fighter', 1, [], h ? { x: (r.x + h.x) / 2, y: (r.y + h.y) / 2 } : r); }
  if (p.strike <= 0) aiStrike(s, p);
  // FPV по технике, подошедшей к пусковым
  if (c('pad') && p.ammo > 30 && rnd() < .35 * p.k) { const u = S.ents.find(e => TYPES[e.t].unit && foes(e.s, s) && seenBy(e, p.team) && S.ents.some(b => b.s === s && b.t === 'pad' && dist(b, e) < 90)); if (u) launch(s, 'fpv', 3, [], u, u.id); }
  const cities = S.ents.filter(e => e.t === 'city' && foes(e.s, s)); if (!cities.length) return; let calls = 0;
  for (const b of S.ents) {
    if (b.s !== s || !TYPES[b.t].unit || b.t === 'col' || b.path) { if (b.s === s && b.path && b.t !== 'col' && b.hp < TYPES[b.t].hp * .25 && calls < 2) { const h = near(mine(s, 'city'), b); if (h && !TYPES[b.t].sea && dist(h, b) > 26) { calls++; order([b], [{ x: h.x, y: h.y + 14 }], true); } } continue; }
    if (calls > 1) break; if (TYPES[b.t].sea) { if (rnd() < .1) { const f = near(cities, b), w = f && nearCls(f.x, f.y, 40, 0); if (w) { calls++; order([b], [w], true); } } continue; }
    if (b.hp < TYPES[b.t].hp * .65 || S.t - S.rule.truce < 40 / (p.k * p.k) || rnd() > .09 * p.k) continue;
    const f = near(cities, b), d = dist(f, b), far = TYPES[b.t].shell, k = far ? clamp((d - far * .7) / d, 0, 1) : rnd() < .45 ? 1 : .4, g = [b];
    for (const o of S.ents) if (o !== b && o.s === s && !TYPES[o.t].shell && !far && TYPES[o.t].unit && o.t !== 'col' && dist(o, b) < 34) g.push(o);
    calls++; order(g, [{ x: b.x + (f.x - b.x) * k, y: b.y + (f.y - b.y) * k }], true);
  }
}
const near = (l, p) => { let b = null, d = 1e9; for (const e of l) { const q = dist(e, p); if (q < d) { d = q; b = e; } } return b; };
function aiStrike(s, p) {
  const w = { npp: 5, silo: 5, mine: 3, rig: 3, port: 3, refinery: 5, plant: 5, factory: 4, sam: 3, abm: 3, pad: 3, airfield: 3, depot: 2, radar: 2, city: 2, yard: 2, ew: 2, solar: 2, repair: 2, lab: 2, base: 2 }, home = mine(s, 'city')[0]; if (!home) return;
  let t = null, b = -1; for (const e of S.ents) if (foes(e.s, s) && e.t !== 'col') { const v = (w[e.t] || 1) * rnd() * (90 / (60 + dist(e, home))); if (v > b) { b = v; t = e; } } if (!t) return;
  const m = { x: (home.x + t.x) / 2, y: (home.y + t.y) / 2 }, way = [{ x: clamp(m.x + (rnd() - .5) * 90, 8, W - 8), y: clamp(m.y + (rnd() - .5) * 110, 8, H - 8) }], T = S.t - S.rule.truce * .6;
  if (p.nuk >= 1 && T > 420 && rnd() < .3 * p.k) { const c = S.ents.filter(e => e.t === 'city' && foes(e.s, s) && !S.ents.some(o => !foes(o.s, s) && o.t === 'city' && dist(o, e) < 60)).sort((x, y) => y.lvl - x.lvl)[0]; if (c && mine(s, 'silo').length && p.money > 1500) launch(s, 'nuke', 1, [], c, c.id); }
  const n = Math.min(3 + T / 60 | 0, 10, p.money / 45 | 0, p.ammo / 6 | 0);
  if (T > 150 && n > 3 && rnd() < .6) launch(s, 'decoy', Math.min(n, 6), way, t, t.id);
  if (n > 1) launch(s, 'drone', n, way, t, t.id);
  if (T > 110 && rnd() < .5) launch(s, 'cruise', T > 300 ? 2 : 1, way, t, t.id);
  if (T > 140 && rnd() < .5) launch(s, 'bomber', 1, [], t, t.id);
  if (T > 240 && rnd() < .3) launch(s, 'ball', 1, [], t, t.id);
  if (T > 420 && rnd() < .25) launch(s, 'hyper', 1, [], t, t.id);
  p.strike = (24 + rnd() * 20) / p.k;
}
