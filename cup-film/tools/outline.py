# Glyph outlines as polygons, shared by tagline.py and captions.py.
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
def load(files):
    global fonts; fonts = [TTFont(f) for f in files]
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
# contours -> [[outer, hole, ...], ...], every point through put()
def shapes(C, put):
    big = sorted(C, key=lambda c: -abs(area(c))); sgn = area(big[0]) > 0; outer = [c for c in big if (area(c) > 0) == sgn]; holes = [c for c in big if (area(c) > 0) != sgn]
    sh = [[put(o)] for o in outer]
    for h in holes:
        k = [j for j, o in enumerate(outer) if inside(h[0], o)]; sh[min(k, key=lambda j: abs(area(outer[j])))].append(put(h))
    return sh
# drop points that do not change the outline by more than e
def thin(c, e):
    def dp(a, b):
        (x0, y0), (x1, y1) = c[a], c[b]; l = ((x1-x0)**2 + (y1-y0)**2) ** .5 or 1e-9; m, k = 0, a
        for i in range(a + 1, b):
            d = abs((x1-x0)*(c[i][1]-y0) - (y1-y0)*(c[i][0]-x0)) / l if l > 1e-6 else ((c[i][0]-x0)**2 + (c[i][1]-y0)**2) ** .5
            if d > m: m, k = d, i
        return dp(a, k) + dp(k, b)[1:] if m > e else [c[a], c[b]]
    h = max(range(len(c)), key=lambda i: (c[i][0]-c[0][0])**2 + (c[i][1]-c[0][1])**2)
    r = dp(0, h) + dp(h, len(c) - 1)[1:]; return r if len(r) > 2 else c
