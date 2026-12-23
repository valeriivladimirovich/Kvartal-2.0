'use strict';
// Настройка боя: одна и та же форма для одиночной игры и для комнаты.
const CFG0 = { map: 'isles', size: 'm', start: 'new', money: 1, truce: 180, win: 'all', nuk: 1, ad: 1, msl: 1, avi: 1, navy: 1, fog: 1, seed: 1, bots: [{ k: .65, t: -1 }, { k: .65, t: -1 }], tm: {} };
const PICKS = {
  map: ['Мир', [['cont', 'Материк'], ['isles', 'Архипелаг'], ['strait', 'Пролив'], ['lakes', 'Озёра']]],
  size: ['Размер', Object.entries(SIZES).map(([k, v]) => [k, v[2]])],
  start: ['Старт', [['new', 'С нуля'], ['rich', 'Развитые страны']]],
  money: ['Казна', [[0, 'Скромная'], [1, 'Обычная'], [2, 'Богатая']]],
  truce: ['Перемирие в начале', [[0, 'Нет'], [90, '1,5 мин'], [180, '3 мин'], [420, '7 мин']]],
  win: ['Победа', [['all', 'Последний выживший'], ['land', 'Или 60% суши']]],
};
const FLAGS = { nuk: 'Ядерное оружие', msl: 'Ракеты', avi: 'Авиация', ad: 'ПВО', navy: 'Флот', fog: 'Туман войны' };
const FORCE = [[.45, 'Новобранец'], [.65, 'Новичок'], [1, 'Ровня'], [1.35, 'Ветеран'], [1.7, 'Кошмар']], TEAM = [[-1, 'Сам за себя'], [0, 'Команда А'], [1, 'Команда Б'], [2, 'Команда В'], [3, 'Команда Г']];
const one = (l, v, d) => l.some(([x]) => x === v) ? v : d;
// чужим настройкам не доверяем: берём только известные значения
function cleanCfg(c) {
  c = c && typeof c === 'object' ? c : {}; const o = {}; for (const k in PICKS) o[k] = one(PICKS[k][1], c[k], CFG0[k]); for (const k in FLAGS) o[k] = c[k] === 0 ? 0 : 1; o.seed = Math.abs(c.seed | 0) % 1e6;
  o.bots = (Array.isArray(c.bots) ? c.bots : CFG0.bots).slice(0, 7).map(b => ({ k: one(FORCE, b && b.k, .65), t: one(TEAM, b && b.t, -1) })); o.tm = {}; if (c.tm && typeof c.tm === 'object') for (const k of Object.keys(c.tm).slice(0, 12)) if (/^[a-z0-9]{1,16}$/.test(k)) o.tm[k] = one(TEAM, c.tm[k], -1); return o;
}
const ruleOf = c => ({ ad: c.ad, msl: c.msl, avi: c.avi, nuk: c.nuk, navy: c.navy, fog: c.fog, truce: c.truce, money: c.money, start: c.start, win: c.win });
// команды А–Г и одиночки превращаются в номера 0–7
function sidesOf(c, people) { const ids = new Map(); let n = 0; const id = t => t < 0 ? n++ : ids.has(t) ? ids.get(t) : (ids.set(t, n), n++), h = people.slice(0, 8), tm = h.map(p => id(c.tm[p.tok] ?? -1)); return makeSides(h, c.bots.map(b => ({ k: b.k, t: id(b.t) })), tm); }
const cfgErr = (c, people) => { const s = sidesOf(c, people); return s.length < 2 ? 'Нужен хотя бы один соперник: добавьте бота или позовите друга.' : new Set(s.map(q => q.team)).size < 2 ? 'Все в одной команде. Переведите кого-нибудь в другую.' : ''; };
const gameOf = (c, people, gid) => ({ gid: gid || '', seed: c.seed, map: c.map, size: c.size, rule: ruleOf(c), sides: sidesOf(c, people) });

class Setup {
  // o: { people(): [{ name, tok, note }], edit(): bool, change(cfg) }
  constructor(el, o) { this.el = el; this.o = o; this.sig = ''; el.addEventListener('click', e => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.act(b.dataset.a, b.dataset.v); }); el.addEventListener('change', e => { const s = e.target; if (s.dataset.b) this.cfg.bots[+s.dataset.b.slice(1)][s.dataset.b[0]] = +s.value; else if (s.dataset.p) this.cfg.tm[s.dataset.p] = +s.value; else return; this.done(); }); }
  act(a, v) {
    const c = this.cfg, all = [...this.o.people().map(p => t => { c.tm[p.tok] = t; }), ...c.bots.map(b => t => { b.t = t; })], np = this.o.people().length;
    if (a === 'seed') c.seed = Math.random() * 1e6 | 0; else if (a === 'add') { if (np + c.bots.length < 8) c.bots.push({ k: c.bots.length ? c.bots[c.bots.length - 1].k : .65, t: -1 }); } else if (a === 'del') c.bots.splice(+v, 1);
    else if (a === 'flag') c[v] = c[v] ? 0 : 1; else if (a === 'ffa') all.forEach(f => f(-1)); else if (a === 'coop') all.forEach((f, i) => f(i < np ? 0 : 1)); else if (a === 'two') all.forEach((f, i) => f(i % 2)); else if (PICKS[a]) c[a] = PICKS[a][1].find(([x]) => String(x) === v)[0];
    this.done(a === 'seed' || a === 'map' || a === 'size');
  }
  done() { this.o.change(this.cfg); this.show(this.cfg); }
  show(cfg) {
    this.cfg = cfg; const ps = this.o.people(), ed = this.o.edit(), sig = JSON.stringify([cfg, ps, ed]); if (sig === this.sig) return; this.sig = sig; const dis = ed ? '' : 'disabled', n = ps.length + cfg.bots.length, f = document.activeElement, fid = f && this.el.contains(f) ? f.id : '';
    const pid = this.el.id, sel = (l, v, at, label) => `<select id="${pid}-${at.replace(/\W+/g, '')}" ${at} aria-label="${label}" ${dis}>${l.map(([x, t]) => `<option value="${x}" ${x === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
    const pick = k => `<div class="pick"><h3>${PICKS[k][0]}</h3><div class="seg">${PICKS[k][1].map(([x, t]) => `<button type="button" id="${pid}-${k}-${x}" data-a="${k}" data-v="${x}" aria-pressed="${cfg[k] === x}" ${dis}>${t}</button>`).join('')}</div></div>`;
    this.el.innerHTML = `<div class="world"><div class="pmap"><canvas width="240" height="144" role="img" aria-label="Карта будущего боя"></canvas><button type="button" id="${pid}-seed" data-a="seed" ${dis}>Другая карта</button></div><div>${pick('map')}${pick('size')}</div></div>
      <h3>Участники: ${n} из 8</h3><ul class="slots">${ps.map((p, i) => `<li style="--c:${NATIONS[i % 8].c}"><i></i><b>${esc(p.name)}</b><small>${esc(p.note || '')}</small>${sel(TEAM, cfg.tm[p.tok] ?? -1, `data-p="${esc(p.tok)}"`, 'Команда игрока')}</li>`).join('')}${cfg.bots.map((b, i) => `<li style="--c:${NATIONS[(ps.length + i) % 8].c}"><i></i><b>${BOTS[i]}</b>${sel(FORCE, b.k, `data-b="k${i}"`, 'Сила бота')}${sel(TEAM, b.t, `data-b="t${i}"`, 'Команда бота')}<button type="button" data-a="del" data-v="${i}" aria-label="Убрать бота" ${dis}>×</button></li>`).join('')}</ul>
      <div class="acts"><button type="button" id="${pid}-add" data-a="add" ${dis || (n > 7 ? 'disabled' : '')}>Добавить бота</button><button type="button" id="${pid}-ffa" data-a="ffa" ${dis}>Каждый за себя</button><button type="button" id="${pid}-coop" data-a="coop" ${dis}>Люди против ботов</button><button type="button" id="${pid}-two" data-a="two" ${dis}>Две команды</button></div>
      <h3>Что разрешено</h3><div class="flags">${Object.entries(FLAGS).map(([k, t]) => `<button type="button" id="${pid}-f-${k}" data-a="flag" data-v="${k}" aria-pressed="${!!cfg[k]}" ${dis}>${t}: ${cfg[k] ? 'да' : 'нет'}</button>`).join('')}</div>
      <div class="picks">${['start', 'money', 'truce', 'win'].map(pick).join('')}</div>`;
    if (fid) { const b = $(fid); if (b) b.focus(); } this.pic();
  }
  pic() { const c = this.cfg, k = c.seed + c.map + c.size; if (this.pk !== k) { this.pk = k; const [w, h] = SIZES[c.size]; this.img = Art.mapPic(240, 144, heights(c.seed, c.map, w, h), w, h, c.seed); } const g = this.el.querySelector('canvas').getContext('2d'); g.drawImage(this.img, 0, 0); }
}
