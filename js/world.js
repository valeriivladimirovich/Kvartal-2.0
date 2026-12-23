'use strict';
const W = 400, H = 240, CELL = 4, GW = W / CELL, GH = H / CELL;
let terrain, land, border, lastSeed = null; // terrain: холст карты, land: 0 вода / 1 суша / 2 горы
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), f = t => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * .5 + noise(x * 2, y * 2, s + 1) * .27 + noise(x * 4, y * 4, s + 2) * .15 + noise(x * 9, y * 9, s + 3) * .08;
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const PAL = { deep: '#1f5a86', sea: '#2b76a0', shoal: '#4a9fb8', sand: '#e2cf94', grass: '#79ab4f', grass2: '#6b9c47', field: '#a3b659', wood: '#3f7a45', wood2: '#2f6340', hill: '#8d8b6c', rock: '#77726c', snow: '#e9efef' };
for (const k in PAL) PAL[k] = hex(PAL[k]);

function buildTerrain(seed) {
  if (seed !== lastSeed) {
    terrain = mk(W, H); land = new Uint8Array(W * H);
    const g = terrain.getContext('2d'), im = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const e = Math.max(Math.abs(x / W - .5) * 2, Math.abs(y / H - .5) * 2), n = fbm(x / 62, y / 62, seed);
      const h = n + .2 - Math.pow(e, 5) * .55, m = fbm(x / 34 + 50, y / 34, seed + 9), r = hash(x, y, seed);
      let c, l = 1;
      if (h < .40) { c = 'deep'; l = 0; } else if (h < .455) { c = 'sea'; l = 0; } else if (h < .485) { c = 'shoal'; l = 0; }
      else if (h < .51) c = 'sand';
      else if (h > .95) { c = 'snow'; l = 2; } else if (h > .9) { c = 'rock'; l = 2; } else if (h > .86) c = 'hill';
      else if (m > .56) c = r > .45 ? 'wood' : 'wood2';
      else if (m < .38) c = (x + (y >> 2)) % 5 < 2 ? 'field' : 'grass2';
      else c = r > .3 ? 'grass' : 'grass2';
      land[y * W + x] = l;
      const p = PAL[c], k = 1 + (r - .5) * .07, i = (y * W + x) * 4;
      im.data[i] = p[0] * k; im.data[i + 1] = p[1] * k; im.data[i + 2] = p[2] * k; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); lastSeed = seed; terrain.clean = g.getImageData(0, 0, W, H);
  } else terrain.getContext('2d').putImageData(terrain.clean, 0, 0);
}
const landAt = (x, y) => { x |= 0; y |= 0; return x < 0 || y < 0 || x >= W || y >= H ? 0 : land[y * W + x]; };
const cellAt = (x, y) => Math.max(0, Math.min(GH - 1, y / CELL | 0)) * GW + Math.max(0, Math.min(GW - 1, x / CELL | 0));

function scorch(x, y, r) {
  const g = terrain.getContext('2d');
  for (let i = 0; i < r * r * 2; i++) {
    const a = Math.random() * 6.3, d = Math.random() * r, px = x + Math.cos(a) * d | 0, py = y + Math.sin(a) * d | 0;
    if (landAt(px, py)) { g.fillStyle = Math.random() < .5 ? '#3a2f2c80' : '#54443a80'; g.fillRect(px, py, 1, 1); }
  }
}
function drawBorder() {
  border = border || mk(W, H);
  const g = border.getContext('2d'), im = g.createImageData(W, H), o = S.own;
  // дрожание границы, чтобы клетки не выглядели квадратами
  const at = (x, y) => o[cellAt(x + (noise(x / 3, y / 3, 5) - .5) * 7, y + (noise(x / 3, y / 3, 6) - .5) * 7)];
  const own = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) own[y * W + x] = land[y * W + x] ? at(x, y) + 1 : 0;
  const cols = SIDES.map(s => hex(s.c));
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, v = own[i]; if (!v) continue;
    let e = 0; for (const j of [i - 1, i + 1, i - W, i + W]) if (own[j] && own[j] !== v) e = 1;
    const c = cols[v - 1]; im.data.set([c[0], c[1], c[2], e ? 255 : 38], i * 4);
  }
  g.putImageData(im, 0, 0);
}
