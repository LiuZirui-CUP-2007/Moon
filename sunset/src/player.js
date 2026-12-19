// ---------- 播放与同步 ----------
const $ = id => document.getElementById(id);
const gate = $('gate'), go = $('go'), bar = $('bar'), fill = $('fill'), timeEl = $('time'), toast = $('toast');
let actx = null, buf = null, src = null, startAt = 0, lead = 0, el = null, playing = false, pausedAt = 0, userOff = 0, lastT = -1;
let elT = { mt: 0, pt: 0 };
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function heardContextTime() {
  if (actx.getOutputTimestamp) { const ts = actx.getOutputTimestamp(); if (ts.contextTime > 0 && ts.performanceTime > 0) return ts.contextTime + (performance.now() - ts.performanceTime) / 1000; }
  return actx.currentTime - (actx.outputLatency || actx.baseLatency || 0);
}
function now() {
  if (!playing) return pausedAt;
  if (buf) return heardContextTime() - startAt - lead + userOff;
  const ct = el.currentTime, p = performance.now();
  if (ct !== elT.mt) elT = { mt: ct, pt: p };
  return elT.mt + Math.min(.25, (p - elT.pt) / 1000) + userOff;
}
function play(at) {
  at = clamp(at, 0, DUR - .05);
  if (buf) {
    if (src) { src.onended = null; try { src.stop(); } catch (e) { } }
    src = actx.createBufferSource(); src.buffer = buf; src.connect(actx.destination);
    const off = at + lead; startAt = actx.currentTime + .03 - off; src.start(actx.currentTime + .03, Math.max(0, off));
    src.onended = () => { if (playing && now() >= DUR - .1) { playing = false; pausedAt = DUR; } };
  } else { if (Math.abs(el.currentTime - at) > .05) el.currentTime = at; elPlay(); elT = { mt: at, pt: performance.now() }; }
  playing = true; $('pp').textContent = '❚❚';
}
// <audio> 起播：被拦（NotAllowed）就记下来，下一次点击/按键时在手势里自动补播；被打断（Abort，常见于 Safari 还在缓冲）就等能播了再试
let blocked = false;
function elPlay() {
  const pr = el.play(); if (!pr) return;
  pr.then(() => { blocked = false; }).catch(e => {
    if (!playing) return;
    if (e && e.name === 'NotAllowedError') { blocked = true; say('浏览器拦截了声音，点一下画面就好'); }
    else el.addEventListener('canplay', () => { if (playing && el.paused) elPlay(); }, { once: true });
  });
}
function pause() {
  if (!playing) return; pausedAt = clamp(now(), 0, DUR); playing = false; $('pp').textContent = '▶';
  if (buf && src) { src.onended = null; try { src.stop(); } catch (e) { } src = null; } else if (el) el.pause();
}
function toggle() { if (playing) pause(); else play(pausedAt >= DUR - .1 ? 0 : pausedAt); }
function seek(t) { if (playing) play(t); else { pausedAt = clamp(t, 0, DUR); lastT = -1; } }
let toastT = 0; function say(s) { toast.textContent = s; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), 1200); }

// iPhone / iPad：整首解码要一百多 MB 内存，Safari 容易解码后卡死或崩溃；直接用 <audio> 流式播放，也不受静音键影响
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const STREAM = true, AUD = 'audio.mp4';
// 整首下成 blob：Safari 的 <audio> 要求服务器支持分段读取（206），不支持时用本地 blob 播放
let blobURL = null;
async function fetchBlob() {
  if (blobURL) return blobURL;
  const res = await fetch(AUD); if (!res.ok) throw new Error(res.status);
  const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = []; let got = 0;
  for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (go.disabled) go.textContent = total ? `载入中 ${Math.round(got / total * 100)}%` : `载入中 ${(got / 1048576).toFixed(1)} MB`; }
  return blobURL = URL.createObjectURL(new Blob(parts, { type: 'audio/mp4' }));
}
async function rangeOK() {
  try { const r = await fetch(AUD, { headers: { Range: 'bytes=0-1' }, cache: 'no-store' }); const ok = r.status === 206; try { r.body && r.body.cancel(); } catch (e) { } return ok; } catch (e) { return false; }
}
async function load() {
  // 所有设备都直接流式播放：不用先整首下载、解码，点开就能放
  if (STREAM) {
    go.textContent = '载入中';
    if (await rangeOK()) useElement(); else { try { useElement(await fetchBlob()); } catch (e) { useElement(); } }
    await assetsReady; go.disabled = false; go.textContent = '播 放'; return;
  }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000 });
  } catch (e) { actx = new (window.AudioContext || window.webkitAudioContext)(); }
  try {
    const res = await fetch(AUD); if (!res.ok) throw new Error(res.status);
    const total = +res.headers.get('Content-Length') || 0, reader = res.body.getReader(), parts = []; let got = 0;
    for (; ;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; go.textContent = total ? `载入中 ${Math.round(got / total * 100)}%` : `载入中 ${(got / 1048576).toFixed(1)} MB`; }
    const ab = new Uint8Array(got); let o = 0; for (const p of parts) { ab.set(p, o); o += p.length; }
    go.textContent = '解码中';
    buf = await Promise.race([new Promise((ok, no) => { const r = actx.decodeAudioData(ab.buffer, ok, no); if (r && r.then) r.then(ok, no); }), new Promise((_, no) => setTimeout(() => no(new Error('decode timeout')), 25000))]);
    // 若解码器保留了 AAC 编码器起始帧（约 2112 采样），时间零点后移
    const frames = buf.length * 48000 / buf.sampleRate, extra = frames - S.valid_frames;
    lead = extra > 1800 ? 2112 / 48000 : 0;
  } catch (e) {
    buf = null; el = new Audio(AUD); el.preload = 'auto';
    await new Promise(r => { el.addEventListener('canplaythrough', r, { once: true }); el.addEventListener('error', r, { once: true }); setTimeout(r, 4000); });
  }
  go.disabled = false; go.textContent = '播 放';
}
// iPhone / iPad 静音模式下 Web Audio 默认无声：声明媒体播放会话，并用一段静音 <audio> 打开播放通道
const SILENT = 'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
function useElement(url = AUD) {
  if (src) { src.onended = null; try { src.stop(); } catch (e) { } src = null; }
  if (el) { try { el.pause(); } catch (e) { } }
  buf = null; const me = el = new Audio(url); el.preload = 'auto'; el.playsInline = true;
  el.addEventListener('ended', () => { if (playing) { playing = false; pausedAt = DUR; $('pp').textContent = '▶'; } });
  // 流式读取失败（服务器不支持分段等）：整首下到本地再接着放
  if (url === AUD) el.addEventListener('error', async () => {
    if (el !== me) return; const at = now(); say('正在载入音频…');
    try { const u = await fetchBlob(); if (el !== me) return; useElement(u); if (playing) play(at); else pausedAt = at; } catch (e) { say('音频载入失败'); }
  });
}
go.addEventListener('click', async () => {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { }
  if (!IOS) try { const u = new Audio(SILENT); u.playsInline = true; u.play().catch(() => { }); } catch (e) { }
  if (actx && buf) {
    try { await Promise.race([actx.resume(), new Promise(r => setTimeout(r, 800))]); } catch (e) { }
    if (actx.state !== 'running') useElement();
  }
  gate.classList.add('gone'); document.body.classList.add('started'); play(0); wake();
  setTimeout(() => {
    if (buf && actx.state !== 'running') { const at = now(); useElement(); play(at); say('已切换为普通音频播放'); }
    else if (el && el.paused && playing && !blocked) elPlay();
  }, 1200);
});
// 任何一次点击或按键都顺手唤醒音频引擎
let resumedBy = null, resumedAt = -1e9;
const unlock = ev => { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { } if (actx && actx.state !== 'running') actx.resume().catch(() => { }); if (el && playing && el.paused) { resumedBy = ev; resumedAt = performance.now(); elT = { mt: el.currentTime, pt: performance.now() }; elPlay(); } };
addEventListener('pointerdown', unlock, true); addEventListener('keydown', unlock, true);
$('pp').addEventListener('click', () => { if (performance.now() - resumedAt > 700) toggle(); });
$('fs').addEventListener('click', () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) { } });
$('track').addEventListener('click', e => { const r = e.currentTarget.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * DUR); });
addEventListener('keydown', e => {
  if (e.target.tagName === 'TEXTAREA' || $('lyp').classList.contains('on')) return;
  if (!gate.classList.contains('gone')) return;
  if (resumedBy === e) { wake(); return; } // 这一下已经用来补播声音了，不再当暂停
  if (e.code === 'Space') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight') seek(now() + (e.shiftKey ? 1 : 5));
  else if (e.key === 'ArrowLeft') seek(now() - (e.shiftKey ? 1 : 5));
  else if (e.key === 'f' || e.key === 'F') $('fs').click();
  else if (e.key === '[' || e.key === ']') { userOff += e.key === ']' ? .01 : -.01; say(`画面${userOff >= 0 ? '提前' : '延后'} ${Math.abs(Math.round(userOff * 1000))} ms`); }
  wake();
});
let idle = 0; function wake() { document.body.classList.add('show'); document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { document.body.classList.remove('show'); document.body.classList.add('idle'); }, 2200); }
addEventListener('mousemove', wake);
// 进度条上的乐章刻度
[35.764, 58.621, 84.336, 108.76, 150.76, 179.715, 202.957, 248.361].forEach(t => { const b = document.createElement('b'); b.style.left = (t / DUR * 100) + '%'; $('track').appendChild(b); });

addEventListener('resize', resize);
resize();
let fpsN = 0, fpsS = 0, fpsLast = 0, fpsBad = 0;
function frame(ts) {
  // 掉帧监测：播放中每 90 帧看一次平均帧间隔，连续两次低于约 50 帧就自动降一档画质
  if (playing && fpsLast && ts - fpsLast < 250) { fpsS += ts - fpsLast; if (++fpsN >= 90) { const avg = fpsS / fpsN; fpsBad = avg > 20 ? fpsBad + 1 : 0; if (fpsBad >= 2 && qualityDown()) { fpsBad = 0; say('画质已自动调低一档'); } fpsN = fpsS = 0; } }
  fpsLast = ts;
  const t = now();
  if (t !== lastT || playing) { render(t); lastT = t; }
  fill.style.width = (clamp(t / DUR) * 100) + '%'; timeEl.textContent = `${fmt(clamp(t, 0, DUR))} / ${fmt(DUR)}`;
  if (playing && t >= DUR + 1.5) { pause(); pausedAt = DUR; }
  requestAnimationFrame(frame);
}
document.fonts && document.fonts.ready.then(() => { lastT = -1; });
try { Promise.all([document.fonts.load('700 30px "Noto Serif SC"'), document.fonts.load('400 30px "Noto Serif SC"'), document.fonts.load('74px "Ma Shan Zheng"')]).then(() => { lastT = -1; }); } catch (e) { }
window.__pl = () => ({ playing, blocked, paused: el && el.paused, ct: el && el.currentTime });
requestAnimationFrame(frame);
load();
}
