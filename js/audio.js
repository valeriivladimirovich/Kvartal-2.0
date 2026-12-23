'use strict';
// Все звуки синтезируются. Громкость зависит от расстояния до камеры.
const Snd = (() => {
  let ac, out, buf, buzz, jet, siren, vol = .7, last = {};
  function wake() {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)(); const c = ac.createDynamicsCompressor(); out = ac.createGain(); out.gain.value = vol; out.connect(c); c.connect(ac.destination);
        buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const g = () => { const q = ac.createGain(); q.gain.value = 0; q.connect(out); return q; };
        buzz = g(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.connect(buzz); for (const f of [88, 91.5, 132]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const l = ac.createOscillator(), k = ac.createGain(); l.frequency.value = .6 + f / 90; k.gain.value = 3; l.connect(k); k.connect(o.frequency); l.start(); o.connect(lp); o.start(); }
        jet = g(); const n = ac.createBufferSource(); n.buffer = buf; n.loop = true; const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = .5; n.connect(bp); bp.connect(jet); n.start();
        siren = g(); const s = ac.createOscillator(), sl = ac.createOscillator(), sk = ac.createGain(), sf = ac.createBiquadFilter(); s.type = 'sawtooth'; s.frequency.value = 430; sl.frequency.value = .13; sk.gain.value = 170; sl.connect(sk); sk.connect(s.frequency); sf.type = 'lowpass'; sf.frequency.value = 900; s.connect(sf); sf.connect(siren); s.start(); sl.start();
      } ac.resume();
    } catch { ac = null; }
  }
  const near = (x, y) => clamp(1.15 - Math.hypot(x - Gfx.cam.x, y - Gfx.cam.y) / (60 + Gfx.cam.d * .8), 0, 1) * clamp(1.25 - Gfx.cam.d / 420, .4, 1);
  function burst(d, f0, f1, g, type = 'lowpass', at = 0) { const t = ac.currentTime + at, n = ac.createBufferSource(), q = ac.createBiquadFilter(), v = ac.createGain(); n.buffer = buf; q.type = type; q.frequency.setValueAtTime(f0, t); q.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + d); n.connect(q); q.connect(v); v.connect(out); n.start(t, Math.random()); n.stop(t + d); }
  function tone(f0, f1, d, g, type = 'sine', at = 0) { const t = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(v); v.connect(out); o.start(t); o.stop(t + d); }
  function play(e) {
    if (!ac || ac.state !== 'running' || !vol) return; const k = e.k, now = ac.currentTime, gap = { flak: .07, fire: .09, boom: .04 }[k] || .06; if (now - (last[k] || 0) < gap) return; last[k] = now; const v = k !== 'nuke' && inMap(e.x, e.y) && (e.x || e.y) ? near(e.x, e.y) : 1; if (v < .02) return;
    if (k === 'boom') { const b = clamp(e.r / 12, .3, 1.5); burst(.5 + b * 1.3, 1500, 45, .75 * v * b); tone(95, 24, .4 + b * .5, .9 * v * b); burst(.09, 6000, 900, .35 * v, 'highpass'); if (b > .8) burst(2.6, 240, 40, .22 * v, 'lowpass', .25); }
    else if (k === 'nuke') { burst(6, 900, 25, 1.3); tone(60, 18, 4, 1.2); burst(.4, 5000, 600, .8, 'highpass'); burst(7, 160, 30, .7, 'lowpass', .8); } else if (k === 'down') { burst(.5, 2600, 120, .4 * v); tone(140, 40, .3, .35 * v); } else if (k === 'missile') burst(1.3, 700, 3200, .24 * v, 'bandpass'); else if (k === 'launch') burst(.9, 300, 1300, .2 * v, 'bandpass');
    else if (k === 'flak') { burst(.06, 2600, 500, .22 * v); burst(.06, 2400, 500, .18 * v, 'lowpass', .08); } else if (k === 'fire') burst(.04, 3400, 900, .12 * v); else if (k === 'cannon' || k === 'shell') { burst(.3, 1200, 90, .4 * v); tone(120, 40, .2, .4 * v); }
    else if (k === 'build') { burst(.12, 900, 300, .2 * v); burst(.1, 1400, 400, .16 * v, 'lowpass', .13); } else if (k === 'jam') tone(900, 160, .4, .1 * v, 'square'); else if (k === 'capture' || k === 'tech' || k === 'found' || k === 'begin') [392, 494, 587, 784].forEach((f, i) => tone(f, f, .35, .12, 'triangle', i * .09)); else if (k === 'ping') { tone(880, 880, .12, .16); tone(1175, 1175, .2, .16, 'sine', .12); } else if (k === 'click') tone(620, 480, .05, .09, 'triangle'); else if (k === 'chat') tone(700, 900, .1, .12);
  }
  function loop(list, alarm) { if (!ac) return; let b = 0, j = 0; for (const a of list) { const v = near(a.x, a.y); if (a.k === 'drone' || a.k === 'fpv' || a.k === 'decoy') b += v; else if (a.k !== 'recon') j = Math.max(j, v); } const t = ac.currentTime; buzz.gain.setTargetAtTime(Math.min(.2, b * .055), t, .15); jet.gain.setTargetAtTime(j * .16, t, .2); siren.gain.setTargetAtTime(alarm ? .035 : 0, t, alarm ? .5 : 1); }
  return { wake, play, loop, get vol() { return vol; }, set vol(v) { vol = v; if (out) out.gain.value = v; }, quiet() { if (ac) for (const g of [buzz, jet, siren]) g.gain.setTargetAtTime(0, ac.currentTime, .1); } };
})();
