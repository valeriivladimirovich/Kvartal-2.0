'use strict';
// Карта: четыре размера, все 5:3. Всё считается из seed, по сети карта не передаётся.
const SIZES = { s: [400, 240, 'Малая'], m: [640, 384, 'Средняя'], l: [960, 576, 'Большая'], xl: [1280, 768, 'Огромная'] };
const CELL = 4, SEA = .485, ROCK = .87;
let W = 400, H = 240, GW = 100, GH = 60, PC = 4, PW = 100, PH = 60; // PC — клетка поиска пути, на больших картах крупнее
let M = null; // { key, h: высоты, cls: 0 вода / 1 суша / 2 горы, cell: то же по клеткам, pc: для поиска пути, spots: месторождения }
// высота в точке; годится и для маленького предпросмотра
function heights(seed, kind, w, h) {
  const scale = kind === 'isles' ? 58 : kind === 'lakes' ? 52 : 62, up = kind === 'isles' ? w < 500 ? .05 : .018 : kind === 'lakes' ? .16 : .13, big = w > 500 ? .34 : .12, bs = w > 900 ? 210 : 150;
  return (x, y) => {
    const ex = Math.max(0, 1 - Math.min(x, w - x) / 46), ey = Math.max(0, 1 - Math.min(y, h - y) / 40), e = ex > ey ? ex : ey;
    let v = fbm(x / scale, y / scale, seed) + up - e * e * .4 + (noise(x / bs, y / bs, seed + 40) - .5) * (kind === 'isles' ? big * .3 : kind === 'lakes' ? .1 : big);
    if (kind === 'strait') { const d = Math.abs(x - w / 2 + (noise(y / 40, 1, seed) - .5) * 80) / (w > 500 ? 40 : 26); if (d < 1) v -= (1 - d * d) * .34; }
    if (kind === 'isles') { const a = Math.abs(noise(x / 74, y / 74, seed + 80) - .5), b = Math.abs(noise(x / 88 + 9, y / 88, seed + 81) - .5), c = a < b ? a : b; if (c < .1) v -= (1 - c / .1) * .26; } // проливы между островами
    if (kind === 'lakes') { const q = noise(x / 30, y / 30, seed + 60); if (q > .68) v -= (q - .68) * 1.3; }
    return v;
  };
}
const SPOTS = { ore: 'Руда', oil: 'Нефть', ura: 'Уран' };
function buildMap(seed, kind, size) {
  size = Object.hasOwn(SIZES, size) ? size : 's'; const key = seed + kind + size; [W, H] = SIZES[size]; GW = W / CELL; GH = H / CELL; PC = W > 700 ? 8 : 4; PW = W / PC; PH = H / PC; if (M && M.key === key) return M;
  const h = new Float32Array(W * H), cls = new Uint8Array(W * H), cell = new Uint8Array(GW * GH), pc = new Uint8Array(PW * PH), f = heights(seed, kind, W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = f(x, y); h[y * W + x] = v; cls[y * W + x] = v < SEA ? 0 : v > ROCK ? 2 : 1; }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) cell[j * GW + i] = cls[(j * CELL + 2) * W + i * CELL + 2];
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) pc[j * PW + i] = cls[(j * PC + PC / 2) * W + i * PC + PC / 2];
  M = { key, seed, kind, size, h, cls, cell, pc, spots: [], land: 0 }; for (const c of cell) if (c === 1) M.land++;
  // месторождения: руды больше, урана мало
  const n = Math.round(W * H / 5200); for (let i = 0; i < n * 6 && M.spots.length < n; i++) { const x = Math.round(14 + hash(i, 1, seed + 70) * (W - 28)), y = Math.round(14 + hash(i, 2, seed + 70) * (H - 28)), q = hash(i, 3, seed + 70); if (!ringAll(x, y, 6, 1) || M.spots.some(p => len(p.x - x, p.y - y) < 26)) continue; M.spots.push({ x, y, k: q < .5 ? 'ore' : q < .8 ? 'oil' : 'ura' }); }
  return M;
}
const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const clsAt = (x, y) => inMap(x, y) ? M.cls[(y | 0) * W + (x | 0)] : 0;
const cellAt = (x, y) => clamp(y / CELL | 0, 0, GH - 1) * GW + clamp(x / CELL | 0, 0, GW - 1);
function ringAll(x, y, r, c) { if (clsAt(x, y) !== c) return false; for (let i = 0; i < 8; i++) if (clsAt(x + dcos(i * PI / 4) * r, y + dsin(i * PI / 4) * r) !== c) return false; return true; }
function nearCls(x, y, r, c) { for (let q = 2; q <= r; q += 2) for (let i = 0; i < 12; i++) { const a = i * PI / 6, px = x + dcos(a) * q, py = y + dsin(a) * q; if (inMap(px, py) && clsAt(px, py) === c && M.cell[cellAt(px, py)] === c) return { x: px, y: py }; } return null; }

// A*: наземные части могут переправляться по воде, но это медленно; корабли — только по воде
const COST = new Float64Array(16000), FROM = new Int32Array(16000), pcAt = (x, y) => clamp(y / PC | 0, 0, PH - 1) * PW + clamp(x / PC | 0, 0, PW - 1);
function findPath(ax, ay, bx, by, ship) {
  const cost = ship ? [1, 0, 0] : [4.5, 1, 3.5], s = pcAt(ax, ay); let t = pcAt(bx, by);
  if (ship && M.pc[t] !== 0) { const p = nearCls(bx, by, 40, 0); if (!p) return null; t = pcAt(p.x, p.y); if (M.pc[t] !== 0) return null; bx = p.x; by = p.y; }
  if (s === t) return [{ x: bx, y: by }];
  COST.fill(1e9); FROM.fill(-1); COST[s] = 0;
  const tx = t % PW, ty = t / PW | 0, heur = c => { const dx = Math.abs(c % PW - tx), dy = Math.abs((c / PW | 0) - ty); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
  const heap = [[heur(s), s]];
  const push = n => { let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  const pop = () => { const r = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= n[0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return r; };
  while (heap.length) {
    const c = pop()[1]; if (c === t) break; const cx = c % PW, cy = c / PW | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= PW || ny >= PH) continue;
      const n = ny * PW + nx, k = cost[M.pc[n]]; if (!k) continue;
      const g = COST[c] + k * (dx && dy ? 1.414 : 1); if (g < COST[n]) { COST[n] = g; FROM[n] = c; push([g + heur(n), n]); }
    }
  }
  if (FROM[t] < 0) return null;
  const cells = []; for (let c = t; c !== s; c = FROM[c]) cells.push(c); cells.reverse();
  const out = []; let last = 0;
  for (let i = 0; i < cells.length - 1; i++) { const d = cells[i + 1] - cells[i]; if (d !== last || i % 6 === 5) { out.push({ x: cells[i] % PW * PC + PC / 2, y: (cells[i] / PW | 0) * PC + PC / 2 }); last = d; } }
  out.push({ x: bx, y: by }); return out;
}
