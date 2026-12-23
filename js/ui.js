'use strict';
const $ = id => document.getElementById(id), KEY = 'night-swarm-1';
let speed = 1, playing = false, tab = 'air', salvo = 3, sound = true, ac = null, hintN = 0, toastT = 0, saveT = 0;
const MENU = { air: Object.keys(AIR), build: ['factory', 'plant', 'depot', 'pad', 'radar', 'sam', 'gun', 'brig'] };
const icon = n => { const c = spr(n, 0); return `<img alt="" src="${c.toDataURL()}" style="width:${c.width * 3}px;height:${c.height * 3}px">`; };

function drawMenu() {
  $('cards').innerHTML = MENU[tab].map(k => { const T = tab === 'air' ? AIR[k] : TYPES[k]; return `<button class="card" id="c-${k}" data-k="${k}" aria-pressed="${ui.kind === k}" title="${T.d}"><span class="pic">${icon(k)}</span><b>${T.n}</b><span class="cost">${T.cost}${T.ammo ? ` + ${T.ammo} бп` : ''}</span></button>`; }).join('');
  for (const t of ['air', 'build']) $('t-' + t).setAttribute('aria-pressed', tab === t);
  $('salvo').hidden = tab !== 'air';
  document.querySelectorAll('#salvo button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === salvo));
  tip();
}
function pick(k) { ui.route = []; ui.sel = null; ui.mouse = null; if (ui.kind === k || !k) { ui.tool = ui.kind = null; } else { ui.kind = k; ui.tool = tab; } drawMenu(); }
const HINTS = [
  [() => S.scout > 0, 'Начните с разведки: выберите разведчика и коснитесь вражеской земли.'],
  [() => S.stat.sent > S.scout, 'Выберите ударный дрон. Касания по карте ставят точки маршрута, касание цели запускает залп.'],
  [() => S.moved > 0, 'Уберите выбор и проведите стрелку от своей бригады: она пойдёт по ней и сдвинет фронт.'],
  [() => S.built > 0, 'Враг тоже бьёт по вам. Во вкладке «Строить» поставьте ЗРК у станции.'],
];
function tip() {
  let m = '';
  if (ui.tool === 'air') m = ui.kind === 'recon' ? 'Коснитесь места, куда лететь.' : ui.kind === 'ball' ? 'Коснитесь цели врага.' : ui.route.length ? `Точек маршрута: ${ui.route.length}. Теперь цель.` : AIR[ui.kind].d + ' Коснитесь цели или сначала проложите маршрут.';
  else if (ui.tool === 'build') m = TYPES[ui.kind].d;
  else if (ui.sel && byId(ui.sel)) { const e = byId(ui.sel); m = `${e.cap ? 'Столица' : TYPES[e.t].n}: прочность ${Math.ceil(e.hp)} из ${maxHp(e)}. ${TYPES[e.t].d}`; }
  else { while (hintN < HINTS.length && HINTS[hintN][0]()) hintN++; m = hintN < HINTS.length ? HINTS[hintN][1] : 'Уничтожьте или займите все города врага.'; }
  if ($('tip').textContent !== m) $('tip').textContent = m;
  $('cancel').hidden = !ui.tool && !ui.sel;
}
function toast(m) { $('toast').textContent = m; $('toast').hidden = false; toastT = 2; }
function hud() {
  const p = S.side[0], q = econ(0);
  $('money').textContent = Math.floor(p.money); $('money2').textContent = '+' + q.money.toFixed(1);
  $('ammo').textContent = Math.floor(p.ammo) + ' / ' + q.cap; $('ammo2').textContent = '+' + q.ammo.toFixed(1);
  $('power').textContent = Math.round(q.make) + ' / ' + q.use; $('power2').textContent = q.eff < 1 ? 'нехватка' : 'хватает'; $('pw').classList.toggle('bad', q.eff < 1);
  $('score').textContent = mine(0, 'city').length + ' : ' + mine(1, 'city').length;
  const n = S.air.filter(a => a.s && airSeen(a)).length; $('alarm').hidden = !n; if (n) $('alarm').textContent = 'Воздушная тревога, целей: ' + n;
  $('log').innerHTML = S.log.filter(l => S.t - l.t < 9).map(l => `<li class="${l.bad ? 'bad' : ''}">${l.m}</li>`).join('');
  for (const k of MENU[tab]) { const T = tab === 'air' ? AIR[k] : TYPES[k], b = $('c-' + k), c = tab === 'air' ? salvoOf(k) : 1; if (b) b.classList.toggle('poor', p.money < T.cost * c || p.ammo < (T.ammo || 0) * c); }
  tip();
}
const salvoOf = k => k === 'recon' ? 1 : salvo;

function tap(w) {
  if (!playing) return;
  if (ui.tool === 'build') { const e = build(ui.kind, 0, w.x, w.y); if (e) toast(e); else { S.built++; sfx('click'); } return; }
  if (ui.tool === 'air') {
    const rec = ui.kind === 'recon', near = S.ents.filter(e => e.s && visible(e) && dist(e, { x: w.x, y: w.y }) < (e.t === 'city' ? 15 : 10)).sort((a, b) => dist(a, w) - dist(b, w))[0];
    if (!rec && !near) { if (ui.kind === 'ball') toast('Баллистике нужна цель'); else if (ui.route.length < 8) ui.route.push(w); return tip(); }
    const e = launch(0, ui.kind, salvoOf(ui.kind), ui.route, rec ? w : near); if (e) toast(e); else { ui.route = []; ui.mouse = null; } return tip();
  }
  const e = S.ents.filter(e => visible(e) && dist(e, w) < 12).sort((a, b) => dist(a, w) - dist(b, w))[0]; ui.sel = e ? e.id : null; tip();
}
// указатели: перетаскивание карты, щипок, стрелка от бригады
const ptr = new Map(); let moved = 0, pinch = 0;
cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); ui.draw = null; moved = 99; return; }
  if (playing && !ui.tool && e.button === 0) { const w = toWorld(e.clientX, e.clientY), b = mine(0, 'brig').filter(q => dist(q, w) < 10).sort((a, c) => dist(a, w) - dist(c, w))[0]; if (b) ui.draw = { id: b.id, pts: [{ x: b.x, y: b.y }] }; }
});
cv.addEventListener('pointermove', e => {
  const w = toWorld(e.clientX, e.clientY), p = ptr.get(e.pointerId); ui.mouse = ui.tool && (e.pointerType === 'mouse' || p) ? w : null; if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(d / pinch, (a.x + b.x) / 2, (a.y + b.y) / 2); pinch = d; return; }
  if (ui.draw) { if (dist(ui.draw.pts[ui.draw.pts.length - 1], w) > 4) ui.draw.pts.push({ x: Math.max(3, Math.min(W - 3, w.x)), y: Math.max(3, Math.min(H - 3, w.y)) }); return; }
  if (moved > 6) { cam.x -= dx * dpr / Z(); cam.y -= dy * dpr / Z(); clampCam(); }
});
function up(e) {
  if (!ptr.delete(e.pointerId)) return; const d = ui.draw; ui.draw = null;
  if (e.type === 'pointercancel') return;
  if (d && d.pts.length > 2) { const b = byId(d.id); if (b) { for (const o of mine(0, 'brig')) if (o === b || dist(o, b) < 11) o.path = d.pts.slice(1).map(q => ({ x: q.x + (o.x - b.x), y: q.y + (o.y - b.y) })); S.moved++; sfx('click'); } return; }
  if (moved <= 6 && e.button === 0) tap(toWorld(e.clientX, e.clientY));
  if (e.pointerType !== 'mouse') ui.mouse = null;
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { ui.mouse = null; });
cv.addEventListener('contextmenu', e => { e.preventDefault(); pick(null); });
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false });
function zoom(k, x, y) { const a = toWorld(x, y); cam.z *= k; clampCam(); const b = toWorld(x, y); cam.x += a.x - b.x; cam.y += a.y - b.y; clampCam(); }
const keys = new Set();
addEventListener('keydown', e => {
  if (!playing) return; keys.add(e.code);
  if (e.code === 'Escape') pick(null);
  if (e.code === 'Space') { e.preventDefault(); setSpeed(speed ? 0 : 1); }
  const n = +e.key; if (n && MENU[tab][n - 1]) pick(MENU[tab][n - 1]);
  if (e.code === 'KeyQ') { tab = tab === 'air' ? 'build' : 'air'; pick(null); }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear()); addEventListener('resize', resize);
function setSpeed(n) { speed = n; document.querySelectorAll('#speed button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === n)); }

document.querySelectorAll('#speed button').forEach(b => b.onclick = () => setSpeed(+b.dataset.n));
document.querySelectorAll('#salvo button').forEach(b => b.onclick = () => { salvo = +b.dataset.n; drawMenu(); });
$('cards').onclick = e => { const b = e.target.closest('.card'); if (b) pick(b.dataset.k); };
$('t-air').onclick = () => { tab = 'air'; pick(null); }; $('t-build').onclick = () => { tab = 'build'; pick(null); };
$('cancel').onclick = () => pick(null);
$('ad').onclick = () => { const p = S.side[0]; p.ad = (p.ad + 1) % 3; $('ad').textContent = 'ПВО: ' + AD_MODES[p.ad].toLowerCase(); };
$('snd').onclick = () => { sound = !sound; $('snd').textContent = sound ? 'Звук есть' : 'Звука нет'; };
$('menu').onclick = () => { save(); home(); };
$('go').onclick = () => start((Math.random() * 1e6) | 0);
$('cont').onclick = () => { const s = load(); if (s) resume(s); };
$('again').onclick = () => start((Math.random() * 1e6) | 0);
$('tohome').onclick = home;
$('book').onclick = () => { $('album').showModal(); }; $('closebook').onclick = () => $('album').close();

// звук: шум и короткие тона, без файлов
sfx = (k, x, y) => {
  if (!sound || !ac || !playing || ac.state !== 'running') return; const now = ac.currentTime; if (now - (sfx[k] || 0) < .07) return; sfx[k] = now;
  const far = x === undefined ? 0 : Math.hypot(x - cam.x, y - cam.y), v = Math.max(.12, 1 - far / 160), g = ac.createGain(); g.connect(ac.destination);
  const [d, f, a] = { boom: [.7, 420, .4], pop: [.25, 1100, .2], gun: [.05, 2600, .07], launch: [.35, 900, .09], click: [.05, 3000, .1] }[k];
  const n = ac.createBufferSource(); n.buffer = sfx.buf; n.loop = true; const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(f, now); q.frequency.exponentialRampToValueAtTime(60, now + d);
  g.gain.setValueAtTime(a * v, now); g.gain.exponentialRampToValueAtTime(.001, now + d); n.connect(q); q.connect(g); n.start(now, Math.random()); n.stop(now + d);
};
function wakeAudio() { try { if (!ac) { ac = new (window.AudioContext || webkitAudioContext)(); sfx.buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = sfx.buf.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = Math.round(i / 3) * 3 === i ? Math.random() * 2 - 1 : l; d[i] = l; } } ac.resume(); } catch { sound = false; } }

const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 && !s.over ? s : null; } catch { return null; } };
function save() { if (!playing) return; try { S.over ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* хранилище недоступно */ } }
function enter() {
  playing = true; wakeAudio(); document.body.className = 'play'; $('end').hidden = true; pick(null); setSpeed(1); hintN = 0; $('ad').textContent = 'ПВО: ' + AD_MODES[S.side[0].ad].toLowerCase();
  const c = mine(0, 'city'), x = c.reduce((a, e) => a + e.x, 0) / (c.length || 1), y = c.reduce((a, e) => a + e.y, 0) / (c.length || 1); cam.x = x + 25; cam.y = y; cam.z = (innerWidth < 700 ? 2.6 : 4) * dpr; clampCam();
}
function start(seed) { newGame(seed, +document.querySelector('[name=diff]:checked').value, false); enter(); }
function resume(s) { buildTerrain(s.seed); S = s; fx = []; borderDirty = true; enter(); }
function home() { playing = false; ui.tool = ui.kind = ui.sel = null; $('end').hidden = true; document.body.className = 'home'; $('cont').hidden = !load(); demo(); }
function demo() { newGame(4207, 1.3, true); S.t = 95; S.side.forEach((p, i) => { p.strike = 1 + i * 4; p.money = 2500; p.ammo = 150; }); cam.z = 5 * dpr; const c = S.ents.filter(e => e.t === 'city').sort((a, b) => Math.abs(a.x - W / 2) - Math.abs(b.x - W / 2))[0]; cam.x = c.x; cam.y = c.y + innerHeight * .12 * dpr / Z(); clampCam(); }

const PLANNED = [['jet', 'Авиация', 'Аэродромы, истребители, штурмовики'], ['glide', 'Планирующая бомба', 'Сбрасывает самолёт вне зоны ПВО'], ['ship', 'Флот', 'Корветы, фрегаты, десант, пуск ракет с моря'], ['farm', 'Ферма', 'Еда, снабжение и рост городов']];
$('sheet').innerHTML = [...Object.keys(AIR).map(k => [k, AIR[k].n, AIR[k].d]), ...MENU.build.map(k => [k, TYPES[k].n, TYPES[k].d]), ...PLANNED.map(p => [...p, 1])].map(([k, n, d, f]) => `<li class="${f ? 'plan' : ''}"><span class="pic">${icon(k).replace(/(\d+)px/g, (_, v) => v * 4 / 3 + 'px')}</span><b>${n}</b><p>${d}${f ? '. Пока только набросок.' : ''}</p></li>`).join('');

let last = performance.now(), hudT = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (playing) { const v = 90 * dt, k = (a, b) => keys.has(a) || keys.has(b); if (k('KeyA', 'ArrowLeft')) cam.x -= v; if (k('KeyD', 'ArrowRight')) cam.x += v; if (k('KeyW', 'ArrowUp')) cam.y -= v; if (k('KeyS', 'ArrowDown')) cam.y += v; clampCam(); }
  const n = playing ? (S.over || $('album').open ? 0 : speed) : (matchMedia('(prefers-reduced-motion:reduce)').matches && S.t > 100 ? 0 : 1);
  for (let i = 0; i < n; i++) step(dt); if (n) stepFx(dt * Math.min(n, 2)); else if (S.over) stepFx(dt);
  if (!playing && (S.over || S.t > 330)) demo();
  render(dt); hudT -= dt; if (playing && hudT <= 0) { hudT = .15; hud(); }
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true;
  if (playing && (saveT += dt) > 5) { saveT = 0; save(); }
  if (playing && S.over && $('end').hidden) {
    $('end').hidden = false; pick(null); save(); $('endt').textContent = S.over === 'win' ? 'Небо ваше' : 'Города потеряны';
    $('endp').textContent = `${S.over === 'win' ? 'У Багрии не осталось городов.' : 'У Лазурии не осталось городов.'} Время: ${Math.floor(S.t / 60)} мин ${Math.floor(S.t % 60)} с. Сбито: ${S.stat.down}. Запущено: ${S.stat.sent}. Уничтожено объектов: ${S.stat.razed}.`; $('again').focus();
  }
}
resize(); home(); drawMenu();
const boot = d => { if (d && d.S && d.S.v === 1 && !playing) resume(d.S); requestAnimationFrame(frame); };
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => playing ? { S } : {});
if (hot && hot.ready) hot.ready(boot); else boot(hot && hot.data);
