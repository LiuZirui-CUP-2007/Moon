// ---------- 字幕：有旋律的段落显示歌词（由观看者自己填入），间奏写诗 ----------
// 歌词不随网页分发：按 L 或点进度条上的「词」粘贴，保存在本机浏览器里；也可在同目录放一个 lyrics.txt。
// 格式：[主歌1] [主歌2] [导歌] [副歌A] [副歌B] 分段，每行一句；副歌会在五轮副歌里重复使用。
// 某句写成 [01:23.45]歌词 则按这个时间显示（本音频的时间轴）。
const LYR_SLOTS = {
  '主歌1': [[6.45, 15.57], [248.361, 260.777]],
  '主歌2': [[15.57, 23.212], [260.777, 273.3]],
  '导歌': [[23.212, 35.042]],
  '副歌A': [[35.042, 46.4706], [57.899, 69.3277], [83.621, 95.042], [150.046, 161.466], [179.001, 190.422]],
  '副歌B': [[46.4706, 57.899], [69.3277, 80.05], [95.042, 105.86], [161.466, 172.285], [190.422, 201.24]],
};
const LYR_ALIAS = { 'V1': '主歌1', '主歌一': '主歌1', 'V2': '主歌2', '主歌二': '主歌2', 'PRE': '导歌', '预副歌': '导歌', '桥段': '导歌', 'CA': '副歌A', '副歌': '副歌A', '副歌一': '副歌A', 'CB': '副歌B', '副歌二': '副歌B' };
// 有歌词时，只在没有旋律的间奏里写诗
const POEM_GAPS = [
  [81.0, 83.45, ['东风夜放花千树'], '辛弃疾'],
  [108.9, 120.4, ['投我以木桃', '报之以琼瑶'], '《诗经·木瓜》'], [121.0, 132.4, ['身无彩凤双飞翼', '心有灵犀一点通'], '李商隐'],
  [132.9, 144.4, ['在天愿作比翼鸟', '在地愿为连理枝'], '白居易'], [144.9, 149.8, ['桃之夭夭', '灼灼其华'], '《诗经·桃夭》'],
  [172.6, 178.8, ['金风玉露一相逢', '便胜却人间无数'], '秦观'],
  [203.4, 215.5, ['一生一代一双人'], '纳兰性德'], [216.2, 234.8, ['落日熔金', '暮云合璧'], '李清照'], [235.6, 243.8, ['相看两不厌'], '李白'],
];
let LYR = [];
function parseLyrics(txt) {
  const sec = {}, timed = []; let cur = null;
  for (let raw of (txt || '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line.startsWith('//')) continue;
    const ts = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    if (ts) { if (ts[3]) timed.push([+ts[1] * 60 + +ts[2], ts[3]]); continue; }
    const h = line.match(/^[\[【#]\s*([^\]】]+?)\s*[\]】]?$/);
    if (h) { const k = h[1].replace(/\s/g, ''); cur = LYR_SLOTS[k] ? k : LYR_ALIAS[k.toUpperCase()] || LYR_ALIAS[k] || null; continue; }
    if (cur) (sec[cur] = sec[cur] || []).push(line);
  }
  const out = [];
  const snap = x => { const i = bs(beatT, x + .35); return i >= 0 && Math.abs(beatT[i] - x) < .5 ? beatT[i] : x; };
  const G = { '主歌1': 'v1', '主歌2': 'v2', '副歌A': 'ca', '副歌B': 'cb' };
  for (const k in sec) for (const [a, b] of LYR_SLOTS[k]) {
    const L = sec[k], n = L.length;
    L.forEach((s, i) => out.push([G[k] ? lineStart(G[k], a, b, i, n) : i ? snap(a + (b - a) * i / n) : a, 0, s]));
    if (out.length) out[out.length - 1][1] = b;
  }
  timed.sort((x, y) => x[0] - y[0]);
  timed.forEach((r, i) => out.push([r[0], i + 1 < timed.length ? Math.min(timed[i + 1][0], r[0] + 12) : r[0] + 8, r[1]]));
  out.sort((x, y) => x[0] - y[0]);
  for (let i = out.length - 1; i >= 0; i--) if (out[i][0] > SHANG[0] - .8 && out[i][0] < SHANG[1]) out.splice(i, 1); // 织浑天仪时只写《上邪》
  for (let i = 0; i < out.length; i++) if (!out[i][1]) out[i][1] = out[i + 1] ? out[i + 1][0] : out[i][0] + 6;
  // 行与行之间的段落末尾，最多再停留 3 秒
  for (let i = 0; i < out.length; i++) { const nx = out[i + 1] ? out[i + 1][0] : 1e9; out[i][1] = Math.min(Math.max(out[i][1], out[i][0] + 1.2), nx, out[i][0] + 14); }
  return out;
}
function setLyrics(txt) { LYR = parseLyrics(txt); lastT = -1; return LYR.length; }

function vtext(c, str, x, y, size, colr, a, font, gap = 1.22, bold = 0) {
  if (bold) { c.lineWidth = bold; c.lineJoin = 'round'; c.strokeStyle = rgba(colr, a); }
  const wm = font.match(/^(\d{3}) (.*)$/); c.font = wm ? `${wm[1]} ${size}px ${wm[2]}` : `${size}px ${font}`; c.fillStyle = rgba(colr, a); c.textAlign = 'center'; c.textBaseline = 'middle';
  let yy = y; // 加粗的竖排：标点只占半格
  [...str].forEach(ch => { if ('，,、。 '.includes(ch)) { if (ch !== ' ') c.fillText('，', x + size * .3, yy - size * .25 + (bold ? size * .12 : 0)); yy += size * gap * (bold ? .5 : 1); } else { if (bold) c.strokeText(ch, x, yy); c.fillText(ch, x, yy); yy += size * gap; } });
}
function seal(c, x, y, s, a, text = '圆满') {
  c.save(); c.globalAlpha = a; c.fillStyle = '#b8352a'; c.translate(x, y); c.rotate(-.03);
  c.beginPath(); c.roundRect ? c.roundRect(-s / 2, -s / 2, s, s, s * .08) : c.rect(-s / 2, -s / 2, s, s); c.fill();
  c.fillStyle = '#f4ead8'; c.font = `${s * .36}px "Ma Shan Zheng","STKaiti","KaiTi",serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text[0], s * .19, -s * .2); c.fillText(text[1], s * .19, s * .2); c.fillText('印', -s * .2, 0);
  c.restore();
}
const SERIF = '"Noto Serif SC","Songti SC","SimSun",serif', BRUSH = '"Ma Shan Zheng","STKaiti","KaiTi",serif';
function drawPoems(c, t, tc, list) {
  for (const [t0, t1, cols, src] of list) {
    if (t < t0 - .1 || t > t1 + .1) continue;
    const x0 = 1760, y0 = 150, sz = 30, gap = 52;
    cols.forEach((line, j) => {
      const a = ss(t0 + j * .35, t0 + j * .35 + 1.1, t) * (1 - ss(t1 - .9, t1, t));
      vtext(c, line, x0 - j * gap, y0, sz, tc, a * .9, SERIF, 1.32);
    });
    const a = ss(t0 + .8, t0 + 2, t) * (1 - ss(t1 - .9, t1, t));
    c.fillStyle = rgba(SUN, a * .85); c.beginPath(); c.arc(x0, y0 - 40, 3, 0, TAU); c.fill();
    const longest = Math.max(...cols.map(l => l.length));
    vtext(c, src, x0 - cols.length * gap + 6, y0 + longest * sz * 1.32 - src.length * 17 * 1.25 + 8, 17, tc, a * .6, SERIF, 1.25);
  }
}
function drawLyrics(c, t, tc) {
  const i = bs(LYR.map(r => r[0]), t);
  const x0 = 1760, y0 = 150;
  for (let j = Math.max(0, i - 1); j <= i + 1 && j < LYR.length; j++) {
    if (j < 0) continue;
    const [a, b, s] = LYR[j];
    const fin = ss(a - .08, a + .22, t), fout = 1 - ss(b + .35, b + .9, t);
    const shift = E(P(t, b - .06, b + .3)) * (j < i ? 1 : 0); // 下一句一进旋律就换
    const alpha = fin * fout * (1 - .62 * shift); if (alpha < .01) continue;
    const sz = s.length > 14 ? 26 : 30;
    vtext(c, s, x0 - 56 * shift, y0, sz, tc, alpha * .95, '700 ' + SERIF, 1.3);
    // 这一句正在唱：红点沿着字往下走
    if (t >= a && t < b) { const k = P(t, a, b); c.fillStyle = rgba(SUN, .85 * alpha); c.beginPath(); c.arc(x0 + sz * .82, y0 + k * (s.length - 1) * sz * 1.3, 2.6, 0, TAU); c.fill(); }
  }
}
// 织浑天仪那一段：不放歌词，只写《上邪》，整首直接出，加粗加大
const SHANG = [179.35, 201.3], SHANG_C = [['山无陵', 0, 0], ['江水为竭', 0, 3.5], ['冬雷震震', 0, 8], ['夏雨雪', 1, 0], ['天地合', 1, 3.5], ['乃敢与君绝', 1, 7]];
function drawShang(c, t, tc) {
  if (t < SHANG[0] - .1 || t > SHANG[1] + .1) return;
  const x0 = 1750, y0 = 150, sz = 46, lh = 1.26, gap = 84, out = 1 - ss(SHANG[1] - 1, SHANG[1], t);
  c.save(); tc = [118, 20, 30]; // 胭脂红墨，外面一圈暖金的光（光晕由 shadowGroup 垫在下面）
  SHANG_C.forEach(([str, col, k], j) => {
    const t0 = SHANG[0], a = ss(t0, t0 + .9, t) * out; if (a < .01) return;
    vtext(c, str, x0 - col * gap, y0 + k * sz * lh + (1 - E(P(t, t0, t0 + .9))) * 14, sz, tc, a * .96, '900 ' + SERIF, lh, 1.6);
  });
  const a = ss(SHANG[0] + .3, SHANG[0] + 1.2, t) * out;
  c.fillStyle = rgba(SUN, a * .9); c.beginPath(); c.arc(x0, y0 - 52, 4, 0, TAU); c.fill();
  vtext(c, '《上邪》', x0 - 2 * gap + 14, y0 + 11.5 * sz * lh - 3 * 22 * 1.25, 22, tc, a, '700 ' + SERIF, 1.1);
  c.restore();
}
function drawTitle(c, a, nt = 0) {
  vtext(c, '落日亲吻银光海', 470, 200, 74, mixC([43, 40, 44], [246, 240, 232], nt), a, BRUSH, 1.08); seal(c, 400, 760, 62, a * .95);
}
function drawText(c, t, st) {
  const tc = mixC([58, 52, 48], [250, 242, 230], st.night);
  shadowGroup(`rgba(46,22,30,${.6 * st.night})`, st.night > .01 ? 7 * scale * dpr : 0, () => { const c = ctx; c.save(); // 夜里字下面压一层暗影
    if (LYR.length) { drawLyrics(c, t, tc); drawPoems(c, t, tc, POEM_GAPS); }
    else drawPoems(c, t, tc, TEXT);
    c.restore(); });
  if (t > SHANG[0] - .1 && t < SHANG[1] + .1) shadowGroup('rgba(255,230,186,.95)', 11 * scale * dpr, () => drawShang(ctx, t, tc));
  const ta = (1 - ss(5.2, 6.3, t)) * ss(.4, 1.6, t);
  if (ta > .01) drawTitle(c, ta);
  const fa = ss(273.2, 276, t);
  if (fa > .01) drawTitle(c, fa, st.night);
}
// 歌词面板
{
  // 链接里 #ly= 带的歌词（base64url），只在本机读取并保存，不经过服务器
  try { const m = location.hash.match(/ly=([A-Za-z0-9_-]+)/); if (m) { const b = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); const txt = new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))); if (txt.trim()) localStorage.setItem('sunset-lyrics', txt); history.replaceState(null, '', location.pathname + location.search); } } catch (e) { }
  const box = document.getElementById('lyp'), ta = document.getElementById('lyt'), saved = localStorage.getItem('sunset-lyrics');
  const TEMPLATE = '[主歌1]\n\n[主歌2]\n\n[导歌]\n\n[副歌A]\n\n[副歌B]\n';
  ta.value = saved || TEMPLATE;
  if (saved) setLyrics(saved);
  else fetch('lyrics.txt').then(r => r.ok ? r.text() : '').then(s => { if (s && setLyrics(s)) ta.value = s; }).catch(() => { });
  const open = () => { box.classList.add('on'); ta.focus(); };
  window.__openLyrics = open;
  document.getElementById('ly').addEventListener('click', open);
  document.getElementById('lysave').addEventListener('click', () => { localStorage.setItem('sunset-lyrics', ta.value); const n = setLyrics(ta.value); box.classList.remove('on'); say(n ? `已载入 ${n} 句歌词` : '没有歌词，继续写诗'); });
  document.getElementById('lyclear').addEventListener('click', () => { ta.value = TEMPLATE; localStorage.removeItem('sunset-lyrics'); setLyrics(''); });
  document.getElementById('lyclose').addEventListener('click', () => box.classList.remove('on'));
  addEventListener('keydown', e => { if ((e.key === 'l' || e.key === 'L') && e.target !== ta && !box.classList.contains('on')) { e.preventDefault(); open(); } else if (e.key === 'Escape') box.classList.remove('on'); });
}
