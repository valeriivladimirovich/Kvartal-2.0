'use strict';
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ns-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { v === null ? localStorage.removeItem('ns-' + k) : localStorage.setItem('ns-' + k, JSON.stringify(v)); } catch { /* хранилище недоступно */ } } };
const phone = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
const set = Object.assign({ px: 2, high: phone ? 0 : 1, vol: .7 }, store.get('set', {}));
// mode: demo — бой на заставке, solo — против ИИ, net — по сети
const G = { mode: 'demo', me: 0, speed: 1, acc: 0, pend: [], sess: null, tab: 'air', salvo: 3, last: null, ended: false, hint: 0, did: {}, log: [], alarm: 0, saveT: 0 };
const ui = { on: false, tool: null, kind: null, route: [], sel: new Set(), draw: null, box: null, mouse: null };
const LISTS = { air: Object.keys(AIR).filter(k => AIR[k].from), build: Object.keys(TYPES).filter(k => TYPES[k].cost && !TYPES[k].unit), army: ['inf', 'tank', 'art', 'ship'], tech: Object.keys(TECH) };
let pics = {}, toastT = 0;
const tmId = () => G.mode === 'demo' || S.over !== null || !S.sides[G.me].alive ? -1 : S.sides[G.me].team;
const send = c => { if (G.mode === 'net') { if (!G.sess.cmd(c)) toast('Подождите секунду'); } else G.pend.push([G.me, c, true]); };
const click = () => Snd.play({ k: 'click' });
function toast(m, t = 2.4) { $('toast').textContent = m; $('toast').hidden = false; toastT = t; }

// ---- наборы кнопок-переключателей ----
const OPT = {
  map: ['Карта', [['cont', 'Материк'], ['strait', 'Пролив'], ['isles', 'Острова']], 'cont'], ai: ['Противники', [[1, '1'], [2, '2'], [3, '3']], 1], k: ['Сила ИИ', [[.65, 'Новичок'], [1, 'Ровня'], [1.35, 'Ветеран'], [1.7, 'Кошмар']], .65], mode: ['Стороны', [['ffa', 'Каждый за себя'], ['teams', 'Двое на двое']], 'ffa'],
  rmode: ['Стороны', [['coop', 'Все против ИИ'], ['ffa', 'Каждый за себя'], ['teams', 'Двое на двое']], 'ffa'], rai: ['Добавить ИИ', [[0, 'Без ИИ'], [1, '1'], [2, '2'], [3, '3']], 0],
  px: ['Картинка', [[1, 'Чёткая'], [2, 'Пиксель'], [3, 'Крупный пиксель']], 2], high: ['Качество', [[1, 'Высокое'], [0, 'Экономное']], 1],
};
const optHtml = (l, v, pre) => l.map(k => `<fieldset data-k="${k}"><legend>${OPT[k][0]}</legend>${OPT[k][1].map(([x, n]) => `<label><input type="radio" id="${pre}${k}-${String(x).replace('.', '_')}" name="${pre}${k}" value="${x}" ${v[k] === x ? 'checked' : ''}><span>${n}</span></label>`).join('')}</fieldset>`).join('');
const optRead = (el, l) => Object.fromEntries(l.map(k => { const i = el.querySelector(`[data-k=${k}] input:checked`); return [k, i ? OPT[k][1].find(([x]) => String(x) === i.value)[0] : OPT[k][2]]; }));

// ---- запуск боя ----
function begin(mode, cfg, me) {
  G.mode = mode; G.me = me; G.acc = 0; G.pend = []; G.ended = false; G.log = []; G.alarm = 0; G.hint = 0; G.did = {}; G.last = cfg || G.last; if (cfg) newGame(cfg); enter();
}
function enter() {
  EV = []; Gfx.newWorld(); ui.sel.clear(); ui.tool = ui.kind = null; ui.route = []; ui.draw = ui.box = ui.mouse = null; ui.on = G.mode !== 'demo'; $('end').hidden = true; $('wait').hidden = true; $('alarm').hidden = true;
  document.body.className = ui.on ? 'play' : 'home'; $('talk').hidden = G.mode !== 'net'; $('chat').hidden = true; for (const b of $('speed').children) b.hidden = G.mode === 'net' && +b.dataset.n > 1; if (ui.on) { setSpeed(1); tabTo('air'); bar(); }
  const c = mine(G.me, 'city'), k = c.find(e => e.cap) || c[0]; Gfx.cam.shake = 0; if (ui.on && k) { Gfx.cam.x = k.x; Gfx.cam.y = k.y + 6; Gfx.cam.d = innerWidth < innerHeight ? 72 : 84; }
}
function solo() { const o = optRead($('opts'), ['map', 'ai', 'mode', 'k']); store.set('solo', o); const n = o.mode === 'teams' ? 3 : o.ai; begin('solo', { seed: Math.random() * 1e6 | 0, map: o.map, sides: makeSides([{ name: 'Вы', tok: '' }], { mode: o.mode, ai: n, k: o.k }) }, 0); }
function demo() { const n = Math.random() < .5 ? 2 : 4; begin('demo', { seed: [4207, 118, 977, 31][Math.random() * 4 | 0], map: 'cont', sides: Array.from({ length: n }, (_, i) => ({ name: '', kind: 'ai', team: i, k: 1.3 })) }, 0); S.t = 128; for (const p of S.sides) { p.money = 2600; p.strike = 1 + Math.random() * 6; } demo.at = 0; }
function home() { if (G.sess) { G.sess.close(); G.sess = null; } Snd.quiet(); document.querySelectorAll('dialog[open]').forEach(d => d.close()); demo(); const s = store.get('save'), n = store.get('net'); $('cont').hidden = !(s && s.S && s.S.v === 3) && !(n && Date.now() - n.at < 9e5); $('cont').textContent = n && Date.now() - n.at < 9e5 ? 'Вернуться в бой' : 'Продолжить'; }
function save() { if (G.mode !== 'solo') return; store.set('save', S.over !== null ? null : { S }); }
function resume(s) { try { if (s.v !== 3) throw 0; buildMap(s.seed, s.map); S = s; begin('solo', null, 0); return true; } catch { store.set('save', null); return false; } }
function setSpeed(n) { G.speed = n; for (const b of $('speed').children) b.setAttribute('aria-pressed', +b.dataset.n === n); }

// ---- нижняя панель ----
function tabTo(t) { G.tab = t; pick(null); }
function pick(k) {
  ui.route = []; ui.mouse = null; const same = ui.kind === k; ui.tool = ui.kind = null; if (k && !same) { ui.kind = k; ui.tool = G.tab === 'air' ? 'air' : 'build'; ui.sel.clear(); }
  cards();
}
function cards() {
  const p = S.sides[G.me]; for (const b of $('tabs').children) b.setAttribute('aria-pressed', b.dataset.t === G.tab);
  $('cards').innerHTML = LISTS[G.tab].map(k => { if (G.tab === 'tech') { const l = tech(G.me, k), r = p.res && p.res.k === k; return `<button class="card tech" id="c-${k}" data-k="${k}"><b>${TECH[k].n}</b><small>${TECH[k].d}</small><span class="pips">${[0, 1, 2].map(i => `<i class="${i < l ? 'on' : r && i === l ? 'run' : ''}"></i>`).join('')}</span><span class="cost">${l > 2 ? 'Изучено' : r ? 'Идёт' : 300 * (l + 1)}</span></button>`; }
    const T = TYPES[k] || AIR[k], a = AIR[k]; return `<button class="card" id="c-${k}" data-k="${k}" aria-pressed="${ui.kind === k}" title="${T.d}"><img alt="" src="${pics[k]}"><b>${T.n}</b><span class="cost">${T.cost}${a && a.ammo ? ` + ${a.ammo} бп` : ''}</span></button>`; }).join('');
  $('salvo').hidden = G.tab !== 'air'; $('all').hidden = G.tab !== 'army'; $('ad').hidden = G.tab === 'army' || G.tab === 'tech'; for (const b of $('salvo').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.n === G.salvo); hud(); bar();
}
const bar = () => document.body.style.setProperty('--bar', $('bot').offsetHeight + 'px');
const salvoOf = k => k === 'recon' ? 1 : k === 'bomber' || k === 'fighter' ? Math.min(3, G.salvo) : k === 'ball' ? Math.min(3, G.salvo) : G.salvo;
const HINTS = [
  [() => G.did.recon, 'Начните с разведки: выберите разведчика и коснитесь вражеской земли.'], [() => G.did.hit, 'Выберите ударный дрон. Касания по земле ставят точки маршрута, касание цели запускает залп.'],
  [() => G.did.move, 'Коснитесь своей части и укажите, куда идти. Или проведите от неё стрелку.'], [() => G.did.build, 'Враг тоже бьёт. Во вкладке «Строить» прикройте электростанцию ЗРК.'], [() => S.sides[G.me].res || Object.keys(S.sides[G.me].tech).length, 'Накопились деньги? Вкладка «Наука» усиливает страну навсегда.'],
];
function tip() {
  let m = ''; const p = S.sides[G.me]; ui.sel.forEach(i => { if (!byId(i)) ui.sel.delete(i); }); const l = [...ui.sel].map(byId), one = l.length === 1 ? l[0] : null; let sell = '';
  if (!p.alive) m = 'Ваша страна выбыла. Можно досмотреть бой.';
  else if (ui.tool === 'air') m = ui.kind === 'recon' ? 'Коснитесь места, куда лететь.' : ui.kind === 'fighter' ? 'Коснитесь места патруля.' : ui.kind === 'ball' ? AIR.ball.d + ' Коснитесь цели.' : ui.route.length ? `Точек маршрута: ${ui.route.length}. Теперь цель.` : AIR[ui.kind].d + ' Коснитесь цели или сначала проложите маршрут.';
  else if (ui.tool === 'build') m = TYPES[ui.kind].d;
  else if (one) { const T = TYPES[one.t]; m = `${one.t === 'city' ? cityName(one) + (one.cap ? ', столица' : '') : T.n}: ${Math.ceil(one.hp)} из ${maxHp(one)}. ${T.unit && one.s === G.me ? 'Укажите, куда идти.' : T.d}`; if (one.s === G.me && T.cost) sell = `Снести: +${Math.round(T.cost * .4 * one.hp / maxHp(one))}`; }
  else if (l.length) m = `Выбрано частей: ${l.length}. Укажите, куда идти.`; else { while (G.hint < HINTS.length && HINTS[G.hint][0]()) G.hint++; m = G.hint < HINTS.length ? HINTS[G.hint][1] : 'Уничтожьте или займите все города врага.'; }
  if ($('tip').textContent !== m) { $('tip').textContent = m; bar(); } $('cancel').hidden = !ui.tool && !ui.sel.size; $('sell').hidden = !sell; if (sell) $('sell').textContent = sell;
}
function hud() {
  if (!ui.on || !S) return; const p = S.sides[G.me], q = econ(G.me); $('money').textContent = Math.floor(p.money); $('money2').textContent = '+' + q.money.toFixed(1); $('ammo').textContent = Math.floor(p.ammo) + '/' + q.cap; $('ammo2').textContent = '+' + q.ammo.toFixed(1);
  $('power').textContent = Math.round(q.make) + '/' + q.use; $('power2').textContent = q.eff < 1 ? 'не хватает' : ''; $('pw').classList.toggle('bad', q.eff < 1); $('ad').textContent = 'ПВО: ' + AD_MODES[p.ad].toLowerCase();
  const w = S.sides.map((s, i) => `<li class="${s.alive ? '' : 'out'} ${i === G.me ? 'me' : ''}" style="--c:${NATIONS[i].c}"><i></i>${esc(i === G.me && G.mode === 'solo' ? NATIONS[i].n : s.human ? s.name : NATIONS[i].n)}${s.human && s.kind === 'ai' ? ' (ИИ)' : ''} ${mine(i, 'city').length}</li>`).join(''); if (G.who !== w) $('who').innerHTML = G.who = w;
  const tm = tmId(), n = tm < 0 ? 0 : S.air.filter(a => S.sides[a.s].team !== tm && AIR[a.k].dmg && airSeen(a, tm)).length; $('alarm').hidden = !n; if (n) $('alarm').textContent = 'Воздушная тревога, целей: ' + n; G.alarm = n;
  Snd.loop(S.paused || G.speed === 0 && G.mode === 'solo' ? [] : S.air.filter(a => tm < 0 || airSeen(a, tm)), n > 0 && !S.paused && G.speed > 0 && S.over === null);
  for (const k of LISTS[G.tab]) { const b = $('c-' + k); if (!b) continue; let poor; if (G.tab === 'tech') { const l = tech(G.me, k), r = p.res && p.res.k === k; poor = !r && (p.res || l > 2 || p.money < 300 * (l + 1)); if (r) b.style.setProperty('--p', (1 - p.res.left / p.res.all) * 100 + '%'); } else { const T = TYPES[k] || AIR[k], c = G.tab === 'air' ? salvoOf(k) : 1; poor = p.money < T.cost * c || AIR[k] && (p.ammo < T.ammo * c || !mine(G.me, T.from).length); } b.classList.toggle('poor', !!poor); }
  const now = performance.now(); const lh = G.log.filter(l => now - l.t < 8000).slice(-5).map(l => `<li class="${l.bad ? 'bad' : ''}">${l.who !== undefined ? `<b style="color:${NATIONS[l.who].c}">${esc(S.sides[l.who].name)}:</b> ` : ''}${esc(l.m)}</li>`).join(''); if (G.logH !== lh) $('log').innerHTML = G.logH = lh; tip(); Over.drawMini(tm);
  if (G.mode === 'net') { const s = G.sess, m = s.want ? 'Синхронизация' + (s.rx ? ` ${Math.round(s.rx.parts.length / s.rx.n * 100)}%` : '…') : s.waiting >= 0 && s.stall > .8 ? `Ждём: ${S.sides[s.waiting].name}` : S.paused ? 'Пауза' : ''; $('wait').hidden = !m; $('wait').textContent = m; } else $('wait').hidden = true;
}
const logMsg = (m, bad, who) => { G.log.push({ m, bad, who, t: performance.now() }); if (G.log.length > 12) G.log.shift(); };

// ---- касания ----
function tap(px, py, right) {
  const w = Gfx.toWorld(px, py), me = G.me, tm = tmId(); if (S.over !== null || !S.sides[me].alive) return; w.x = clamp(w.x, 1, W - 1); w.y = clamp(w.y, 1, H - 1); const r1 = v => Math.round(v * 10) / 10, z = 6 + Gfx.cam.d / 26;
  if (ui.tool === 'build') { const T = TYPES[ui.kind], e = canBuild(ui.kind, me, w.x, w.y) || (S.sides[me].money < T.cost ? 'Не хватает денег' : null); if (e) return toast(e); send(['b', ui.kind, r1(w.x), r1(w.y)]); if (!T.unit) G.did.build = 1; click(); return; }
  const hit = (f, k = 1) => { let b = null, bd = 1; for (const e of S.ents) if (seenBy(e, tm) && f(e)) { const d = dist(e, w) / (e.t === 'city' ? 15 : z * k); if (d < bd) { bd = d; b = e; } } return b; };
  if (ui.tool === 'air') {
    const k = ui.kind, free = k === 'recon' || k === 'fighter', t = free ? null : hit(e => foes(e.s, me)); if (!free && !t) { if (k === 'ball') toast('Баллистике нужна цель'); else if (ui.route.length < 8) ui.route.push(w); return tip(); }
    const A = AIR[k], n = salvoOf(k), p = S.sides[me]; if (!mine(me, A.from).length) return toast(A.from === 'pad' ? 'Нужна пусковая' : 'Нужен аэродром'); if (p.money < A.cost * n) return toast('Не хватает денег'); if (p.ammo < A.ammo * n) return toast('Не хватает боеприпасов');
    send(['l', k, n, ui.route.flatMap(q => [r1(q.x), r1(q.y)]), r1((t || w).x), r1((t || w).y), t ? t.id : 0]); G.did[k === 'recon' ? 'recon' : 'hit'] = 1; ui.route = []; click(); return tip();
  }
  const us = [...ui.sel].map(byId).filter(e => e && e.s === me && TYPES[e.t].unit), own = right ? null : hit(e => e.s === me && TYPES[e.t].unit, .8);
  if (own) { const now = performance.now(); if (tap.id === own.id && now - tap.t < 380) for (const e of mine(me)) if (TYPES[e.t].unit && dist(e, own) < 45) ui.sel.add(e.id); else; else { if (!keys.has('ShiftLeft')) ui.sel.clear(); ui.sel.add(own.id); } tap.id = own.id; tap.t = now; click(); return tip(); }
  if (us.length) { send(['g', us.map(e => e.id), r1(w.x), r1(w.y)]); G.did.move = 1; click(); if (innerWidth < 760 && us.length === 1) ui.sel.clear(); return tip(); }
  const e = hit(() => true, .9); ui.sel.clear(); if (e) ui.sel.add(e.id); tip();
}
const cv = $('map'), ptr = new Map(), keys = new Set(); let moved = 0, pinch = 0;
cv.addEventListener('pointerdown', e => {
  Snd.wake(); if (!ui.on) return; if (document.activeElement) document.activeElement.blur(); cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); ui.draw = ui.box = null; moved = 99; return; }
  if (e.button || ui.tool || S.over !== null) return; if (e.shiftKey) { ui.box = { x: e.clientX, y: e.clientY, x2: e.clientX, y2: e.clientY }; return; }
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
function zoom(k, x, y) { const c = Gfx.cam, a = Gfx.toWorld(x, y), d = clamp(c.d * k, 38, 330), f = 1 - d / c.d; c.x += (a.x - c.x) * f; c.y += (a.y - c.y) * f; c.d = d; }
const miniGo = e => { const r = Over.mini.getBoundingClientRect(); Gfx.cam.x = clamp((e.clientX - r.left) / r.width, 0, 1) * W; Gfx.cam.y = clamp((e.clientY - r.top) / r.height, 0, 1) * H; };
Over.mini.addEventListener('pointerdown', e => { Over.mini.setPointerCapture(e.pointerId); miniGo(e); }); Over.mini.addEventListener('pointermove', e => { if (e.buttons) miniGo(e); });
addEventListener('keydown', e => {
  if (!ui.on || e.target.tagName === 'INPUT' || document.querySelector('dialog[open]')) return; keys.add(e.code); if (e.code === 'Escape') { e.preventDefault(); if (ui.tool || ui.sel.size) { pick(null); ui.sel.clear(); } else openMenu(); } if (e.code === 'Space') { e.preventDefault(); pause(); }
  const n = +e.key; if (n && LISTS[G.tab][n - 1]) cardTap(LISTS[G.tab][n - 1]); if (e.code === 'KeyQ') { const t = Object.keys(LISTS); tabTo(t[(t.indexOf(G.tab) + 1) % 4]); } if (e.code === 'KeyF') selectAll(); if (e.code === 'Enter' && G.mode === 'net') { e.preventDefault(); chatOpen(); }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
const pause = () => { if (G.mode === 'net') send(['z']); else setSpeed(G.speed ? 0 : 1); };
function selectAll() { ui.tool = ui.kind = null; ui.sel.clear(); for (const e of mine(G.me)) if (TYPES[e.t].unit && !TYPES[e.t].sea) ui.sel.add(e.id); if (G.tab !== 'army') G.tab = 'army'; cards(); }
function cardTap(k) { if (G.tab !== 'tech') return pick(k); const p = S.sides[G.me], l = tech(G.me, k); if (l > 2) return toast('Изучено полностью'); if (p.res) return toast('Уже идёт другое исследование'); if (p.money < 300 * (l + 1)) return toast('Не хватает денег'); send(['t', k]); click(); setTimeout(() => { if (ui.on && G.tab === 'tech') cards(); }, 700); }
function chatOpen() { $('chat').hidden = !$('chat').hidden; if (!$('chat').hidden) $('msg').focus(); }
function openMenu() { if (G.mode === 'solo') { G.was = G.speed; setSpeed(0); } $('mnote').textContent = G.mode === 'net' ? 'Бой по сети продолжается, пока открыто меню.' : 'Бой сохраняется сам.'; $('mgg').hidden = S.over !== null || !S.sides[G.me].alive; $('dmenu').showModal(); }

// ---- кнопки ----
for (const b of $('speed').children) b.onclick = () => { if (G.mode === 'net') { if ((+b.dataset.n === 0) !== S.paused) send(['z']); } else setSpeed(+b.dataset.n); };
for (const b of $('tabs').children) b.onclick = () => tabTo(b.dataset.t); for (const b of $('salvo').querySelectorAll('button')) b.onclick = () => { G.salvo = +b.dataset.n; cards(); };
$('cards').onclick = e => { const b = e.target.closest('.card'); if (b) { Snd.wake(); cardTap(b.dataset.k); } }; $('cancel').onclick = () => { ui.sel.clear(); pick(null); }; $('all').onclick = selectAll;
$('sell').onclick = () => { const i = [...ui.sel][0]; if (i) send(['x', i]); ui.sel.clear(); tip(); }; $('ad').onclick = () => { send(['a', (S.sides[G.me].ad + 1) % 3]); click(); };
$('menu').onclick = openMenu; $('dmenu').addEventListener('close', () => { if (G.mode === 'solo' && G.speed === 0) setSpeed(G.was || 1); }); $('mgg').onclick = () => { $('dmenu').close(); send(['gg']); }; $('mhome').onclick = () => { save(); store.set('net', null); home(); };
$('talk').onclick = chatOpen; $('chat').onsubmit = e => { e.preventDefault(); const t = $('msg').value.trim(); if (t && G.sess) { G.sess.say(t); logMsg(t, 0, G.me); } $('msg').value = ''; $('chat').hidden = true; };
$('solo').onclick = () => { Snd.wake(); const o = Object.assign({ map: 'cont', ai: 1, mode: 'ffa', k: .65 }, store.get('solo', {})); $('opts').innerHTML = optHtml(['map', 'ai', 'mode', 'k'], o, 's'); solOpts(); $('dsolo').showModal(); }; const solOpts = () => { const q = $('opts').querySelector('[data-k=ai]'); if (q) q.disabled = optRead($('opts'), ['mode']).mode === 'teams'; }; $('opts').onchange = solOpts;
$('go').onclick = () => { $('dsolo').close(); solo(); }; $('cont').onclick = () => { Snd.wake(); const n = store.get('net'); if (n && Date.now() - n.at < 9e5) return rejoin(n); const s = store.get('save'); if (!s || !resume(s.S)) toast('Сохранение не открылось'); };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
const cogOpen = () => { $('sopts').innerHTML = optHtml(['px', 'high'], set, 'c'); $('vol').value = set.vol; $('dcog').showModal(); }; $('cog').onclick = $('mcog').onclick = cogOpen; $('sopts').onchange = () => { Object.assign(set, optRead($('sopts'), ['px', 'high'])); G.auto = false; store.set('set', set); Gfx.set({ px: set.px, high: !!set.high }); }; $('vol').oninput = () => { Snd.wake(); Snd.vol = set.vol = +$('vol').value; store.set('set', set); };
$('book').onclick = $('mbook').onclick = () => { if (!$('sheet').innerHTML) $('sheet').innerHTML = [...LISTS.air.map(k => [k, AIR[k], 'a']), ...LISTS.build.map(k => [k, TYPES[k], '']), ...LISTS.army.map(k => [k, TYPES[k], 'u'])].map(([k, T, c]) => `<li class="${c}"><img alt="" src="${pics[k]}"><b>${T.n}</b><p>${T.d}</p></li>`).join(''); $('album').showModal(); };
$('watch').onclick = () => { $('end').hidden = true; }; $('tohome').onclick = () => { store.set('net', null); home(); }; $('again').onclick = () => { if (G.mode === 'net') return backToRoom(); begin('solo', { ...G.last, seed: Math.random() * 1e6 | 0 }, 0); };
function finish() {
  G.ended = true; store.set('net', null); save(); const win = S.over === S.sides[G.me].team; $('endt').textContent = win ? 'Небо ваше' : 'Свет погас'; $('again').textContent = G.mode === 'net' ? 'В комнату' : 'Ещё раз';
  $('endp').innerHTML = `<tr><th>${Math.floor(S.t / 60)} мин ${Math.floor(S.t % 60)} с</th><th>Пусков</th><th>Сбито</th><th>Разрушено</th><th>Потеряно</th></tr>` + S.sides.map((p, i) => `<tr><td style="color:${NATIONS[i].c}">${esc(p.human && G.mode === 'net' ? p.name : NATIONS[i].n)}</td><td>${p.stat.sent}</td><td>${p.stat.down}</td><td>${p.stat.razed}</td><td>${p.stat.lost}</td></tr>`).join(''); $('end').hidden = false; Snd.play({ k: win ? 'capture' : 'boom', r: 14 });
}

// ---- такт и кадр ----
function flush() {
  const tm = tmId(); for (const e of EV) {
    if (e.k === 'say') { if (e.s === G.me && G.mode !== 'demo') logMsg(e.m, e.bad); } else if (e.k === 'err') toast(e.m); else if (e.k === 'ping') { if (G.mode !== 'demo' && !foes(e.s, G.me)) { Over.ping(e.x, e.y, e.s); Snd.play(e); } }
    else if (e.k === 'out') logMsg(e.s === G.me ? 'Ваша страна выбывает' : `${S.sides[e.s].human ? S.sides[e.s].name : NATIONS[e.s].n} выбывает`, e.s === G.me); else if (e.k === 'left') logMsg(`${S.sides[e.s].name} отключился, страной управляет ИИ`, 1); else if (e.k === 'back') logMsg(`${S.sides[e.s].name} снова в строю`);
    else if (e.k === 'tech') { if (e.s === G.me && G.mode !== 'demo') { Snd.play({ k: 'tech' }); if (G.tab === 'tech') cards(); } } else if (e.k === 'over') continue; else if (Gfx.event(e, tm)) { if (G.mode !== 'demo') Snd.play(e); }
  } EV = [];
}
let lastPump = performance.now();
function pump() {
  const now = performance.now(), dt = Math.min(3, (now - lastPump) / 1000); lastPump = now; if (!S && !(G.sess && G.sess.want)) return;
  if (G.sess) { G.sess.pump(dt); if (!S) return; if (G.sess.lost && !G.gone) { G.gone = 1; toast('Связь с комнатой потеряна', 6); } }
  else { if (document.hidden) return; const sp = G.mode === 'demo' ? 1 : G.speed; G.acc = Math.min(G.acc + dt * sp, .5); while (G.acc >= TICK && (G.speed || G.mode === 'demo')) { G.acc -= TICK; const p = G.pend; G.pend = []; step(p); }
    if (!G.speed && G.mode === 'solo' && G.pend.length) { S.paused = true; const p = G.pend; G.pend = []; step(p); S.paused = false; } }
  if (EV.length) flush(); if (ui.on && S.over !== null && !G.ended) finish(); if (G.mode === 'demo' && (S.over !== null || S.t > 520)) demo();
}
// таймер в отдельном потоке: вкладка в фоне не должна останавливать бой у друзей
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)']))); w.onmessage = pump; w.onerror = () => setInterval(pump, 25); } catch { setInterval(pump, 25); }
let lastF = performance.now(), hudT = 0, slow = 0, fast = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - lastF) / 1000, dt = Math.min(.1, raw); lastF = now; if (!S) return; const c = Gfx.cam;
  if (ui.on) { const v = c.d * dt * .8, k = (a, b) => keys.has(a) || keys.has(b); if (k('KeyA', 'ArrowLeft')) c.x -= v; if (k('KeyD', 'ArrowRight')) c.x += v; if (k('KeyW', 'ArrowUp')) c.y -= v; if (k('KeyS', 'ArrowDown')) c.y += v; }
  else { demo.at = (demo.at || 0) - dt; if (demo.at <= 0) { demo.at = 16; const a = S.air.find(q => AIR[q.k].dmg && q.path.length) , t = a ? a.path[a.path.length - 1] : near(mine(0, 'city'), { x: W / 2, y: H / 2 }); if (t) { c.x = t.x; c.y = t.y + 14; c.d = 74 + Math.random() * 12; } } if (!matchMedia('(prefers-reduced-motion:reduce)').matches) { c.x += dt * 1.1; } }
  const live = G.mode === 'demo' || G.mode === 'net' ? !S.paused : G.speed > 0, al = clamp((G.sess ? G.sess.acc : G.acc) / TICK, 0, 1); Gfx.frame(live ? dt * (G.mode === 'solo' ? Math.min(G.speed, 2) : 1) : .0001, live ? al : 1, tmId()); Over.draw(ui, G.me, tmId(), dt);
  if ((hudT -= dt) < 0) { hudT = .15; hud(); } if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true; if (G.mode === 'solo' && (G.saveT += dt) > 10) { G.saveT = 0; save(); }
  // слабое устройство: сами снижаем качество
  if (G.auto && !document.hidden) { if (raw > .042) slow += raw; else fast += raw; if (slow + fast > 5) { if (slow > fast * 1.5) { if (Gfx.opt.high) Gfx.set({ high: false }); else if (Gfx.opt.px < 3) Gfx.set({ px: Gfx.opt.px + 1 }); else G.auto = false; } slow = fast = 0; } }
}
addEventListener('resize', () => { Gfx.resize(); Over.resize(); bar(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
