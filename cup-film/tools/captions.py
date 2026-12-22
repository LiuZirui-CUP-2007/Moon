# Outlines for the captions beside each scene, taken from Zhuque Fangsong (SIL Open Font License 1.1).
# usage: python3 tools/captions.py ZhuqueFangsong-Regular.ttf   (npm package @fontpkg/zhuque-fangsong-technical-preview)
# The wording lives in assets/captions.json; run this again after changing it.
import sys, json, os
from outline import load, outline, shapes, thin
load(sys.argv[1:]); A = os.path.join(os.path.dirname(__file__), '../assets/')
cap = json.load(open(A + 'captions.json')); G = {}
for ch in sorted({c for q in cap['list'] for c in q[2] + q[3]}):
    C, w = outline(ch); X = [x for c in C for x, _ in c]; Y = [y for c in C for _, y in c]; cx, cy = (min(X) + max(X)) / 2, (min(Y) + max(Y)) / 2; ox, oy = .5 * cx + .25 * w, .5 * cy + .19  # between the ink's centre and the em box
    G[ch] = shapes([thin(c, .0022) for c in C], lambda c: [[round(x - ox, 3), round(y - oy, 3)] for x, y in c])
json.dump(G, open(A + 'captions-glyphs.json', 'w'), separators=(',', ':'), ensure_ascii=False); print(len(G), 'glyphs', os.path.getsize(A + 'captions-glyphs.json'), 'bytes')
