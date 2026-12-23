'use strict';
// node test/core.js — проверки ядра: одинаковый ход боя у всех, перенос снимка, мусорные команды, баланс
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = ['det', 'map', 'sim', 'ai'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8').replace("'use strict';", '')).join('\n');
const bad = src.split('\n').filter(l => !/^\s*\/\//.test(l) && /Math\.(random|sin|cos|tan|atan|hypot|pow|exp|log)|\*\*|Date\./.test(l)); if (bad.length) { console.error('Недетерминированный код:\n' + bad.join('\n')); process.exit(1); }
const mk = () => vm.runInNewContext(src + `;({newGame,step,stateHash,get S(){return S},set S(v){S=v},clearEv(){EV=[]},TYPES,AIR,TECH,W,H})`, { Math, console });
const cfg = (seed, n, map, k, idle) => ({ seed, map, sides: Array.from({ length: n }, (_, i) => ({ name: 'S' + i, kind: idle && !i ? 'human' : 'ai', team: i, k: i ? k : 1 })) });
const assert = (c, m) => { if (!c) { console.error('ПРОВАЛ: ' + m); process.exitCode = 1; } else console.log('ок: ' + m); };
let q = 7; const R = () => (q = q * 16807 % 2147483647) / 2147483647;
function junk(g) {
  const T = Object.keys(g.TYPES), A = Object.keys(g.AIR), ids = g.S.ents.map(e => e.id), id = () => ids[R() * ids.length | 0], x = () => R() * g.W, y = () => R() * g.H, pick = l => l[R() * l.length | 0];
  return pick([() => ['b', pick(T), x(), y()], () => ['l', pick(A), 1 + R() * 9 | 0, [x(), y(), x(), y()], x(), y(), id()], () => ['g', [id(), id(), id()], x(), y()], () => ['m', [id()], [x(), y(), x(), y()]], () => ['a', R() * 3 | 0], () => ['t', pick(Object.keys(g.TECH))], () => ['x', id()],
    () => pick([null, [], ['b', '__proto__', 1, 1], ['l', 'constructor', 1, [], 1, 1], ['l', 'drone', 1e9, 'x', NaN, 1], ['m', 'x', null], ['g', [null, {}], 'a', 2], ['b', 'city', 5, 5], ['zzz'], ['take', 9]])])();
}
if (require.main === module && process.argv[2] === 'bal') balance(+process.argv[3], +process.argv[4] || 8);
else if (require.main === module) {
  for (const [n, map] of [[2, 'cont'], [4, 'isles'], [3, 'strait']]) {
    const a = mk(), b = mk(); a.newGame(cfg(1234 + n, n, map, 1, true)); b.newGame(cfg(1234 + n, n, map, 1, true)); let ok = true, moved = false;
    for (let i = 0; i < 6000 && ok; i++) {
      const c = i % 5 === 0 ? [[0, junk(a)]] : null, c2 = c && JSON.parse(JSON.stringify(c)); a.step(c2 && JSON.parse(JSON.stringify(c2))); b.step(c2); a.clearEv(); b.clearEv();
      if (i === 2503) { b.S = JSON.parse(JSON.stringify(b.S)); moved = true; }
      if (i % 50 === 0 && a.stateHash() !== b.stateHash()) ok = false;
    }
    assert(ok && moved, `два независимых боя совпали, снимок посреди боя тоже (${n} стороны, ${map}), построек и частей ${a.S.ents.length}`);
    assert(!a.S.ents.some(e => !(e.x === e.x && e.hp === e.hp && e.x >= -5 && e.x <= a.W + 5)), 'нет NaN и вылета за карту');
  }
  // баланс: node test/core.js bal <номер 0–5> [матчей]
}
function balance(i, runs) {
  const [name, n, map, k, idle] = [['1 на 1, ровня', 2, 'cont', 1, 0], ['острова', 2, 'isles', 1, 0], ['пролив', 2, 'strait', 1, 0], ['вчетвером', 4, 'cont', 1, 0], ['новичок бездействует, лёгкий', 2, 'cont', .65, 1], ['бездействует, жёсткий', 2, 'cont', 1.35, 1]][i];
  const l = []; let short = 0;
  for (let i = 0; i < runs; i++) { const g = mk(); g.newGame(cfg(9000 + i * 77 + n, n, map, k, idle)); if ([...Array(n).keys()].some(s => g.S.ents.filter(e => e.t === 'city' && e.s === s).length < (n === 2 ? 4 : 3))) short++; while (g.S.over === null && g.S.tick < 30000) { g.step(); g.clearEv(); } l.push(g.S.over + ':' + Math.round(g.S.t / 60)); }
  console.log(`${name}: победитель:минуты ${l.join(' ')} | карт с нехваткой городов ${short}`);
}
module.exports = { mk, cfg };
