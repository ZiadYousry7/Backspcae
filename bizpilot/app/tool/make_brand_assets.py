"""Builds BizPilot brand assets from docs/brand/logo-source.jpg.

- assets/brand/logo_mark.png      transparent logo (colour-to-alpha against the navy background)
- assets/brand/logo_part_{mint,sky,blue}.png  the three coloured pieces (same canvas) for the intro animation
- launcher / web icons: logo on the brand navy
Run from bizpilot/app:  python3 tool/make_brand_assets.py
"""
import json
import os
from statistics import median

from PIL import Image

SRC = '../docs/brand/logo-source.jpg'
BG = (0, 0, 38)
BOX = (330, 210, 692, 680)  # main logo (the small grey copy below is ignored)

im = Image.open(SRC).convert('RGB')
# Work at 2x: smoother anti-aliased edges for high-DPI screens and icons.
crop = im.crop(BOX)
crop = crop.resize((crop.width * 2, crop.height * 2), Image.LANCZOS)
W, H = crop.size
src = crop.load()


def unmix(p):
    """GIMP-style colour-to-alpha: smallest alpha that explains p over BG."""
    a = 0.0
    for c, b in zip(p, BG):
        if c > b:
            a = max(a, (c - b) / (255 - b))
        elif c < b:
            a = max(a, (b - c) / b)
    if a <= 0.0:
        return (0, 0, 0), 0.0
    f = tuple(max(0, min(255, round((c - (1 - a) * b) / a))) for c, b in zip(p, BG))
    return f, a


def sample(x0, y0, x1, y1):
    pts = [src[x, y] for x in range(x0 * 2, x1 * 2) for y in range(y0 * 2, y1 * 2)]
    return tuple(int(median(p[i] for p in pts)) for i in range(3))


MINT = sample(260, 20, 300, 40)    # top bowl
SKY = sample(20, 250, 45, 400)     # lower stem
BLUE = sample(250, 380, 300, 420)  # lower bowl
print('mint', '#%02X%02X%02X' % MINT, 'sky', '#%02X%02X%02X' % SKY, 'blue', '#%02X%02X%02X' % BLUE)
refs = {'mint': MINT, 'sky': SKY, 'blue': BLUE}
names = list(refs)

# 1) alpha everywhere; class only where the pixel is clearly inside a piece.
alpha = [[0.0] * W for _ in range(H)]
cls = [[-1] * W for _ in range(H)]
from collections import deque
q = deque()
for y in range(H):
    for x in range(W):
        f, a = unmix(src[x, y])
        a = 0.0 if a < 0.10 else min(1.0, (a - 0.10) / 0.82)
        alpha[y][x] = a
        if a > 0.75:
            k = min(range(3), key=lambda n: sum((u - v) ** 2 for u, v in zip(f, refs[names[n]])))
            cls[y][x] = k
            q.append((x, y, 0))
# 2) edge pixels take the class of the nearest solid pixel (no noisy colours, no ghosts).
while q:
    x, y, d = q.popleft()
    if d >= 5:
        continue
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        nx, ny = x + dx, y + dy
        if 0 <= nx < W and 0 <= ny < H and cls[ny][nx] == -1 and alpha[ny][nx] > 0:
            cls[ny][nx] = cls[y][x]
            q.append((nx, ny, d + 1))

# 3) drop tiny isolated specks (JPEG noise) per colour class.
seen = [[False] * W for _ in range(H)]
for y0 in range(H):
    for x0 in range(W):
        if seen[y0][x0] or cls[y0][x0] < 0:
            continue
        k = cls[y0][x0]
        comp = []
        dq = deque([(x0, y0)])
        seen[y0][x0] = True
        while dq:
            x, y = dq.popleft()
            comp.append((x, y))
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and 0 <= ny < H and not seen[ny][nx] and cls[ny][nx] == k:
                    seen[ny][nx] = True
                    dq.append((nx, ny))
        if len(comp) < 400:
            for x, y in comp:
                cls[y][x] = -1

out = Image.new('RGBA', (W, H))
parts = {k: Image.new('RGBA', (W, H)) for k in names}
o = out.load()
pp = {k: v.load() for k, v in parts.items()}
for y in range(H):
    for x in range(W):
        k = cls[y][x]
        if k < 0 or alpha[y][x] <= 0:
            continue
        rgba = refs[names[k]] + (round(alpha[y][x] * 255),)
        o[x, y] = rgba
        pp[names[k]][x, y] = rgba

bbox = out.getbbox()
pad = 10
bbox = (max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(W, bbox[2] + pad), min(H, bbox[3] + pad))
out = out.crop(bbox)
os.makedirs('assets/brand', exist_ok=True)
out.save('assets/brand/logo_mark.png', optimize=True)
for k, img in parts.items():
    img.crop(bbox).save(f'assets/brand/logo_part_{k}.png', optimize=True)
print('logo', out.size)

NAVY = BG


def icon(size, logo_ratio=0.58, radius_ratio=0.0, bg=NAVY):
    c = Image.new('RGBA', (size, size), bg + (255,))
    h = int(size * logo_ratio)
    w = int(out.width * h / out.height)
    logo = out.resize((w, h), Image.LANCZOS)
    c.alpha_composite(logo, ((size - w) // 2, (size - h) // 2))
    if radius_ratio:
        mask = Image.new('L', (size, size), 0)
        from PIL import ImageDraw
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=int(size * radius_ratio), fill=255)
        c.putalpha(mask)
    return c


# Web
icon(512).convert('RGB').save('web/icons/Icon-512.png')
icon(192).convert('RGB').save('web/icons/Icon-192.png')
icon(512, logo_ratio=0.46).convert('RGB').save('web/icons/Icon-maskable-512.png')
icon(192, logo_ratio=0.46).convert('RGB').save('web/icons/Icon-maskable-192.png')
icon(64, logo_ratio=0.7, radius_ratio=0.22).save('web/favicon.png')

# Android launcher icons
for d, s in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    p = f'android/app/src/main/res/mipmap-{d}/ic_launcher.png'
    if os.path.isdir(os.path.dirname(p)):
        icon(s, radius_ratio=0.0).convert('RGB').save(p)

# iOS app icons (sizes from the asset catalogue; iOS forbids alpha)
cat = 'ios/Runner/Assets.xcassets/AppIcon.appiconset'
if os.path.isdir(cat):
    meta = json.load(open(f'{cat}/Contents.json'))
    for img in meta['images']:
        if 'filename' not in img:
            continue
        pts = float(img['size'].split('x')[0])
        scale = int(img['scale'].replace('x', ''))
        icon(int(round(pts * scale))).convert('RGB').save(f"{cat}/{img['filename']}")

# Splash images (Android launch drawable + iOS launch image)
for d, s in {'mdpi': 96, 'hdpi': 144, 'xhdpi': 192, 'xxhdpi': 288, 'xxxhdpi': 384}.items():
    p = f'android/app/src/main/res/drawable-{d}'
    os.makedirs(p, exist_ok=True)
    h = s
    out.resize((int(out.width * h / out.height), h), Image.LANCZOS).save(f'{p}/splash_logo.png')
li = 'ios/Runner/Assets.xcassets/LaunchImage.imageset'
if os.path.isdir(li):
    for name, h in (('LaunchImage.png', 120), ('LaunchImage@2x.png', 240), ('LaunchImage@3x.png', 360)):
        out.resize((int(out.width * h / out.height), h), Image.LANCZOS).save(f'{li}/{name}')
print('icons done')
