import { Engine } from './engine.js';
import { buildFilm } from './film.js';
import { loadAssets } from './assets.js';
import { Track } from './audio.js';
import { BLEND, CUT, clamp, lerp } from './timeline.js';
const $ = id => document.getElementById(id), canvas = $('c'), q = new URLSearchParams(location.search), TEST = q.has('test'), body = document.body;
const SHUTTER = 1 / 70, FREEZE = .42, MAXH = +q.get('h') || 1440;
const frame = () => new Promise(r => { let d = 0; const f = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
const fail = e => { window.ERR = String(e?.stack || e); console.error(e); $('msg').textContent = '这台设备的浏览器跑不动 WebGL2，换新版 Safari 或 Chrome 再试。'; body.dataset.s = 'fail'; };

(async () => {
  const track = new Track(); let steps = 0; const N = 9, progress = async () => { $('bar').style.transform = `scaleX(${Math.min(1, ++steps / N)})`; if (!TEST) await frame(); };
  const E = new Engine(canvas), A = await loadAssets(E); await progress(); const F = await buildFilm(E, A, progress); window.FILM = { E, F, track };
  const draw = (t, w, h, shutter = SHUTTER, hold = false) => { E.resize(w, h); E.render(t, F.layersAt(t), F.grade(t, hold), shutter); };
  window.renderAt = (t, w, h) => { draw(t, w, h); E.r.getContext().finish(); };
  if (TEST) { window.READY = true; return; }
  if (!q.has('mute')) await track.load(); else track.buf = null;
  if (!track.buf) { $('msg').textContent = '三十秒'; $('mu').remove(); }

  // ---------- size: 16:9-ish stage, device pixels, capped, then scaled to what the GPU can hold
  let scale = 1, W = 0, H = 0, dirty = true; const stage = $('stage');
  const layout = () => { const vw = innerWidth, vh = innerHeight, asp = clamp(vw / vh, 1.6, 2.4), w = Math.min(vw, vh * asp), h = w / asp; stage.style.width = w + 'px'; stage.style.height = h + 'px'; const dpr = window.devicePixelRatio || 1, k = Math.min(1, MAXH / (h * dpr)) * dpr * scale; W = Math.round(w * k / 2) * 2; H = Math.round(h * k / 2) * 2; E.captions.scale = clamp(520 / h, 1, 1.35); dirty = true; };
  addEventListener('resize', layout); layout();

  // ---------- calibrate: compile every shot, time it, spend the frame budget where it is needed
  const gl = E.r.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  if (!q.has('nocal')) {
    const probes = [.92, 3.4, 5, 6.5, 8, 9.5, 10.9, 12.2, 13.6, 15, 17, 19.4, 20.8, 22.4, 25], cost = {}; let slow = 0;
    for (const t of probes) { draw(t, W, H); sync(); await frame(); if (slow) continue; const n = 3, t0 = performance.now(); let c = 0; for (; c < n && performance.now() - t0 < 250; c++) draw(t + .02 * c, W, H); sync(); const ms = (performance.now() - t0) / c, k = F.layersAt(t)[0].name; cost[k] = Math.max(cost[k] ?? 0, ms); if (ms > 400) slow = 1; $('bar').style.transform = 'scaleX(1)'; }
    const BUDGET = 12.5, mesh = Math.max(...Object.entries(cost).filter(([k]) => !F.S[k].march).map(x => x[1]), 1), base = Math.min(...Object.values(cost)) * .8;
    if (slow) { scale = .4; E.quality = 'low'; for (const s of Object.values(F.S)) if (s.march) s.res = .5; }
    else { if (mesh > BUDGET) scale = clamp(Math.sqrt(BUDGET / mesh), .5, 1); const b = base * scale * scale; for (const [k, ms] of Object.entries(cost)) if (F.S[k].march) F.S[k].res = clamp(Math.sqrt(Math.max(.05, (BUDGET - b) / Math.max(.1, ms * scale * scale - b))), .4, 1); }
    // changing worlds means drawing two of them: find how far the marched ones must step down to keep the frame rate
    if (!slow) for (const [c] of BLEND) {
      const [a, b] = F.layersAt(c).map(l => l.name), k2 = scale * scale, post = base * k2 * .7, now = n => (F.S[n].march ? Math.max(0, cost[n] * k2 - post) * (F.S[n].res ?? 1) ** 2 : 0), fix = n => (F.S[n].march ? 0 : Math.max(0, cost[n] * k2 - post)), room = 15 - post * 1.4 - fix(a) - fix(b), want = now(a) + now(b);
      if (want > room) for (const n of [a, b]) if (F.S[n].march) F.S[n].duo = Math.min(F.S[n].duo ?? 1, clamp(Math.sqrt(Math.max(.05, room / want)), .5, 1));
    }
    draw(BLEND[0][0], W, H); sync(); window.FILM.cost = cost; layout();
  }
  // ---------- state
  let st = 'idle', t = .24, rate = 0, last = performance.now(), T1 = F.duration; const O = E.orbit, aim = { yaw: 0, pitch: 0, zoom: 1 };
  const set = s => { st = s; body.dataset.s = s; dirty = true; poke(); };
  let hideT = 0; const poke = () => { body.classList.remove('quiet'); clearTimeout(hideT); if (st === 'play') hideT = setTimeout(() => body.classList.add('quiet'), 1800); };
  const calm = () => { aim.yaw = aim.pitch = 0; aim.zoom = 1; O.yaw = Math.atan2(Math.sin(O.yaw), Math.cos(O.yaw)); };
  const play = async from => { if (from !== undefined) { t = from; O.yaw = O.pitch = 0; O.zoom = 1; } calm(); set('play'); await track.unlock(); if (st !== 'play') return; if (Math.abs(O.yaw) + Math.abs(O.pitch) + Math.abs(O.zoom - 1) > .02) set('return'); else { rate = 1; track.start(t); last = performance.now(); } };
  const freeze = () => { if (st === 'return') return set('still'); if (st !== 'play') return; track.freeze(FREEZE); set('stopping'); };
  const toggle = () => { if (st === 'idle') play(0); else if (st === 'play' || st === 'return') freeze(); else if (st === 'still' || st === 'stopping') play(); };
  const seek = x => { x = clamp(x, 0, T1 - .05); t = x; if (st === 'play') track.start(t); else { track.kill(); rate = 0; if (st !== 'idle') set('still'); } dirty = true; };

  // Safari only honours some gestures for audio, so every kind of tap tries, and sound joins in late if it has to
  const wake = () => { if (track.ctx && track.ctx.state !== 'running') track.unlock(); }; for (const e of ['touchend', 'click', 'keydown']) addEventListener(e, wake, true);
  if (track.ctx) track.ctx.onstatechange = () => { if (track.ctx.state === 'running' && st === 'play' && rate && !track.src) track.start(t); };

  // ---------- frame loop
  let slowN = 0, seen = 0, avg = 1 / 60;
  const tick = now => {
    requestAnimationFrame(tick); const raw = (now - last) / 1000, dt = clamp(raw, 0, .1); last = now; avg += (clamp(raw, .004, .05) - avg) * .06;
    if (st === 'play') {
      if (rate) { t += Math.abs(dt - avg) < avg * .3 ? avg : dt; const a = track.time(); if (a !== null) { const e = a - t; t = Math.abs(e) > .12 ? a : t + e * .03; } } if (t >= T1) { t = T1; set('end'); } dirty = true;
      if (raw < .5) { seen++; if (raw > .0235) slowN++; if (seen >= 45) { if (slowN > 16 && scale > .42) { scale *= .85; for (const s of Object.values(F.S)) if (s.march) s.res = Math.max(.4, (s.res ?? 1) * .9); layout(); } seen = slowN = 0; } }
    } else if (st === 'stopping') { rate = Math.max(0, rate - dt / FREEZE); t = Math.min(T1, t + dt * rate); dirty = true; if (!rate) set('still'); }
    else if (st === 'end') { t += dt; dirty = true; }
    const k = 1 - Math.exp(-dt * (st === 'return' ? 7 : 11)); for (const p of ['yaw', 'pitch', 'zoom']) { const d = aim[p] - O[p]; if (Math.abs(d) > 1e-4) { O[p] += d * k; dirty = true; } }
    if (st === 'return' && Math.abs(O.yaw) + Math.abs(O.pitch) + Math.abs(O.zoom - 1) < .02) { O.yaw = O.pitch = 0; O.zoom = 1; play(); }
    if (dirty) { dirty = false; draw(t, W, H, SHUTTER * (st === 'play' ? 1 : rate), true); }
    const s = Math.min(t, T1); if (st !== 'idle') { $('fill').style.transform = `scaleX(${s / T1})`; $('time').textContent = `${s.toFixed(1).padStart(4, '0')} / ${T1.toFixed(1)}`; $('seek').setAttribute('aria-valuenow', s.toFixed(1)); }
  };
  // ---------- input: tap = stop / resume time, drag = look around the stopped moment
  const P = new Map(); let moved = 0, pinch = 0;
  stage.addEventListener('pointerdown', e => { if (e.target.closest('#ui')) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; pinch = 0; stage.setPointerCapture?.(e.pointerId); });
  stage.addEventListener('pointermove', e => {
    poke(); const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.hypot(dx, dy); p[0] = e.clientX; p[1] = e.clientY; if (moved < 7 || st === 'idle') return; if (st === 'play') freeze(); else if (st === 'return') set('still');
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) aim.zoom = clamp(aim.zoom * pinch / d, .5, 1.6); pinch = d; return; }
    const s = 3.2 / Math.min(innerWidth, innerHeight); aim.yaw = clamp(aim.yaw + dx * s, -2.6, 2.6); aim.pitch = clamp(aim.pitch + dy * s, -1.1, 1.1);
  });
  const up = e => { if (!P.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && P.size === 0 && moved < 7) { if (st === 'end') play(0); else toggle(); } }; stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); if (st === 'still' || st === 'end') aim.zoom = clamp(aim.zoom * Math.exp(e.deltaY * .0012), .5, 1.6); }, { passive: false });
  const bar = $('seek'), sk = e => { const r = bar.getBoundingClientRect(); if (st === 'end') set('still'); seek((e.clientX - r.left) / r.width * T1); }; let dragS = false;
  bar.addEventListener('pointerdown', e => { dragS = true; bar.setPointerCapture(e.pointerId); if (st === 'play') { track.kill(); rate = 0; set('still'); bar.dataset.r = 1; } sk(e); }); bar.addEventListener('pointermove', e => dragS && sk(e)); bar.addEventListener('pointerup', () => { dragS = false; if (bar.dataset.r) { delete bar.dataset.r; play(); } });
  $('pp').onclick = () => st === 'end' ? play(0) : toggle(); const mu = () => { track.mute(!track.muted); $('mu').classList.toggle('off', track.muted); $('mu').setAttribute('aria-pressed', track.muted); }; if (track.buf) $('mu').onclick = mu;
  const root = document.documentElement, fs = () => document.fullscreenElement || document.webkitFullscreenElement ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : (root.requestFullscreen || root.webkitRequestFullscreen)?.call(root); if (root.requestFullscreen || root.webkitRequestFullscreen) $('fs').onclick = fs; else $('fs').remove();
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key.toLowerCase(); if (k === ' ' || k === 'k' || (k === 'enter' && st === 'idle')) { e.preventDefault(); st === 'end' ? play(0) : toggle(); } else if (st === 'idle') return; else if (k === 'arrowleft') seek(t - 2); else if (k === 'arrowright') seek(t + 2); else if (k === 'r' || k === 'home') play(0); else if (k === 'm') { if (track.buf) mu(); } else if (k === 'f') fs(); else if (k === '.' || k === ',') { freeze(); seek(t + (k === '.' ? 1 : -1) / 60); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden && st === 'play') { track.kill(); rate = 0; set('still'); } });
  for (const k of ['core', 'solar', 'wind', 'storm', 'stacks', 'utube', 'stars', 'earth', 'city', 'form', 'seal', 'lock']) { const i = document.createElement('i'); i.style.left = CUT[k] / T1 * 100 + '%'; bar.append(i); }
  draw(t, W, H, 0, true); set('idle'); window.READY = true; window.UI = { play, freeze, seek, get st() { return st; }, get t() { return t; }, get scale() { return scale; }, get size() { return [W, H]; }, aim }; requestAnimationFrame(tick);
  if (q.has('t')) { t = clamp(+q.get('t'), 0, T1); set('still'); }
})().catch(fail);
