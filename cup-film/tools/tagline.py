# Outlines of the line under the school's name, taken from Noto Serif SC (SIL Open Font License 1.1).
# usage: python3 tools/tagline.py FONT_CJK.woff2 FONT_LATIN.woff2   (npm package @fontsource/noto-serif-sc, weight 700)
import sys, json, os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
TEXT, EM, HALF = '教育部直属•985平台•211工程•双一流建设高校', .078, .99
fonts = [TTFont(f) for f in sys.argv[1:]]
def outline(ch):
    for f in fonts:
        g = f.getBestCmap().get(ord(ch))
        if not g: continue
        s, u = f.getGlyphSet(), f['head'].unitsPerEm; pen = DecomposingRecordingPen(s); s[g].draw(pen); C, c, p = [], [], (0, 0)
        for op, a in pen.value:
            if op == 'moveTo': c = [a[0]]; p = a[0]
            elif op == 'lineTo': c.append(a[0]); p = a[0]
            elif op == 'curveTo':
                P = [p, *a]; n = 8; c += [tuple(sum(w * q[i] for w, q in zip(((1-t)**3, 3*t*(1-t)**2, 3*t*t*(1-t), t**3), P)) for i in (0, 1)) for t in ((k+1)/n for k in range(n))]; p = a[-1]
            elif op == 'qCurveTo':
                q = list(a); on = [((q[i][0]+q[i+1][0])/2, (q[i][1]+q[i+1][1])/2) for i in range(len(q)-2)] + [q[-1]]
                for b, e in zip(q[:-1], on): n = 6; c += [tuple((1-t)**2*p[i] + 2*t*(1-t)*b[i] + t*t*e[i] for i in (0, 1)) for t in ((k+1)/n for k in range(n))]; p = e
            elif op in ('closePath', 'endPath') and len(c) > 2:
                if abs(c[0][0]-c[-1][0]) + abs(c[0][1]-c[-1][1]) < 1e-6: c.pop()
                C.append([(x/u, y/u) for x, y in c])
        return C, s[g].width / u
    raise SystemExit('no glyph for ' + ch)
area = lambda c: sum(a[0]*b[1] - b[0]*a[1] for a, b in zip(c, c[1:] + c[:1])) / 2
def inside(p, c):
    r = False
    for a, b in zip(c, c[1:] + c[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1]) + a[0]: r = not r
    return r
out, x, items = [], 0, []
for ch in TEXT:
    if ch == '•': # drawn, so it always sits on the middle of the characters
        import math; r = .13; C, w = [[(.31 + r*math.cos(k*math.pi/16), .37 + r*math.sin(k*math.pi/16)) for k in range(32)]], .62
    else: C, w = outline(ch)
    items.append((C, x, w)); x += w
track = (2*HALF/EM - x) / (len(TEXT) - 1); print('tracking', round(track, 3), 'em')
for i, (C, x0, w) in enumerate(items):
    big = sorted(C, key=lambda c: -abs(area(c))); sgn = area(big[0]) > 0; outer = [c for c in big if (area(c) > 0) == sgn]; holes = [c for c in big if (area(c) > 0) != sgn]
    put = lambda c: [[round((px + x0 + i*track)*EM - HALF, 5), round(py*EM, 5)] for px, py in c]
    sh = [[put(o)] for o in outer]
    for h in holes:
        k = [j for j, o in enumerate(outer) if inside(h[0], o)]; sh[min(k, key=lambda j: abs(area(outer[j])))].append(put(h))
    out.append(sh)
f = os.path.join(os.path.dirname(__file__), '../assets/tagline.json'); json.dump(out, open(f, 'w'), separators=(',', ':')); print(len(out), 'glyphs', os.path.getsize(f), 'bytes')
