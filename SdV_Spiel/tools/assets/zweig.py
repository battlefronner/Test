# Malt einen Fichtenzweig (Eigenbau) in das freie untere rechte Viertel von assets/tex/tanne.webp: python3 zweig.py <tanne.webp>
import sys, math, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
R = random.Random(7); K = 4; N = 512 * K
im = Image.new('RGBA', (N, N), (58, 70, 36, 0)); d = ImageDraw.Draw(im)
def nadeln(x, y, a, l, h):  # Trieb mit zweizeiligen Nadeln, Spitze heller
    n = int(l / 5); d.line([(x, y), (x + math.cos(a) * l, y + math.sin(a) * l)], fill=(74, 56, 38, 255), width=max(6, int(l / 34)))
    for i in range(n):
        t = i / n; px = x + math.cos(a) * l * t; py = y + math.sin(a) * l * t; ln = (30 + R.random() * 13) * (1 - 0.45 * t)
        for s in (-1, 1):
            b = a + s * (0.95 - 0.35 * t + R.uniform(-.16, .16)); f = h * (0.62 + 0.5 * t) * R.uniform(.72, 1.2)
            d.line([(px, py), (px + math.cos(b) * ln, py + math.sin(b) * ln)], fill=(int(98 * f), int(116 * f), int(62 * f), 255), width=7)
cx = N / 2; y0 = N * 0.985; L = N * 0.95
def trieb(x, y, a, l, h, tief):  # Seitentrieb mit Untertrieben
    if tief:
        m = max(2, int(l / 150))
        for i in range(m):
            t = 0.18 + 0.72 * i / m
            for s in (-1, 1): trieb(x + math.cos(a) * l * t, y + math.sin(a) * l * t, a + s * R.uniform(.55, .8), l * (0.36 * (1 - t) + 0.12) * R.uniform(.6, 1.25), h * R.uniform(.78, .95), 0)
    nadeln(x, y, a, l, h)
S = []
for i in range(11):
    t = 0.10 + 0.84 * i / 11
    for s in (-1, 1): S.append((t + R.uniform(-.015, .015), s))
for t, s in sorted(S): # breit unter der Mitte, spitz am Ende
    w = N * 0.52 * min(1, (t + 0.12) * 2.6) * (1 - t) ** 0.72 * R.uniform(.62, 1.08); trieb(cx, y0 - L * t, -math.pi / 2 + s * (1.12 - 0.42 * t), w, R.uniform(.72, .98), 1)
d.line([(cx, N), (cx, y0 - L * .9)], fill=(70, 52, 36, 255), width=20); d.line([(cx, N), (cx, y0 - L * .5)], fill=(70, 52, 36, 255), width=30); nadeln(cx, y0 - L * .55, -math.pi / 2, L * .53, 1.0)
s = np.asarray(im).astype(float); al = s[..., 3:]; q = s.reshape(512, K, 512, K, 4); a = q[..., 3].sum((1, 3)); c = (q[..., :3] * q[..., 3:]).sum((1, 3)) / np.maximum(a, 1)[..., None]
f = Image.fromarray(np.dstack([c, a / (K * K)]).astype('uint8'), 'RGBA'); leer = np.asarray(f)[..., 3] == 0; w = np.asarray(f).copy(); w[leer, :3] = (58, 70, 36)
T = Image.open(sys.argv[1]).convert('RGBA'); T.paste(Image.fromarray(w, 'RGBA'), (512, 512)); T.save(sys.argv[1], quality=90, method=6, exact=True); print('Deckung', round(float((w[..., 3] > 107).mean()), 3))
