# Outlines of the line under the school's name, taken from Noto Serif SC (SIL Open Font License 1.1).
# usage: python3 tools/tagline.py FONT_CJK.woff2 FONT_LATIN.woff2   (npm package @fontsource/noto-serif-sc, weight 700)
import sys, json, os
from outline import load, outline, shapes
TEXT, EM, HALF = '教育部直属•985平台•211工程•双一流建设高校', .078, .99
load(sys.argv[1:])
out, x, items = [], 0, []
for ch in TEXT:
    if ch == '•': # drawn, so it always sits on the middle of the characters
        import math; r = .13; C, w = [[(.31 + r*math.cos(k*math.pi/16), .37 + r*math.sin(k*math.pi/16)) for k in range(32)]], .62
    else: C, w = outline(ch)
    items.append((C, x, w)); x += w
track = (2*HALF/EM - x) / (len(TEXT) - 1); print('tracking', round(track, 3), 'em')
for i, (C, x0, w) in enumerate(items):
    put = lambda c: [[round((px + x0 + i*track)*EM - HALF, 5), round(py*EM, 5)] for px, py in c]
    out.append(shapes(C, put))
f = os.path.join(os.path.dirname(__file__), '../assets/tagline.json'); json.dump(out, open(f, 'w'), separators=(',', ':')); print(len(out), 'glyphs', os.path.getsize(f), 'bytes')
