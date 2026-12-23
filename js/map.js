'use strict';
const W = 400, H = 240, CELL = 4, GW = W / CELL, GH = H / CELL;
const SEA = .485, ROCK = .87;
let M = null; // { key, h: высоты, cls: 0 вода / 1 суша / 2 горы, cell: то же по клеткам }
function buildMap(seed, kind) {
  const key = seed + kind; if (M && M.key === key) return M;
  const h = new Float32Array(W * H), cls = new Uint8Array(W * H), cell = new Uint8Array(GW * GH);
  const scale = kind === 'isles' ? 44 : 62;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const e = Math.max(Math.abs(x / W - .5) * 2, Math.abs(y / H - .5) * 2), e2 = e * e;
    let v = fbm(x / scale, y / scale, seed) + (kind === 'isles' ? .085 : .2) - e2 * e2 * e * .55;
    if (kind === 'strait') { const d = Math.abs(x - W / 2 + (noise(y / 40, 1, seed) - .5) * 70) / 26; if (d < 1) v -= (1 - d * d) * .3; }
    h[y * W + x] = v; cls[y * W + x] = v < SEA ? 0 : v > ROCK ? 2 : 1;
  }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) cell[j * GW + i] = cls[(j * CELL + 2) * W + i * CELL + 2];
  return M = { key, seed, kind, h, cls, cell };
}
const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const clsAt = (x, y) => inMap(x, y) ? M.cls[(y | 0) * W + (x | 0)] : 0;
const cellAt = (x, y) => clamp(y / CELL | 0, 0, GH - 1) * GW + clamp(x / CELL | 0, 0, GW - 1);
function ringAll(x, y, r, c) { if (clsAt(x, y) !== c) return false; for (let i = 0; i < 8; i++) if (clsAt(x + dcos(i * PI / 4) * r, y + dsin(i * PI / 4) * r) !== c) return false; return true; }
function nearCls(x, y, r, c) { for (let q = 2; q <= r; q += 2) for (let i = 0; i < 12; i++) { const a = i * PI / 6, px = x + dcos(a) * q, py = y + dsin(a) * q; if (inMap(px, py) && clsAt(px, py) === c && M.cell[cellAt(px, py)] === c) return { x: px, y: py }; } return null; }

// A*: наземные части могут переправляться по воде, но это медленно; корабли — только по воде
const COST = new Float64Array(GW * GH), FROM = new Int32Array(GW * GH);
function findPath(ax, ay, bx, by, ship) {
  const cost = ship ? [1, 0, 0] : [4.5, 1, 3.5], s = cellAt(ax, ay); let t = cellAt(bx, by);
  if (ship && M.cell[t] !== 0) { const p = nearCls(bx, by, 30, 0); if (!p) return null; t = cellAt(p.x, p.y); bx = p.x; by = p.y; }
  if (s === t) return [{ x: bx, y: by }];
  COST.fill(1e9); FROM.fill(-1); COST[s] = 0;
  const tx = t % GW, ty = t / GW | 0, heur = c => { const dx = Math.abs(c % GW - tx), dy = Math.abs((c / GW | 0) - ty); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
  const heap = [[heur(s), s]];
  const push = n => { let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const r = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= n[0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return r; };
  while (heap.length) {
    const c = pop()[1]; if (c === t) break; const cx = c % GW, cy = c / GW | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx, k = cost[M.cell[n]]; if (!k) continue;
      const g = COST[c] + k * (dx && dy ? 1.414 : 1); if (g < COST[n]) { COST[n] = g; FROM[n] = c; push([g + heur(n), n]); }
    }
  }
  if (FROM[t] < 0) return null;
  const cells = []; for (let c = t; c !== s; c = FROM[c]) cells.push(c); cells.reverse();
  const out = []; let last = 0;
  for (let i = 0; i < cells.length - 1; i++) { const d = cells[i + 1] - cells[i]; if (d !== last || i % 6 === 5) { out.push({ x: cells[i] % GW * CELL + 2, y: (cells[i] / GW | 0) * CELL + 2 }); last = d; } }
  out.push({ x: bx, y: by }); return out;
}
