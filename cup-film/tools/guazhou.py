# The real ground around the twin-tower plant near Guazhou, Gansu (40.597 N, 96.464 E), for src/scenes/solar.js.
# usage: python3 tools/guazhou.py cache-folder [preview.jpg]      needs numpy scipy opencv-python rasterio; downloads about 200 MB of free Sentinel-2 data the first time
# 1  every cloudless pass of August to October 2026 is laid over the others and the picture that explains all of them is solved for: twice as sharp as any one, and nothing invented
# 2  what five metres still cannot show is drawn in: gravel and rills along the way the water ran, lane lines, rails, rows of solar panels
# 3  the mirror field itself is cleared, because the film draws its own there, perfectly round; the slivers of the real one that stick out are covered with the ground next to them
import os, re, sys, urllib.request, numpy as np, cv2, rasterio
from concurrent.futures import ThreadPoolExecutor
from rasterio.windows import Window
from scipy import ndimage as nd
from scipy.interpolate import PchipInterpolator
A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/'); C = sys.argv[1]; os.makedirs(C, exist_ok=True); cv2.setNumThreads(1)
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='3', GDAL_HTTP_TIMEOUT='25')
S3 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/'; P = 'sentinel-s2-l2a-cogs/47/T/'; BANDS = ('B04', 'B03', 'B02'); E0, N0 = 285320., 4496340.  # all pixel numbers below: 10 m pixels, (800, 800) at this UTM 47N point
C0, R0, W, H, K = 150, 390, 1320, 672, 2  # the window that is solved for, and how much finer
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
def pmap(f, L, n=4):
    with ThreadPoolExecutor(n) as ex: return list(ex.map(f, L))
def band(tile, name, b, c, r, w, h, ov=None):
    f = 2 if ov is not None else 1
    with rasterio.open(f'{S3}{P}{tile}/2026/{int(name.split("_")[2][4:6])}/{name.replace("47TKF", "47T" + tile)}/{b}.tif', **({} if ov is None else {'overview_level': ov})) as d: rr, cc = d.index(E0, N0); return d.read(1, window=Window(cc - (800 - c) // f, rr - (800 - r) // f, w, h), boundless=True, fill_value=0)
def solve():
    names = [n for m in (8, 9, 10) for n in sorted(set(re.findall(r'S2[ABC]_47TKF_\d+_\d_L2A', urllib.request.urlopen(f'{S3}?list-type=2&delimiter=/&prefix={P}KF/2026/{m}/', timeout=30).read().decode()))) if n.split('_')[2] <= '20261020']
    q = pmap(lambda a: band('KF', a[0], a[1], C0, R0, W, H), [(n, b) for n in names for b in BANDS], 16); F = [np.stack(q[i * 3:i * 3 + 3], -1).astype(np.float32) / 1e4 for i in range(len(names))]; F = [f for f in F if (f > 0).all()]
    mid = np.median(np.stack(F), 0); lo = blur(mid, 14); hp = lambda a: (lambda l: l - blur(l, 5))(np.log(np.clip(a.mean(-1), .02, 2))); base, win = hp(mid), cv2.createHanningWindow((W, H), cv2.CV_32F)
    def look(f): q = (blur(f, 14) / lo).mean(-1); (dx, dy), ok = cv2.phaseCorrelate(base * win, (hp(f) * win).astype(np.float32)); return (np.abs(q / np.median(q) - 1) > .10).mean(), ok, dx, dy  # cloud, likeness, shift
    M = pmap(look, F); use = sorted((i for i, m in enumerate(M) if m[0] < .02 and m[1] > .3), key=lambda i: -M[i][1])[:24]; sx, sy = np.median([M[i][2] for i in use]), np.median([M[i][3] for i in use])
    Y = [(np.clip(F[i] * (lo / blur(F[i], 14)), .005, 1.5), M[i][2] - sx, M[i][3] - sy) for i in use]; print(len(use), 'of', len(names), 'passes')
    up = lambda y, dx, dy: cv2.warpAffine(y, np.float32([[1 / K, 0, .5 / K - .5 + dx], [0, 1 / K, .5 / K - .5 + dy]]), (W * K, H * K), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    down = lambda x, dx, dy: cv2.warpAffine(x, np.float32([[K, 0, K * (.5 - dx) - .5], [0, K, K * (.5 - dy) - .5]]), (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
    X = np.median(np.stack(pmap(lambda q: up(*q), Y)), 0).astype(np.float32)
    for _ in range(14):
        B = blur(X, 1.05)
        def miss(q): d = q[0] - down(B, q[1], q[2]); s = 1.48 * np.median(np.abs(d)) + 1e-4; return up(d * np.clip(3.2 - np.abs(d) / s, 0, 1), q[1], q[2])
        g = sum(pmap(miss, Y)) / len(Y); dx, dy = np.diff(X, axis=1, append=X[:, -1:]), np.diff(X, axis=0, append=X[-1:]); tx, ty = dx / np.sqrt(dx * dx + 4e-5), dy / np.sqrt(dy * dy + 4e-5); X = np.clip(X + 1.7 * g + .00035 * (tx - np.roll(tx, 1, 1) + ty - np.roll(ty, 1, 0)), .005, 1.5)
    return X.astype(np.float32)
def around():
    q = pmap(lambda a: band(a[0], 'S2C_47TKF_20260912_0_L2A', a[1], -800, -800, 1600, 1600, 0), [(t, b) for t in ('KF', 'KE') for b in BANDS], 6); a, b = [np.stack(q[i:i + 3], -1).astype(np.float32) / 1e4 for i in (0, 3)]; return np.where(a > 0, a, b)
def keep(name, f): f_ = os.path.join(C, name); os.path.exists(f_) or np.save(f_, f()); return np.load(f_)
X, far = keep('ground.npy', solve), keep('around.npy', around); print(X.shape, far.shape, 'missing', float((far <= 0).mean()))

# --- into the emblem's frame: the two towers lie on the line through the ring centres, a little south of them
CL, CR, RR, DROP = complex(-.1922, .0483), complex(.1931, .0125), .2475, .022j; tl, tr = complex(751.5, -721), complex(866.5, -725); a = (CR - CL) / (tr - tl); b = CL - DROP - a * tl
S = lambda c, r: a * (np.asarray(c) - 1j * np.asarray(r)) + b; hx, hy = lambda c: (c - C0 + .5) * K - .5, lambda r: (r - R0 + .5) * K - .5
def grid(x, y, k): w, h = round(2 * x * k), round(2 * y * k); U, V = np.meshgrid(-x + (np.arange(w) + .5) / k, y - (np.arange(h) + .5) / k); Z = U + 1j * V; z = (Z - b) / a; return z.real.astype(np.float32), (-z.imag).astype(np.float32), Z
KN, XN, YN = 768, 2.0, .92; mx, my, Z = grid(XN, YN, KN); im = np.clip(cv2.remap(X, hx(mx), hy(my), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), .01, 1.2); h, w = im.shape[:2]
# --- clear the field
poly = np.array([(1017, 600), (1020, 640), (1035, 675), (1075, 700), (1130, 722), (1180, 733), (1212, 738), (1212, 772), (1395, 782), (1440, 748), (1480, 738), (1520, 722), (1550, 690), (1562, 640), (1560, 590), (1540, 545), (1500, 510), (1450, 494), (1390, 490), (1340, 500), (1290, 520), (1250, 497), (1190, 480), (1130, 482), (1080, 505), (1040, 545)]) * 1.025
z = S(C0 + (poly[:, 0] + .5) / K - .5, R0 + (poly[:, 1] + .5) / K - .5); px = lambda z: np.round(np.stack([(np.real(z) + XN) * KN, (YN - np.imag(z)) * KN], -1)).astype(np.int32); M = np.zeros((h, w), np.uint8); cv2.fillPoly(M, [px(z)], 1); M = cv2.dilate(M, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
at = lambda u, v: tuple(map(int, px(S(C0 + u * 1.025 / K, R0 + v * 1.025 / K)))); cv2.circle(M, at(1045, 694), 20, 1, -1)  # a round pond on the rim
gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32)); ux, uy = at(1024, 931); m = blur((np.hypot(gx - ux, gy - uy) < 46).astype(np.float32), 5)[..., None]; im = im * (1 - m) + np.roll(im, (-6, 112), (0, 1)) * m  # a lined ditch that looks just like a mouse pointer
ring = np.minimum(abs(Z - CL), abs(Z - CR)) - RR; M[ring < .002] = 1
iy, ix = nd.distance_transform_edt(M, return_distances=False, return_indices=True); fill = cv2.remap(im, 2 * blur(ix.astype(np.float32), 6) - gx, 2 * blur(iy.astype(np.float32), 6) - gy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
m = blur(M.astype(np.float32), 2.)[..., None]; im = im * (1 - m) + fill * m; inner = np.clip(-ring / .012, 0, 1)[..., None].astype(np.float32); im = im * (1 - inner) + np.median(im[M < 1], 0) * .80 * inner
# --- take the haze out: more contrast around the local tone, and one brightness for the scene to rely on
l = np.log(im); lo = blur(l, 90); im = np.exp(lo + 1.32 * (l - lo) - .35 * (lo - lo.mean((0, 1)))); gain = .20 / np.median(im.mean(-1)); im = np.clip(im * gain, .008, 1.)
# --- gravel and rills
lum = np.log(im.mean(-1)); q = blur(lum, 1.8); dx, dy = cv2.Sobel(q, cv2.CV_32F, 1, 0), cv2.Sobel(q, cv2.CV_32F, 0, 1); a1, a2, a3 = [blur(v, 10) for v in (dx * dx, dy * dy, dx * dy)]; th = (.5 * np.arctan2(2 * a3, a1 - a2) + np.pi / 2).astype(np.float32); coh = np.sqrt((a1 - a2) ** 2 + 4 * a3 ** 2) / (a1 + a2 + 1e-9)
vx, vy = np.cos(th), np.sin(th); R = np.random.default_rng(5); noise = R.normal(size=(h, w)).astype(np.float32); n1 = blur(noise, .9)
def comb(sg):
    acc, px, py, ux, uy = np.zeros_like(n1), gx.copy(), gy.copy(), sg * vx, sg * vy
    for i in range(14): acc += cv2.remap(n1, px, py, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT) * (1 - i / 16.); ex, ey = cv2.remap(vx, px, py, cv2.INTER_LINEAR), cv2.remap(vy, px, py, cv2.INTER_LINEAR); s = np.sign(ex * ux + ey * uy); ux, uy = s * ex, s * ey; px += ux * 1.3; py += uy * 1.3
    return acc
acc = sum(pmap(comb, (1, -1))); acc /= acc.std(); hp = lum - blur(lum, 7); loc = np.sqrt(blur(hp * hp, 11)); grit = noise - blur(noise, 1.1); grit /= grit.std(); im *= np.exp(acc * np.clip(coh * 1.3, .25, 1) * np.clip(loc * .30, .010, .035) + grit * (.014 + .06 * loc))[..., None]
# --- roads and rails, traced on the picture and drawn sharp.  First column: points along them, found by eye; they are pulled onto the darkest or brightest line nearby
L = X.mean(-1)
def snap(P, dark, n=160, far=3.):
    P = np.array(P, float) / 2 + (370, 550); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; u = np.linspace(0, d[-1], n); c, r = PchipInterpolator(d, P[:, 0])(u), PchipInterpolator(d, P[:, 1])(u); tx, ty = np.gradient(c), np.gradient(r); t = np.hypot(tx, ty); nx, ny = -ty / t, tx / t
    off = np.linspace(-far, far, 49); V = nd.gaussian_filter1d(np.stack([nd.map_coordinates(L, [hy(r + o * ny), hx(c + o * nx)], order=1, mode='nearest') for o in off]), 3, axis=1); o = nd.gaussian_filter1d(nd.median_filter(off[V.argmin(0) if dark else V.argmax(0)], 11), 3); return S(c + o * nx, r + o * ny)
def line(P, wd, col, al, off=0.):
    global im
    t = np.gradient(P); Q = P + 1j * t / abs(t) * off; q = np.stack([(Q.real + XN) * KN, (YN - Q.imag) * KN], -1); m = np.zeros((h * 2, w * 2), np.uint8); cv2.polylines(m, [np.round(q * 32).astype(np.int32)], False, 255, max(1, round(wd * KN * 2)), cv2.LINE_AA, 4); m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255 * al; im = im * (1 - m) + np.array(col, np.float32) * m
G312 = snap([(1060, -10), (1070, 0), (1165, 70), (1250, 150), (1420, 290), (1560, 420), (1720, 560), (1900, 712)], False); G30 = snap([(-440, 672), (-338, 690), (-184, 730), (-60, 742), (72, 736), (230, 707), (440, 688), (560, 686), (680, 700), (800, 730), (930, 765), (1040, 780), (1190, 782), (1260, 792), (1360, 835), (1450, 868), (1560, 880), (1720, 890), (1900, 898)], True)
RAIL = [snap(p, True) for p in ([(-440, 776), (-184, 791), (20, 802), (230, 797), (430, 783), (540, 777), (650, 785), (780, 804), (930, 820), (1100, 828), (1230, 838), (1350, 860), (1480, 895), (1600, 935), (1720, 962), (1900, 1005)], [(42, 804), (134, 812), (360, 822), (700, 838), (900, 848), (1100, 856), (1200, 858), (1330, 882), (1480, 920), (1600, 955), (1720, 990)])]
line(G312, .0034, (.27, .25, .22), .85); line(G312, .0006, (.46, .44, .39), .7)
for o in (-.0046, .0046): line(G30, .0048, (.082, .082, .087), .80, o); line(G30, .0006, (.33, .32, .30), .7, o); [line(G30, .0006, (.36, .35, .33), .7, o + s) for s in (-.0024, .0024)]
for k, p in enumerate(RAIL):
    line(p, (.0070, .0044)[k], (.085, .072, .062), .7); [line(p, .0008, (.30, .28, .26), .7, o) for o in ((-.0014, .0014), (0.,))[k]]
# --- rows of solar panels, wherever the picture is as dark as panels inside the real array
c0 = im.mean(-1); base = np.median(c0); box = (mx > 304) & (mx < 508) & (my > 478) & (my < 612); dk = np.clip((base * .92 - blur(c0, 1.6)) / (base * .18), 0, 1) * box; row = np.clip(1.6 - np.abs(np.mod(my * 10, 14.) - 7) / 2.6, 0, 1); m = (dk * row).astype(np.float32)[..., None] * .62; im = im * (1 - m) + np.array((.030, .046, .092), np.float32) * m
def save(n, v, q): cv2.imwrite(A + n, (np.clip(v / .6, 0, 1) ** .5 * 255 + .5).astype(np.uint8)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_OPTIMIZE, 1, cv2.IMWRITE_JPEG_PROGRESSIVE, 1]); print(n, v.shape, os.path.getsize(A + n) // 1024, 'KB')
save('guazhou-near.jpg', im, 82)
# --- and everything further out, from one clear pass: only a turned view ever sees it
mx, my, Z = grid(5.12, 5.12, 150); o = np.clip(cv2.remap(far, (mx - 800) / 2 + 800, (my - 800) / 2 + 800, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT), .008, 1.2); l = np.log(o); lo = blur(l, 18); o = np.exp(lo + 1.32 * (l - lo) - .35 * (lo - lo.mean((0, 1)))); s = [slice(768 - 120, 768 + 120), slice(768 - 270, 768 + 270)]
t = cv2.resize(im, (600, 276), interpolation=cv2.INTER_AREA)[138 - 120:138 + 120, 300 - 270:300 + 270]; o *= np.median(t, (0, 1)) / np.median(o[s[0], s[1]], (0, 1)); save('guazhou-wide.jpg', np.clip(o, .008, 1), 76)
if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], (np.clip(im * 1.9, 0, 1) ** .6 * 255).astype(np.uint8)[..., ::-1])
