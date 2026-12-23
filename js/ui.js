'use strict';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ns-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('ns-' + k) : localStorage.setItem('ns-' + k, JSON.stringify(v)); } catch { /* хранилище недоступно */ } } };
const phone = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
const set = Object.assign({ px: 2, high: phone ? 0 : 1, vol: .7 }, store.get('set', {}));
// mode: demo — бой на заставке, solo — против ИИ, net — по сети
const G = { mode: 'demo', me: 0, speed: 1, acc: 0, pend: [], sess: null, tab: 'eco', open: false, salvo: 3, last: null, ended: false, hint: 0, did: {}, log: [], alarm: 0, saveT: 0 };
const ui = { on: false, tool: null, kind: null, route: [], sel: new Set(), draw: null, box: null, mouse: null, spot: null };
const LISTS = {
  eco: ['town', 'factory', 'plant', 'farm', 'mine', 'rig', 'port', 'solar', 'refinery', 'depot', 'lab', 'repair', 'npp'], def: ['gun', 'sam', 'abm', 'radar', 'ew', 'bunker', 'shelter'], army: ['inf', 'tank', 'art', 'mlrs', 'base', 'yard', 'ship'],
  air: ['pad', 'airfield', 'silo', 'recon', 'drone', 'fpv', 'decoy', 'cruise', 'bomber', 'fighter', 'ball', 'hyper', 'nuke'], tech: Object.keys(TECH),
};
const TABS = { eco: ['Хозяйство', 'factory'], def: ['Оборона', 'sam'], army: ['Армия', 'tank'], air: ['Удар', 'drone'], tech: ['Наука', 'lab'] }, DIRECT = { ball: 1, hyper: 1, nuke: 1 }, FREE = { recon: 1, fighter: 1 };
const list = t => t === 'tech' ? LISTS.tech : LISTS[t].filter(k => k === 'town' || allowed(k));
let pics = {}, toastT = 0;
const tmId = () => G.mode === 'demo' || S.over !== null || !S.sides[G.me].alive ? -1 : S.sides[G.me].team;
const send = c => { if (G.mode === 'net') { if (!G.sess.cmd(c)) toast('Подождите секунду'); } else G.pend.push([G.me, c, true]); };
const click = () => Snd.play({ k: 'click' });
function toast(m, t = 2.4) { $('toast').textContent = m; $('toast').hidden = false; toastT = t; }

// ---- наборы кнопок-переключателей ----
const OPT = {
  px: ['Картинка', [[1, 'Чёткая'], [2, 'Пиксель'], [3, 'Крупный пиксель']], 2], high: ['Качество', [[1, 'Высокое'], [0, 'Экономное']], 1],
};
const optHtml = (l, v, pre) => l.map(k => `<fieldset data-k="${k}"><legend>${OPT[k][0]}</legend>${OPT[k][1].map(([x, n]) => `<label><input type="radio" id="${pre}${k}-${String(x).replace('.', '_')}" name="${pre}${k}" value="${x}" ${v[k] === x ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>`).join('');
const optRead = (el, l) => Object.fromEntries(l.map(k => { const i = el.querySelector(`[data-k=${k}] input:checked`); return [k, i ? OPT[k][1].find(([x]) => String(x) === i.value)[0] : OPT[k][2]]; }));

// ---- запуск боя ----
function begin(mode, cfg, me) {
  G.mode = mode; G.me = me; G.acc = 0; G.pend = []; G.ended = false; G.log = []; G.alarm = 0; G.hint = 0; G.did = {}; G.last = cfg || G.last; if (cfg) newGame(cfg); enter();
}
function enter(marks) {
  EV = []; Gfx.newWorld(); Gfx.restore(marks); ui.sel.clear(); ui.tool = ui.kind = ui.spot = null; ui.route = []; ui.draw = ui.box = ui.mouse = null; ui.on = G.mode !== 'demo'; $('end').hidden = true; $('wait').hidden = true; $('alarm').hidden = true; G.skip = !!store.get('skip'); G.who = '';
  $('talk').hidden = G.mode !== 'net'; $('chat').hidden = true; for (const b of $('speed').children) b.hidden = G.mode === 'net' && +b.dataset.n > 1; if (ui.on) { setSpeed(1); G.open = false; }
  Gfx.cam.shake = 0; look(); hud();
}
// экран по этапу: выбор места или сама игра
function look() {
  G.ph = S.phase; document.body.className = !ui.on ? 'home' : S.phase ? 'play pick' : 'play'; const c = mine(G.me, 'city'), k = c.find(e => e.cap) || c[0]; if (!ui.on) return;
  if (S.phase) { Gfx.cam.x = W / 2; Gfx.cam.y = H / 2; Gfx.cam.d = Gfx.dmax(); settleInfo(); } else { ui.spot = null; tabs(); cards(); if (k) { Gfx.cam.x = k.x; Gfx.cam.y = k.y + 6; Gfx.cam.d = innerWidth < innerHeight ? 76 : 84; } } bar();
}
function solo() { const c = SO.cfg; begin('solo', gameOf(c, SP), 0); }
function demo() { const n = 3; begin('demo', { seed: [4207, 118, 977, 31][Math.random() * 4 | 0], map: Math.random() < .5 ? 'cont' : 'isles', size: 's', rule: { start: 'rich', truce: 0, money: 2 }, sides: Array.from({ length: n }, (_, i) => ({ name: '', kind: 'ai', team: i, k: 1.3 })) }, 0); S.t = 128; for (const p of S.sides) p.strike = 1 + Math.random() * 6; demo.at = 0; }
const saved = () => { const s = store.get('save'); return s && s.S && s.S.v === 4 ? s : null; };
function home() { if (G.sess) { G.sess.close(); G.sess = null; } Snd.quiet(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); demo(); const n = store.get('net'), net = n && Date.now() - n.at < 9e5; $('cont').hidden = !saved() && !net; $('cont').textContent = net ? 'Вернуться в бой' : 'Продолжить'; }
const keep = () => ({ S: dump(S), marks: Gfx.marks() });
function save() { if (G.mode !== 'solo') return; store.set('save', S.over !== null ? null : keep()); }
function resume(s) { try { if (s.S.v !== 4) throw 0; const q = undump(s.S); buildMap(q.seed, q.map, q.size); if (q.own.length !== GW * GH) throw 0; S = q; G.mode = 'solo'; G.me = 0; G.pend = []; G.acc = 0; G.ended = false; G.log = []; G.did = {}; G.hint = 0; G.last = { gid: '', seed: q.seed, map: q.map, size: q.size, rule: q.rule, sides: q.sides.map(p => ({ name: p.name, kind: p.human ? 'human' : 'ai', team: p.team, k: p.k })) }; enter(s.marks); return true; } catch (e) { console.warn(e); store.set('save', null); return false; } }
function setSpeed(n) { G.speed = n; for (const b of $('speed').children) b.setAttribute('aria-pressed', +b.dataset.n === n); }

// ---- выбор места для столицы ----
function spotInfo(x, y) {
  let land = 0, sea = 0, n = 0; for (let j = -48; j <= 48; j += 6) for (let i = -48; i <= 48; i += 6) if (i * i + j * j < 2304) { n++; const c = clsAt(x + i, y + j); if (c === 1) land++; else if (c === 0) sea++; }
  const near1 = M.spots.filter(p => dist(p, { x, y }) < 46), o = {}; for (const p of near1) o[p.k] = (o[p.k] || 0) + 1; let nb = 1e9; S.sides.forEach((p, i) => { if (i !== G.me && p.home) nb = Math.min(nb, dist(p.home, { x, y })); });
  return { land: land / n, sea: sea / n, o, nb };
}
function settleInfo() {
  const h = S.sides[G.me].home, p = ui.spot, wait = S.sides.filter((q, i) => !q.home && q.kind === 'human' && i !== G.me); $('setgo').hidden = !p || !!(h && h.x === p.x && h.y === p.y); $('setgo').disabled = !!(p && p.err);
  $('seth').textContent = p && !$('setgo').hidden ? 'Основать столицу здесь?' : h ? 'Столица будет здесь' : 'Выберите остров'; let m;
  if (p && !$('setgo').hidden) { const q = p.info; m = p.err || [q.land > .75 ? 'Простора много' : q.land > .45 ? 'Места достаточно' : 'Земли мало, придётся расселяться', q.sea > .08 ? 'море рядом' : 'моря рядом нет', Object.keys(q.o).length ? 'рядом ' + Object.entries(q.o).map(([k, n]) => SPOTS[k].toLowerCase() + (n > 1 ? ' ×' + n : '')).join(', ') : 'залежей рядом нет', q.nb < 130 ? 'сосед близко' : q.nb < 1e9 ? 'соседи далеко' : ''].filter(Boolean).join(', ') + '.'; }
  else m = h ? wait.length ? `Ждём: ${wait.map(q => q.name).join(', ')}. Пока можно передумать.` : 'Высаживаемся…' : 'Коснитесь суши. Точки на карте: рыжие — руда, светлые — нефть, зелёные — уран.';
  if (G.mode === 'net' && S.wait > 3) m += ` Осталось ${Math.ceil(S.wait)} с.`; if ($('setp').textContent !== m) $('setp').textContent = m; $('setany').hidden = !!h && $('setgo').hidden;
}
function setSpot(x, y) { x = Math.round(x); y = Math.round(y); ui.spot = { x, y, err: homeErr(G.me, x, y), info: spotInfo(x, y) }; settleInfo(); }
function anySpot() { let b = null, bs = -1e9; for (let i = 0; i < 600 && (i < 200 || !b); i++) { const x = 26 + Math.random() * (W - 52), y = 26 + Math.random() * (H - 52); if (homeErr(G.me, x, y)) continue; const q = spotInfo(x, y), v = q.land * 10 + Object.keys(q.o).length * 2 + (q.sea > .05 ? 1 : 0) + Math.min(q.nb, 160) / 30; if (v > bs) { bs = v; b = { x, y }; } } if (b) { setSpot(b.x, b.y); Gfx.cam.x = b.x; Gfx.cam.y = b.y; Gfx.cam.d = Math.min(Gfx.cam.d, 110); } else toast('Свободной суши не нашлось'); }

// ---- нижняя панель ----
function tabs() { $('tabs').innerHTML = Object.entries(TABS).map(([k, [n, i]]) => `<button id="t-${k}" data-t="${k}" aria-pressed="${G.open && G.tab === k}"><img alt="" src="${pics[i]}"><span>${n}</span></button>`).join(''); }
function tabTo(t, show) { G.open = show || !(G.open && G.tab === t); G.tab = t; if (!G.open) ui.sel.clear(); pick(null); if (G.open) $('cards').scrollLeft = 0; }
function pick(k) {
  ui.route = []; ui.mouse = null; const same = ui.kind === k; ui.tool = ui.kind = null; if (k && !same) { ui.kind = k; ui.tool = k === 'town' ? 'town' : AIR[k] ? 'air' : 'build'; ui.sel.clear(); }
  cards();
}
const freeCol = () => mine(G.me, 'col').some(q => !q.goal), townCost = () => freeCol() ? 0 : colCost(G.me);
const LOCK = { pad: 'нужна пусковая', airfield: 'нужен аэродром', silo: 'нужна шахта' };
function cards() {
  const p = S.sides[G.me]; for (const b of $('tabs').children) b.setAttribute('aria-pressed', G.open && b.dataset.t === G.tab); document.body.classList.toggle('open', G.open); document.body.classList.toggle('aim', !!ui.tool);
  $('cards').innerHTML = !G.open ? '' : list(G.tab).map(k => { if (G.tab === 'tech') { const l = tech(G.me, k), r = p.res && p.res.k === k; return `<button class="card tech" id="c-${k}" data-k="${k}"><b>${TECH[k].n}</b><small>${TECH[k].d}</small><span class="pips">${[0, 1, 2].map(i => `<i class="${i < l ? 'on' : r && i === l ? 'run' : ''}"></i>`).join('')}</span><span class="cost">${l > 2 ? 'Изучено' : r ? 'Идёт' : 300 * (l + 1)}</span></button>`; }
    const T = k === 'town' ? { n: 'Новый город', d: TYPES.col.d } : TYPES[k] || AIR[k], a = AIR[k]; return `<button class="card ${a ? 'shot' : ''}" id="c-${k}" data-k="${k}" aria-pressed="${ui.kind === k}" title="${T.d}"><img alt="" src="${pics[k === 'town' ? 'col' : k]}"><b>${T.n}</b><span class="cost"></span></button>`; }).join('');
  $('salvo').hidden = G.tab !== 'air' || !G.open; $('all').hidden = G.tab !== 'army' || !G.open; $('ad').hidden = G.tab !== 'def' || !G.open; for (const b of $('salvo').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.n === G.salvo); hud(); bar();
}
const bar = () => document.body.style.setProperty('--bar', (S && S.phase ? $('settle') : $('bot')).offsetHeight + 'px');
const salvoOf = k => k === 'recon' || k === 'nuke' ? 1 : k === 'bomber' || k === 'fighter' || k === 'ball' || k === 'hyper' ? Math.min(3, G.salvo) : G.salvo;
// задания для новичка: вкладка и карточка подсвечиваются по кнопке «Показать»
const has = (...t) => mine(G.me).some(e => t.includes(e.t));
const TASKS = [
  [() => mine(G.me, 'city').length > 1, 'Основать второй город: чем больше городов, тем шире земля и доход.', 'eco', 'town'], [() => has('factory'), 'Построить завод: он делает снаряды и ракеты.', 'eco', 'factory'], [() => has('mine', 'rig', 'port', 'refinery') || mine(G.me, 'farm').length > 1, 'Поднять доход: рудник, вышка, порт или вторая ферма.', 'eco', 'farm'],
  [() => has('sam') || mine(G.me, 'gun').length > 1, 'Прикрыть город от налётов.', 'def', 'gun'], [() => has('pad'), 'Построить пусковую для дронов.', 'air', 'pad'], [() => G.did.recon || S.sides[G.me].stat.sent > 0, 'Отправить разведчика и найти соседа.', 'air', 'recon'],
  [() => G.did.hit || S.sides[G.me].stat.sent > 4, 'Ударить дронами: касания по земле ставят маршрут, касание цели запускает залп.', 'air', 'drone'], [() => G.did.move, 'Двинуть армию: коснитесь своей части, потом места. Пехота и танки берут города.', 'army', 'tank'],
];
function tasks() {
  while (G.hint < TASKS.length && (TASKS[G.hint][2] === 'air' && !allowed(TASKS[G.hint][3]) || TASKS[G.hint][3] === 'gun' && !allowed('gun') || TASKS[G.hint][0]())) G.hint++; const t = TASKS[G.hint], off = !t || G.skip || S.phase || S.over !== null || !S.sides[G.me].alive; $('task').hidden = off; if (off) return;
  if ($('taskt').textContent !== t[1]) { $('taskt').textContent = t[1]; $('taskn').textContent = `Задание ${G.hint + 1} из ${TASKS.length}`; }
}
function tip() {
  let m = ''; const p = S.sides[G.me]; ui.sel.forEach(i => { if (!byId(i)) ui.sel.delete(i); }); const l = [...ui.sel].map(byId), one = l.length === 1 ? l[0] : null; let sell = '', im = ui.kind === 'town' ? 'col' : ui.kind;
  if (!p.alive) m = 'Ваша страна выбыла. Можно досмотреть бой.';
  else if (ui.tool === 'air') m = ui.kind === 'nuke' ? AIR.nuke.d + ' Коснитесь места удара.' : ui.kind === 'recon' ? 'Коснитесь места, куда лететь.' : ui.kind === 'fighter' ? 'Коснитесь места патруля.' : DIRECT[ui.kind] ? AIR[ui.kind].d + ' Коснитесь цели.' : ui.route.length ? `Точек маршрута: ${ui.route.length}. Теперь цель.` : AIR[ui.kind].d + ' Коснитесь цели или сначала проложите маршрут.';
  else if (ui.tool === 'town') m = 'Коснитесь места для города. ' + (freeCol() ? 'Поселенцы уже ждут.' : `Поселенцы выйдут из ближайшего города за ${colCost(G.me)}.`);
  else if (ui.tool === 'build') m = TYPES[ui.kind].n + '. ' + TYPES[ui.kind].d + ' Коснитесь своей земли.';
  else if (one) { const T = TYPES[one.t]; im = one.t === 'city' ? null : one.t; m = `${one.t === 'city' ? cityName(one) + (one.cap ? ', столица' : ', город') + ` ${one.lvl} уровня` : T.n}${one.s !== G.me ? `, ${NATIONS[one.s].n}` : ''}: прочность ${Math.ceil(one.hp)} из ${maxHp(one)}. ${T.unit && one.s === G.me ? one.t === 'col' ? one.goal ? 'Идут основывать город.' : 'Коснитесь места для города.' : 'Коснитесь места, куда идти.' : T.d}`; if (one.s === G.me && T.cost) sell = `Снести: +${Math.round(T.cost * .4 * one.hp / maxHp(one))}`; }
  else if (l.length) { m = `Выбрано частей: ${l.length}. Коснитесь места, куда идти.`; im = l[0].t; } else m = G.open ? { eco: 'Выберите, что построить, и коснитесь своей земли.', def: 'Оборона защищает круг вокруг себя.', army: 'Наймите часть и коснитесь своей земли.', air: 'Слева пусковые, дальше оружие. Выберите и коснитесь цели.', tech: 'Одно исследование за раз. Институт ускоряет.' }[G.tab] : '';
  if (G.im !== im) { G.im = im; $('pic').hidden = !im; if (im) { const x = $('pic').getContext('2d'); x.clearRect(0, 0, 64, 64); const i = Over.pic(im); if (i) x.drawImage(i, 0, 0, 64, 64); } }
  const any = !!ui.tool || ui.sel.size > 0, show = G.open || any || !p.alive; if ($('tip').textContent !== m || $('drawer').hidden === show) { $('tip').textContent = m; $('drawer').hidden = !show; bar(); } $('cancel').hidden = !any; $('sell').hidden = !sell; if (sell) $('sell').textContent = sell;
}
const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'), nm = i => i === G.me && G.mode === 'solo' ? NATIONS[i].n : S.sides[i].human ? S.sides[i].name : NATIONS[i].n, landOf = i => Math.round(S.sides[i].land / M.land * 100);
function hud() {
  if (!ui.on || !S) return; if (S.phase !== G.ph) look(); if (S.phase) { settleInfo(); waits(); return; } const p = S.sides[G.me], q = econ(G.me); $('money').textContent = Math.floor(p.money); $('money2').textContent = '+' + q.money.toFixed(1); $('ammo').textContent = Math.floor(p.ammo) + '/' + q.cap; $('ammo2').textContent = '+' + q.ammo.toFixed(1);
  $('power').textContent = Math.round(q.make) + '/' + q.use; $('power2').textContent = q.eff < 1 ? 'мало' : ''; $('pw').classList.toggle('bad', q.eff < 1); $('nk').hidden = !S.rule.nuk || !(p.nuk > 0 || q.nuk > 0); $('nuks').textContent = Math.floor(p.nuk) + (p.nuk < 3 ? ` (${Math.floor(p.nuk % 1 * 100)}%)` : ''); $('ad').textContent = 'ПВО: ' + AD_MODES[p.ad].toLowerCase();
  const cl = mmss(S.t) + (truce() ? `, перемирие ещё ${mmss(S.rule.truce - S.t)}` : ''); if ($('clock').textContent !== cl) $('clock').textContent = cl; $('clock').classList.toggle('calm', truce());
  const w = S.sides.map((s, i) => `<span class="${s.alive ? '' : 'out'} ${i === G.me ? 'me' : ''}" style="--c:${NATIONS[i].c}"><i></i><b>${esc(nm(i))}</b><em>${mine(i, 'city').length}</em></span>`).join(''); if (G.who !== w) $('who').innerHTML = G.who = w;
  const tm = tmId(), n = tm < 0 ? 0 : S.air.filter(a => S.sides[a.s].team !== tm && AIR[a.k].dmg && airSeen(a, tm)).length, nk = tm >= 0 && S.air.some(a => a.k === 'nuke'); $('alarm').hidden = !n && !nk; $('alarm').classList.toggle('nuk', nk); if (n || nk) $('alarm').textContent = nk ? 'Ядерная тревога' : 'Воздушная тревога, целей: ' + n; G.alarm = n;
  Snd.loop(S.paused || G.speed === 0 && G.mode === 'solo' ? [] : S.air.filter(a => tm < 0 || airSeen(a, tm)), (n > 0 || nk) && !S.paused && G.speed > 0 && S.over === null);
  if (G.open) for (const k of list(G.tab)) { const b = $('c-' + k); if (!b) continue; let poor, t = null; if (G.tab === 'tech') { const l = tech(G.me, k), r = p.res && p.res.k === k; poor = !r && (p.res || l > 2 || p.money < 300 * (l + 1)); if (r) b.style.setProperty('--p', (1 - p.res.left / p.res.all) * 100 + '%'); } else if (k === 'town') { const c = townCost(); poor = p.money < c; t = c ? c : 'поселенцы ждут'; } else if (AIR[k]) { const T = AIR[k], c = salvoOf(k), no = !mine(G.me, T.from).length, dry = k === 'nuke' && p.nuk < 1; poor = no || dry || p.money < T.cost * c || p.ammo < T.ammo * c; t = no ? LOCK[T.from] : dry ? 'нет заряда' : T.cost + (T.ammo ? ` + ${T.ammo} сн.` : ''); } else { t = price(G.me, k); poor = p.money < t; } b.classList.toggle('poor', !!poor); if (t !== null) { const e = b.lastElementChild; if (e.textContent !== String(t)) e.textContent = t; } }
  tasks(); tip(); Over.drawMini(tm); waits(); if ($('dnat').open) nations();
}
function waits() {
  const now = performance.now(); const lh = G.log.filter(l => now - l.t < 8000).slice(-5).map(l => `<li class="${l.bad ? 'bad' : ''}">${l.who !== undefined ? `<b style="color:${NATIONS[l.who].c}">${esc(S.sides[l.who].name)}:</b> ` : ''}${esc(l.m)}</li>`).join(''); if (G.logH !== lh) $('log').innerHTML = G.logH = lh;
  if (G.mode === 'net' && G.sess) { const s = G.sess, m = s.want ? 'Синхронизация' + (s.rx ? ` ${Math.round(s.rx.parts.length / s.rx.n * 100)}%` : '…') : s.waiting >= 0 && s.stall > .8 ? `Ждём: ${S.sides[s.waiting].name}` : S.paused ? 'Пауза' : ''; $('wait').hidden = !m; $('wait').textContent = m; } else $('wait').hidden = true;
}
function nations() { const h = '<tr><th>Страна</th><th>Отношения</th><th>Городов</th><th>Суши</th><th>Сбито</th><th>Разрушено</th></tr>' + S.sides.map((p, i) => `<tr class="${p.alive ? '' : 'out'}"><td style="color:${NATIONS[i].c}">${esc(nm(i))}${p.human && p.kind === 'ai' ? ' (ИИ)' : ''}</td><td>${i === G.me ? 'это вы' : !p.alive ? 'выбыла' : foes(i, G.me) ? 'враг' : 'союзник'}</td><td>${mine(i, 'city').length}</td><td>${landOf(i)}%</td><td>${p.stat.down}</td><td>${p.stat.razed}</td></tr>`).join(''); if ($('natt').innerHTML !== h) $('natt').innerHTML = h; }
const logMsg = (m, bad, who) => { G.log.push({ m, bad, who, t: performance.now() }); if (G.log.length > 12) G.log.shift(); };

// ---- касания ----
function tap(px, py, right) {
  const w = Gfx.toWorld(px, py), me = G.me, tm = tmId(); if (S.over !== null || !S.sides[me].alive) return; if (S.phase) { if (inMap(w.x, w.y)) setSpot(w.x, w.y); return; } w.x = clamp(w.x, 1, W - 1); w.y = clamp(w.y, 1, H - 1); const r1 = v => Math.round(v * 10) / 10, z = 6 + Gfx.cam.d / 26;
  if (ui.tool === 'town') { const e = townErr(me, Math.round(w.x), Math.round(w.y)) || (S.sides[me].money < townCost() ? 'Не хватает денег' : null); if (e) return toast(e); send(['c', r1(w.x), r1(w.y)]); click(); return pick(null); }
  if (ui.tool === 'build') { const T = TYPES[ui.kind], e = canBuild(ui.kind, me, w.x, w.y) || (S.sides[me].money < price(me, ui.kind) ? 'Не хватает денег' : null); if (e) return toast(e); send(['b', ui.kind, r1(w.x), r1(w.y)]); if (!T.unit) G.did.build = 1; click(); return; }
  const hit = (f, k = 1) => { let b = null, bd = 1; for (const e of S.ents) if (seenBy(e, tm) && f(e)) { const d = dist(e, w) / (e.t === 'city' ? 15 : z * k); if (d < bd) { bd = d; b = e; } } return b; };
  if (ui.tool === 'air') {
    const k = ui.kind, free = FREE[k] || k === 'nuke', t = FREE[k] ? null : hit(e => foes(e.s, me)); if (!free && !t) { if (DIRECT[k]) toast('Коснитесь вражеской цели'); else if (ui.route.length < 8) ui.route.push(w); return tip(); }
    const A = AIR[k], n = salvoOf(k), p = S.sides[me]; if (!mine(me, A.from).length) return toast(NOBASE[A.from]); if (truce() && k !== 'recon') return toast('Идёт перемирие, пока можно только разведывать'); if (k === 'nuke' && p.nuk < 1) return toast('Нет ядерного заряда: нужен рудник на уране или АЭС'); if (A.reach && !mine(me, A.from).some(b => dist(b, t || w) < A.reach)) return toast('Слишком далеко от пусковой'); if (p.money < A.cost * n) return toast('Не хватает денег'); if (p.ammo < A.ammo * n) return toast('Не хватает боеприпасов');
    send(['l', k, n, ui.route.flatMap(q => [r1(q.x), r1(q.y)]), r1((t || w).x), r1((t || w).y), t ? t.id : 0]); G.did[k === 'recon' ? 'recon' : 'hit'] = 1; ui.route = []; click(); if (k === 'nuke') return pick(null); return tip();
  }
  const us = [...ui.sel].map(byId).filter(e => e && e.s === me && TYPES[e.t].unit), own = right ? null : hit(e => e.s === me && TYPES[e.t].unit, .8);
  if (own) { const now = performance.now(); if (tap.id === own.id && now - tap.t < 380) for (const e of mine(me)) if (TYPES[e.t].unit && dist(e, own) < 45) ui.sel.add(e.id); else; else { if (!keys.has('ShiftLeft')) ui.sel.clear(); ui.sel.add(own.id); } tap.id = own.id; tap.t = now; click(); return tip(); }
  if (us.length === 1 && us[0].t === 'col') { const e = townErr(me, Math.round(w.x), Math.round(w.y)); if (e) return toast(e); send(['c', r1(w.x), r1(w.y), us[0].id]); click(); ui.sel.clear(); return tip(); }
  if (us.length) { send(['g', us.map(e => e.id), r1(w.x), r1(w.y)]); G.did.move = 1; click(); if (innerWidth < 760 && us.length === 1) ui.sel.clear(); return tip(); }
  const e = hit(() => true, .9); ui.sel.clear(); if (e) ui.sel.add(e.id); tip();
}
const cv = $('map'), ptr = new Map(), keys = new Set(); let moved = 0, pinch = 0;
cv.addEventListener('pointerdown', e => {
  Snd.wake(); if (!ui.on) return; if (document.activeElement) document.activeElement.blur(); cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); ui.draw = ui.box = null; moved = 99; return; }
  if (e.button || ui.tool || S.phase || S.over !== null) return; if (e.shiftKey) { ui.box = { x: e.clientX, y: e.clientY, x2: e.clientX, y2: e.clientY }; return; }
  const w = Gfx.toWorld(e.clientX, e.clientY), u = near(mine(G.me).filter(q => TYPES[q.t].unit), w); if (u && dist(u, w) < 4 + Gfx.cam.d / 40) ui.draw = { id: u.id, pts: [{ x: u.x, y: u.y }] };
});
cv.addEventListener('pointermove', e => {
  if (!ui.on) return; const p = ptr.get(e.pointerId); if (ui.tool) ui.mouse = e.pointerType === 'mouse' || p ? Gfx.toWorld(e.clientX, e.clientY) : null; if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (ptr.size === 2) { p.x = e.clientX; p.y = e.clientY; const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / d, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; pan(dx / 2, dy / 2); return; }
  moved += Math.abs(dx) + Math.abs(dy); if (ui.box) { ui.box.x2 = e.clientX; ui.box.y2 = e.clientY; } else if (ui.draw) { const w = Gfx.toWorld(e.clientX, e.clientY); if (dist(ui.draw.pts[ui.draw.pts.length - 1], w) > 5 && ui.draw.pts.length < 60) ui.draw.pts.push({ x: clamp(w.x, 2, W - 2), y: clamp(w.y, 2, H - 2) }); } else if (moved > 7) pan(dx, dy); p.x = e.clientX; p.y = e.clientY;
});
function pan(dx, dy) { const k = Gfx.cam.d * 2 * Math.tan((innerWidth < innerHeight ? 23 : 17) * PI / 180) / innerHeight; Gfx.cam.x -= dx * k; Gfx.cam.y -= dy * k; }
function up(e) {
  if (!ptr.delete(e.pointerId)) return; const d = ui.draw, b = ui.box; ui.draw = ui.box = null; if (e.type === 'pointercancel') return;
  if (b && moved > 7) { ui.sel.clear(); for (const u of mine(G.me)) if (TYPES[u.t].unit) { const q = Gfx.toScreen(u.x, u.y); if (q.x > Math.min(b.x, b.x2) && q.x < Math.max(b.x, b.x2) && q.y > Math.min(b.y, b.y2) && q.y < Math.max(b.y, b.y2)) ui.sel.add(u.id); } return tip(); }
  if (d && d.pts.length > 2) { const u = byId(d.id); if (u) { const l = ui.sel.has(u.id) ? [...ui.sel].map(byId).filter(q => q && TYPES[q.t].unit && q.s === G.me) : mine(G.me).filter(q => TYPES[q.t].unit && dist(q, u) < 13); l.sort((a, b) => (a !== u) - (b !== u)); let p = d.pts.slice(1); while (p.length > 14) p = p.filter((_, i) => i % 2 || i === p.length - 1); send(['m', l.map(q => q.id), p.flatMap(q => [Math.round(q.x), Math.round(q.y)])]); G.did.move = 1; click(); } return; }
  if (moved <= 7 && ptr.size === 0) { if (e.button === 2) { if (ui.tool) pick(null); else tap(e.clientX, e.clientY, true); } else if (e.button === 0) tap(e.clientX, e.clientY); else if (e.button === 1) { const w = Gfx.toWorld(e.clientX, e.clientY); send(['p', w.x, w.y]); } } if (e.pointerType !== 'mouse') ui.mouse = null;
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault()); cv.addEventListener('pointerleave', () => { ui.mouse = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); if (ui.on) zoom(Math.exp(clamp(e.deltaY, -120, 120) * .0016), e.clientX, e.clientY); }, { passive: false });
function zoom(k, x, y) { const c = Gfx.cam, a = Gfx.toWorld(x, y), d = clamp(c.d * k, 38, Gfx.dmax()), f = 1 - d / c.d; c.x += (a.x - c.x) * f; c.y += (a.y - c.y) * f; c.d = d; }
const miniGo = e => { const r = Over.mini.getBoundingClientRect(); Gfx.cam.x = clamp((e.clientX - r.left) / r.width, 0, 1) * W; Gfx.cam.y = clamp((e.clientY - r.top) / r.height, 0, 1) * H; };
Over.mini.addEventListener('pointerdown', e => { Over.mini.setPointerCapture(e.pointerId); miniGo(e); }); Over.mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });
addEventListener('keydown', e => {
  if (!ui.on || e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return; keys.add(e.code); if (e.code === 'Escape') { e.preventDefault(); if (ui.tool || ui.sel.size) { pick(null); ui.sel.clear(); } else openMenu(); } if (e.code === 'Space') { e.preventDefault(); pause(); }
  const n = +e.key; if (S.phase) return; const cl = list(G.tab); if (n && G.open && cl[n - 1]) cardTap(cl[n - 1]); if (e.code === 'KeyQ') { const t = Object.keys(TABS); tabTo(t[(t.indexOf(G.tab) + (G.open ? 1 : 0)) % 5], true); } if (e.code === 'KeyF') selectAll(); if (e.code === 'Enter' && G.mode === 'net') { e.preventDefault(); chatOpen(); }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const pause = () => { if (G.mode === 'net') send(['z']); else setSpeed(G.speed ? 0 : 1); };
function selectAll() { ui.tool = ui.kind = null; ui.sel.clear(); for (const e of mine(G.me)) if (TYPES[e.t].unit && !TYPES[e.t].sea && e.t !== 'col') ui.sel.add(e.id); cards(); }
function cardTap(k) { if (G.tab !== 'tech') return pick(k); const p = S.sides[G.me], l = tech(G.me, k); if (l > 2) return toast('Изучено полностью'); if (p.res) return toast('Уже идёт другое исследование'); if (p.money < 300 * (l + 1)) return toast('Не хватает денег'); send(['t', k]); click(); setTimeout(() => { if (ui.on && G.tab === 'tech') cards(); }, 700); }
function chatOpen() { $('chat').hidden = !$('chat').hidden; if (!$('chat').hidden) $('msg').focus(); }
function openMenu() { if (G.mode === 'solo') { G.was = G.speed || 1; setSpeed(0); } $('mnote').textContent = G.mode === 'net' ? 'Бой по сети продолжается, пока открыто меню.' : 'Бой сохраняется сам.'; $('mgg').hidden = !!S.phase || S.over !== null || !S.sides[G.me].alive; $('dmenu').showModal(); }

// ---- кнопки ----
for (const b of $('speed').children) b.onclick = () => { if (G.mode === 'net') { if ((+b.dataset.n === 0) !== S.paused) send(['z']); } else setSpeed(+b.dataset.n); };
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) { Snd.wake(); click(); tabTo(b.dataset.t); } }; $('who').onclick = () => { nations(); $('dnat').showModal(); };
$('setgo').onclick = () => { const p = ui.spot; if (p && !p.err) { send(['h', p.x, p.y]); Snd.wake(); click(); } }; $('setany').onclick = anySpot; $('taskx').onclick = () => { G.skip = true; store.set('skip', 1); tasks(); };
$('taskgo').onclick = () => { const t = TASKS[G.hint]; if (!t) return; tabTo(t[2], true); const b = $('c-' + t[3]); if (b) { b.scrollIntoView({ block: 'nearest', inline: 'center' }); b.classList.add('ping'); setTimeout(() => b.classList.remove('ping'), 2500); } };
for (const b of $('salvo').querySelectorAll('button')) b.onclick = () => { G.salvo = +b.dataset.n; cards(); };
$('cards').onclick = e => { const b = e.target.closest('.card'); if (b) { Snd.wake(); cardTap(b.dataset.k); } }; $('cancel').onclick = () => { ui.sel.clear(); pick(null); }; $('all').onclick = selectAll;
$('sell').onclick = () => { const i = [...ui.sel][0]; if (i) send(['x', i]); ui.sel.clear(); tip(); }; $('ad').onclick = () => { send(['a', (S.sides[G.me].ad + 1) % 3]); click(); };
$('menu').onclick = openMenu; $('dmenu').addEventListener('close', () => { if (G.mode === 'solo' && G.speed === 0) setSpeed(G.was || 1); }); $('mgg').onclick = () => { $('dmenu').close(); send(['gg']); }; $('mhome').onclick = () => { save(); store.set('net', null); home(); };
$('talk').onclick = chatOpen; $('chat').onsubmit = e => { e.preventDefault(); const t = $('msg').value.trim(); if (t && G.sess) { G.sess.say(t); logMsg(t, 0, G.me); } $('msg').value = ''; $('chat').hidden = true; };
const SP = [{ name: 'Вы', tok: 'me' }]; let SO = null; const soNote = c => { const e = cfgErr(c, SP); $('snote').textContent = e || (c.size === 'xl' && c.bots.length > 5 ? 'Большой мир: слабому телефону будет тяжело.' : 'Дальше выберете место для столицы.'); $('go').disabled = !!e; };
$('solo').onclick = () => { Snd.wake(); if (!SO) SO = new Setup($('opts'), { people: () => SP, edit: () => true, change: c => { store.set('solo4', c); soNote(c); } }); const c = cleanCfg(store.get('solo4', { ...CFG0 })); c.seed = Math.random() * 1e6 | 0; SO.show(c); soNote(c); $('dsolo').showModal(); };
$('go').onclick = () => { $('dsolo').close(); solo(); }; $('cont').onclick = () => { Snd.wake(); const n = store.get('net'); if (n && Date.now() - n.at < 9e5) return rejoin(n); const s = saved(); if (!s || !resume(s)) toast('Сохранение не открылось'); };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
const cogOpen = () => { $('sopts').innerHTML = optHtml(['px', 'high'], set, 'c'); $('vol').value = set.vol; $('dcog').showModal(); }; $('cog').onclick = $('mcog').onclick = cogOpen; $('sopts').onchange = () => { Object.assign(set, optRead($('sopts'), ['px', 'high'])); G.auto = false; store.set('set', set); Gfx.set({ px: set.px, high: !!set.high }); }; $('vol').oninput = () => { Snd.wake(); Snd.vol = set.vol = +$('vol').value; store.set('set', set); };
$('book').onclick = $('mbook').onclick = () => { if (!$('sheet').innerHTML) $('sheet').innerHTML = [...['eco', 'def', 'army', 'air'].flatMap(t => LISTS[t]).filter(k => k !== 'town').map(k => AIR[k] ? [k, AIR[k], 'a'] : [k, TYPES[k], TYPES[k].unit ? 'u' : ''])].map(([k, T, c]) => `<li class="${c}"><img alt="" src="${pics[k]}"><b>${T.n}</b><p>${T.d}</p></li>`).join(''); $('album').showModal(); };
$('watch').onclick = () => { $('end').hidden = true; }; $('tohome').onclick = () => { store.set('net', null); home(); }; $('again').onclick = () => { if (G.mode === 'net') return backToRoom(); begin('solo', { ...G.last, seed: Math.random() * 1e6 | 0 }, 0); };
function finish() {
  G.ended = true; store.set('net', null); save(); const win = S.over === S.sides[G.me].team; $('endt').textContent = win ? 'Мир ваш' : 'Страна пала'; $('again').textContent = G.mode === 'net' ? 'В комнату' : 'Ещё раз';
  $('endp').innerHTML = `<tr><th>${Math.floor(S.t / 60)} мин ${Math.floor(S.t % 60)} с</th><th>Пусков</th><th>Сбито</th><th>Разрушено</th><th>Потеряно</th></tr>` + S.sides.map((p, i) => `<tr><td style="color:${NATIONS[i].c}">${esc(nm(i))}</td><td>${p.stat.sent}</td><td>${p.stat.down}</td><td>${p.stat.razed}</td><td>${p.stat.lost}</td></tr>`).join(''); $('end').hidden = false; Snd.play({ k: win ? 'capture' : 'boom', r: 14 });
}

// ---- такт и кадр ----
function flush() {
  const tm = tmId(); for (const e of EV) {
    if (e.k === 'say') { if (e.s === G.me && G.mode !== 'demo') logMsg(e.m, e.bad); } else if (e.k === 'err') toast(e.m); else if (e.k === 'ping') { if (G.mode !== 'demo' && !foes(e.s, G.me)) { Over.ping(e.x, e.y, e.s); Snd.play(e); } }
    else if (e.k === 'out') logMsg(e.s === G.me ? 'Ваша страна выбывает' : `${nm(e.s)} выбывает`, e.s === G.me); else if (e.k === 'left') logMsg(`${S.sides[e.s].name} отключился, страной управляет ИИ`, 1); else if (e.k === 'back') logMsg(`${S.sides[e.s].name} снова в строю`);
    else if (e.k === 'tech') { if (e.s === G.me && G.mode !== 'demo') { Snd.play({ k: 'tech' }); if (G.tab === 'tech') cards(); } } else if (e.k === 'over') continue; else if (e.k === 'begin') { Gfx.event(e, tm); if (ui.on) { look(); logMsg('Страна основана. Растите и осваивайте острова.'); } Snd.play({ k: 'capture' }); } else if (e.k === 'home') { if (e.s === G.me) { ui.spot = null; click(); } if (ui.on) settleInfo(); } else if (Gfx.event(e, tm)) { if (G.mode !== 'demo') Snd.play(e); }
  } EV = [];
}
let lastPump = performance.now();
function pump() {
  const now = performance.now(), dt = Math.min(3, (now - lastPump) / 1000); lastPump = now; if (!S && !(G.sess && G.sess.want)) return;
  if (G.sess) { G.sess.pump(dt); if (!S) return; if (G.sess.lost && !G.gone) { G.gone = 1; toast('Связь с комнатой потеряна', 6); } }
  else { if (document.hidden) return; const sp = G.mode === 'demo' ? 1 : G.speed; G.acc = Math.min(G.acc + dt * sp, .5); while (G.acc >= TICK && (G.speed || G.mode === 'demo')) { G.acc -= TICK; const p = G.pend; G.pend = []; step(p); }
    if (!G.speed && G.mode === 'solo' && G.pend.length) { S.paused = true; const p = G.pend; G.pend = []; step(p); S.paused = false; } }
  if (EV.length) flush(); if (ui.on && S.over !== null && !G.ended) finish(); if (G.mode === 'demo' && (S.over !== null || S.t > 620)) demo();
}
// таймер в отдельном потоке: вкладка в фоне не должна останавливать бой у друзей
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)']))); w.onmessage = pump; w.onerror = () => setInterval(pump, 25); } catch { setInterval(pump, 25); }
let lastF = performance.now(), hudT = 0, slow = 0, fast = 0, heavy = 0, skipN = false, skipDt = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - lastF) / 1000, dt = Math.min(.1, raw); lastF = now; if (!S) return; const c = Gfx.cam;
  if (ui.on) { const v = c.d * dt * .8, k = (a, b) => keys.has(a) || keys.has(b); if (k('KeyA', 'ArrowLeft')) c.x -= v; if (k('KeyD', 'ArrowRight')) c.x += v; if (k('KeyW', 'ArrowUp')) c.y -= v; if (k('KeyS', 'ArrowDown')) c.y += v; }
  else { demo.at = (demo.at || 0) - dt; if (demo.at <= 0) { demo.at = 16; const a = S.air.find(q => AIR[q.k].dmg && q.path.length) , t = a ? a.path[a.path.length - 1] : near(mine(0, 'city'), { x: W / 2, y: H / 2 }); if (t) { c.x = t.x; c.y = t.y + 14; c.d = 74 + Math.random() * 12; } } if (!matchMedia('(prefers-reduced-motion:reduce)').matches) { c.x += dt * 1.1; } }
  const live = G.mode === 'demo' || G.mode === 'net' ? !S.paused : G.speed > 0, al = clamp((G.sess ? G.sess.acc : G.acc) / TICK, 0, 1);
  // вся огромная карта на экране: на слабой машине рисуем через кадр
  skipDt += dt; if (heavy > 12 && c.d > 400 && !(skipN = !skipN)) return; const t0 = performance.now(); Gfx.frame(live ? skipDt * (G.mode === 'solo' ? Math.min(G.speed, 2) : 1) : .0001, live ? al : 1, tmId()); heavy += (performance.now() - t0 - heavy) * .1; skipDt = 0; Over.draw(ui, G.me, tmId(), dt);
  if ((hudT -= dt) < 0) { hudT = .15; hud(); } if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true; if (G.mode === 'solo' && (G.saveT += dt) > 15) { G.saveT = 0; save(); }
  // слабое устройство: сами снижаем качество
  if (G.auto && !document.hidden) { if (raw > .042) slow += raw; else fast += raw; if (slow + fast > 5) { if (slow > fast * 1.5) { if (Gfx.opt.high) Gfx.set({ high: false }); else if (Gfx.opt.px < 3) Gfx.set({ px: Gfx.opt.px + 1 }); else G.auto = false; } slow = fast = 0; } }
}
addEventListener('resize', () => { Gfx.resize(); Over.resize(); bar(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
