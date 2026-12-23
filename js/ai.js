'use strict';
const PLAN = { plant: 1, factory: 1, gun: 3, sam: 2, pad: 1, radar: 1, depot: 1 };
function think(s, dt) {
  const p = S.side[s]; p.strike -= dt; p.think -= dt; if (p.think > 0) return; p.think = 2.5 + R() * 2;
  const n = t => mine(s, t).length, q = econ(s), big = 1 + S.t / 150;
  let want = null;
  if (!n('pad')) want = 'pad'; else if (q.make < q.use) want = 'plant';
  else { let worst = 1; for (const t in PLAN) { const f = n(t) / (PLAN[t] * big); if (f < worst) { worst = f; want = t; } } if (n('brig') < Math.min(7, 3 + S.t / 120) && R() < .4) want = 'brig'; }
  if (want && p.money > TYPES[want].cost + (p.strike < 12 ? 150 : 0)) autoBuild(s, want);
  if (p.strike <= 0) strike(s, p);
  // армия: чаще идём туда, где у противника тонко
  const foes = S.ents.filter(e => e.s !== s && e.t === 'city'); if (!foes.length) return;
  for (const b of mine(s, 'brig')) if (!b.path && b.hp > 65 && S.t > 45 / p.k ** 3 && R() < .09 * p.k) {
    const f = foes.sort((a, c) => dist(a, b) - dist(c, b))[0], k = R() < .4 ? 1 : .35;
    b.path = [{ x: b.x + (f.x - b.x) * k, y: b.y + (f.y - b.y) * k }];
  } else if (b.path && b.hp < 30) { const h = mine(s, 'city').sort((a, c) => dist(a, b) - dist(c, b))[0]; if (h) b.path = [{ x: h.x, y: h.y + 12 }]; }
}
function strike(s, p) {
  const w = { plant: 5, factory: 4, sam: 3, pad: 3, depot: 2, radar: 2, city: 2, gun: 1, brig: 1 };
  const t = S.ents.filter(e => e.s !== s).map(e => [e, w[e.t] * R()]).sort((a, b) => b[1] - a[1])[0]; if (!t) return;
  const tgt = t[0], way = [{ x: W / 2 + (R() - .5) * 60, y: 15 + R() * (H - 30) }];
  const n = Math.min(3 + S.t / 60 | 0, 10, p.money / 45 | 0, p.ammo / 6 | 0);
  if (n > 1) launch(s, 'drone', n, way, tgt);
  if (S.t > 110 && R() < .55) launch(s, 'cruise', 1 + (S.t > 300), way, tgt);
  if (S.t > 240 && R() < .3) launch(s, 'ball', 1, [], tgt);
  p.strike = (22 + R() * 20) / p.k;
}
