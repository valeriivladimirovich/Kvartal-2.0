'use strict';
// Математика, которая даёт одинаковый результат в любом браузере: на ней держится сетевая игра.
// В map.js, sim.js и ai.js нельзя брать Math.random, Math.sin, Math.hypot, Math.pow и другие функции с разной точностью.
const PI = 3.141592653589793, TAU = PI * 2;
function dsin(x) {
  x -= Math.floor(x / TAU + .5) * TAU; if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const y = x * x; return x * (1 + y * (-1 / 6 + y * (1 / 120 + y * (-1 / 5040 + y / 362880))));
}
const dcos = x => dsin(x + PI / 2);
function datan2(y, x) {
  const ax = Math.abs(x), ay = Math.abs(y), m = Math.max(ax, ay); if (!m) return 0;
  const a = Math.min(ax, ay) / m, s = a * a; let r = ((-.0464964749 * s + .15931422) * s - .327622764) * s * a + a;
  if (ay > ax) r = PI / 2 - r; if (x < 0) r = PI - r; return y < 0 ? -r : r;
}
const len = (x, y) => Math.sqrt(x * x + y * y);
const dist = (a, b) => len(a.x - b.x, a.y - b.y);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), a0 = x - xi, b0 = y - yi, u = a0 * a0 * (3 - 2 * a0), v = b0 * b0 * (3 - 2 * b0);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * .5 + noise(x * 2, y * 2, s + 1) * .27 + noise(x * 4, y * 4, s + 2) * .15 + noise(x * 9, y * 9, s + 3) * .08;
