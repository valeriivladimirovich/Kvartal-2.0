'use strict';
// Комнаты: создать, войти по коду, список открытых. Настройки решает тот, кто создал комнату.
const PAGE = 'https://claude.ai/artifact/4SJ8NTG8CvDTHZeEzWiyDS', rid = n => Array.from({ length: n }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.random() * 31 | 0]).join('');
const L = { tr: undefined, hall: null, room: null, code: '', host: false, jt: 0, tok: '', cfg: Object.assign({ map: 'cont', rmode: 'ffa', rai: 0, k: 1 }, store.get('room', {})), played: new Set() };
try { L.tok = sessionStorage.getItem('ns-tok') || ''; if (!L.tok) sessionStorage.setItem('ns-tok', L.tok = rid(12)); } catch { L.tok = L.tok || rid(12); }
const nick = () => (store.get('nick', '') || 'Командир').slice(0, 16), linkOf = c => (L.tr && L.tr.kind === 'http' ? location.origin + location.pathname : PAGE) + '#r-' + c;
const ready = (async () => { L.tr = await findTransport().catch(() => null); lobby(); return L.tr; })();
function lobby() {
  const t = L.tr; $('nonet').hidden = !!t; $('lob1').hidden = !t || !!L.room; $('lob2').hidden = !t || !L.room; $('palt').textContent = L.room ? 'Комната' : 'С друзьями';
  if (t === null) $('nonett').textContent = 'Живая связь здесь недоступна. Откройте игру по ссылке на claude.ai, войдя в аккаунт, по личному приглашению владельца. Или запустите свой сервер командой node server.js: тогда друзьям не нужны аккаунты.';
  if (!t) return;
  if (!L.room) { const l = L.hall ? L.hall.peers().map(q => q.p).filter(p => p && typeof p.rm === 'string' && /^[a-z0-9]{3,6}$/.test(p.rm)) : [], seen = new Set(), r = l.filter(p => !seen.has(p.rm) && seen.add(p.rm)); const h = r.length ? r.map(p => `<li><span>${esc(String(p.nm).slice(0, 16))}, игроков: ${p.n | 0}</span><button data-c="${p.rm}">Войти</button></li>`).join('') : '<li>Пока никто не ждёт. Создайте комнату и отправьте ссылку.</li>'; if ($('open').innerHTML !== h) $('open').innerHTML = h; return; }
  const ps = people(), h = hostOf(ps), me = L.host, cfg = me ? L.cfg : h && h.p.cfg && typeof h.p.cfg === 'object' ? cleanCfg(h.p.cfg) : L.cfg; $('rcode').textContent = L.code; $('share').textContent = linkOf(L.code);
  $('ppl').innerHTML = ps.slice(0, 8).map((q, i) => `<li style="--c:${i < 4 ? NATIONS[i].c : '#777'}"><i></i>${esc(q.p.nm)}<small>${i > 3 ? 'мест нет' : q === h ? 'создал комнату' : q.p.tok === L.tok ? 'это вы' : ''}</small></li>`).join('');
  const sig = JSON.stringify([cfg, me]); if (L.sig !== sig) { L.sig = sig; $('ropts').innerHTML = optHtml(['map', 'rmode', 'rai', 'k'], cfg, 'r'); for (const f of $('ropts').children) f.disabled = !me; }
  const n = Math.min(4, ps.length), total = cfg.rmode === 'teams' ? 4 : Math.min(4, n + cfg.rai), busy = L.room.peers().some(q => q.p.g && !L.played.has(q.p.g)); $('rgo').hidden = !me; $('rgo').disabled = total < 2 || cfg.rmode === 'coop' && (cfg.rai < 1 || n > 3);
  $('rnote').textContent = busy ? 'В этой комнате уже идёт бой. Дождитесь его конца.' : !me ? 'Бой начнёт создатель комнаты.' : total < 2 ? 'Ждём друзей. Или добавьте ИИ.' : cfg.rmode === 'coop' && cfg.rai < 1 ? 'Для совместной игры добавьте хотя бы один ИИ.' : cfg.rmode === 'coop' && n > 3 ? 'Против ИИ вместе играют до трёх человек.' : cfg.rmode === 'teams' ? 'Свободные места займёт ИИ. Команды: 1 и 3 против 2 и 4.' : 'Можно начинать.';
}
const cleanCfg = c => Object.fromEntries(['map', 'rmode', 'rai', 'k'].map(k => [k, OPT[k][1].some(([x]) => x === c[k]) ? c[k] : OPT[k][2]]));
const people = () => { const seen = new Set(); return L.room.peers().filter(q => q.p && q.p.v === 3 && typeof q.p.nm === 'string' && typeof q.p.tok === 'string' && !q.p.g).sort((a, b) => (b.p.cr | 0) - (a.p.cr | 0) || (a.p.jt || 0) - (b.p.jt || 0) || (a.id < b.id ? -1 : 1)).filter(q => !seen.has(q.p.tok) && seen.add(q.p.tok)); };
const hostOf = ps => ps[0];
function card() { if (!L.room) return; L.room.set({ v: 3, nm: nick(), tok: L.tok, jt: L.jt, cr: L.host ? 1 : 0, ...(L.host ? { cfg: L.cfg } : {}) }); if (L.hall) L.hall.set(L.host ? { nm: nick(), rm: L.code, n: people().length } : {}); }
async function hall() { if (L.hall || !L.tr) return; try { L.hall = await L.tr.join('hall'); L.hall.on(lobby); lobby(); } catch { L.hall = null; } }
async function enterRoom(code, host) {
  if (!L.tr || L.busy) return; L.busy = true; $('nonett').textContent = 'Входим…';
  try { if (L.room) leaveRoom(); L.room = await L.tr.join(code); L.code = code; L.host = !!host; L.jt = Date.now(); L.sig = ''; watchRoom(); try { history.replaceState(null, '', '#r-' + code); } catch { /* рамка не даёт менять адрес */ } } catch { L.room = null; toast('Не получилось войти в комнату', 5); $('open').innerHTML = '<li>Не получилось войти. Попробуйте ещё раз.</li>'; } L.busy = false; lobby();
}
function watchRoom() { L.room.on(roomChange); card(); roomChange(); }
let count = 0;
function roomChange() {
  if (!L.room || G.sess) return; const ps = people(); if (!ps.length) return;
  if (!L.host && ps[0].p.tok === L.tok && !ps[0].p.cr && ps.length && Date.now() - L.jt > 4000) { L.host = true; card(); }
  if (L.host && ps.length !== count) { count = ps.length; card(); }
  for (const q of L.room.peers()) { const g = q.p.go; if (g && !L.played.has(g.gid) && Array.isArray(g.sides) && g.sides.some(s => s && s.tok === L.tok)) { const c = cleanGo(g); if (c) return startNet(c); } } lobby();
}
setInterval(() => { if (L.room && !G.sess && $('dpals').open) roomChange(); }, 2000);
function cleanGo(g) { const n = g.sides.length; if (n < 2 || n > 4 || typeof g.gid !== 'string') return null; return { gid: g.gid.slice(0, 12), seed: g.seed | 0, map: ['cont', 'strait', 'isles'].includes(g.map) ? g.map : 'cont', sides: g.sides.map(s => ({ name: String(s.name).slice(0, 20), tok: String(s.tok || '').slice(0, 16), kind: s.kind === 'human' ? 'human' : 'ai', team: clamp(s.team | 0, 0, 3), k: clamp(+s.k || 1, .3, 3) })) }; }
function leaveRoom() { if (L.room) L.room.leave(); L.room = null; L.host = false; if (L.hall) L.hall.set({}); try { history.replaceState(null, '', location.pathname + location.search); } catch { /* рамка */ } lobby(); }
function hooks() { return { chat: (s, t) => { logMsg(t, 0, s); Snd.play({ k: 'chat' }); }, loaded: () => { G.mode = 'net'; G.me = G.sess.me; begin('net', null, G.sess.me); logMsg('Вы снова в бою'); }, desync: () => toast('Сверяем бой с друзьями…', 3) }; }
function startNet(go) {
  L.played.add(go.gid); const me = go.sides.findIndex(s => s.tok === L.tok); if (me < 0) return; document.querySelectorAll('dialog[open]').forEach(d => d.close()); if (L.hall) L.hall.set({}); G.gone = 0; newGame(go);
  G.sess = new Session(L.room, go.gid, me, L.tok, { extra: { go }, hooks: hooks() }); store.set('net', { code: L.code, gid: go.gid, s: me, tok: L.tok, at: Date.now() }); begin('net', null, me);
}
function backToRoom() { const r = L.room; G.sess.closed = true; G.sess = null; L.sig = ''; Snd.quiet(); demo(); if (r) { L.jt = L.host ? L.jt : Date.now(); watchRoom(); $('dpals').showModal(); } }
async function rejoin(n) {
  toast('Возвращаемся в бой…', 10); await ready; if (!L.tr) { store.set('net', null); return toast('Связь недоступна', 4); }
  try { if (L.room) leaveRoom(); L.room = await L.tr.join(n.code); } catch { return toast('Комната не отвечает', 4); } L.code = n.code; L.tok = n.tok; L.played.add(n.gid); try { sessionStorage.setItem('ns-tok', n.tok); } catch { /* нет хранилища */ }
  for (let i = 0; i < 24; i++) { if (L.room.peers().some(q => q.p.g === n.gid && !q.p.w)) { G.gone = 0; const keep = S; S = null; G.mode = 'wait'; G.sess = new Session(L.room, n.gid, n.s, n.tok, { rejoin: true, hooks: hooks() }); setTimeout(() => { if (!S && G.sess) { G.sess = null; S = keep; leaveRoom(); store.set('net', null); home(); toast('Не удалось вернуться', 4); } }, 30000); return; } await new Promise(r => setTimeout(r, 250)); }
  leaveRoom(); store.set('net', null); home(); toast('Этот бой уже закончился', 4);
}
setInterval(() => { if (G.mode === 'net' && !G.ended) { const n = store.get('net'); if (n) store.set('net', { ...n, at: Date.now() }); } }, 20000);
function openPals() { Snd.wake(); $('nick').value = store.get('nick', ''); if (!$('dpals').open) $('dpals').showModal(); lobby(); ready.then(hall); }
$('pals').onclick = openPals; $('nick').oninput = () => { store.set('nick', $('nick').value.trim()); }; $('mkroom').onclick = () => enterRoom(rid(4), true); $('joinf').onsubmit = e => { e.preventDefault(); const c = $('code').value.trim().toLowerCase().replace(/^.*#?r-/, ''); if (/^[a-z0-9]{3,6}$/.test(c)) enterRoom(c, false); else $('code').focus(); };
$('open').onclick = e => { const b = e.target.closest('button'); if (b) enterRoom(b.dataset.c, false); }; $('rleave').onclick = leaveRoom; $('ropts').onchange = () => { if (!L.host) return; L.cfg = optRead($('ropts'), ['map', 'rmode', 'rai', 'k']); store.set('room', L.cfg); L.sig = JSON.stringify([L.cfg, true]); card(); lobby(); };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(linkOf(L.code)); $('copy').textContent = 'Скопировано'; } catch { $('copy').textContent = 'Скопируйте ссылку ниже'; } setTimeout(() => { $('copy').textContent = 'Скопировать ссылку'; }, 2000); };
$('rgo').onclick = () => { const ps = people().slice(0, 4), c = L.cfg; startNet({ gid: rid(8), seed: Math.random() * 1e6 | 0, map: c.map, sides: makeSides(ps.map(q => ({ name: q.p.nm.slice(0, 16), tok: q.p.tok })), { mode: c.rmode, ai: c.rai, k: c.k }) }); };
const fromHash = async () => { const m = /^#r-([a-z0-9]{3,6})$/.exec(location.hash); if (!m || L.code === m[1] && L.room || G.mode === 'net' || G.sess) return; const n = store.get('net'); if (n && n.code === m[1] && Date.now() - n.at < 9e5) return rejoin(n); openPals(); await ready; if (L.tr) enterRoom(m[1], false); }; addEventListener('hashchange', fromHash);

// ---- загрузка страницы ----
function boot(d) {
  Object.assign(Gfx.opt, { px: set.px, high: !!set.high }); G.auto = true; Snd.vol = set.vol; Gfx.init($('map')); pics = Gfx.portraits([...LISTS.air, ...LISTS.build, ...LISTS.army]); Over.setPics(pics); Gfx.resize(); Over.resize(); home(); $('load').hidden = true; requestAnimationFrame(frame);
  if (d && d.S && d.S.v === 3) resume(d.S); else if (d && d.net) rejoin(d.net); else fromHash();
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => G.mode === 'solo' && S && S.over === null ? { S } : G.mode === 'net' && !G.ended ? { net: store.get('net') } : {});
setTimeout(() => { const go = d => { try { boot(d); } catch (e) { console.error(e); $('load').hidden = false; $('load').textContent = 'Игра не запустилась. Обновите страницу или откройте её в свежем браузере.'; } }; if (hot && hot.ready) hot.ready(go); else go(hot && hot.data); }, 30);
