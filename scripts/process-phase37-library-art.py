#!/usr/bin/env python3
# Phase 37: ユーザー提供の星座画像（白背景）を透過化し、
# 魔法の国絵本の仮表紙（濃紺地＋星座）を生成する。原本は保持する。
import hashlib, json, shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC = Path('/home/hatch/workspace/user/media_library/image/image-f847f523.png')
REF = ROOT / 'assets/cards/reference/phase37_magic_constellation_source_20261225.png'
OUT = ROOT / 'assets/library/magic_constellation.png'
COVER = ROOT / 'assets/library/book_magic.png'
REF.parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(SRC, REF)

im = Image.open(SRC).convert('RGBA')
# 白背景透過: 白さ（min RGB）に応じて alpha を落とす。星の光芒は半透明で残る。
px = im.load()
w, h = im.size
for y in range(h):
    for x in range(w):
        r, g, b, a = px[x, y]
        m = min(r, g, b)
        # m>=248: 完全透過 / m<=200: 不透明 / 中間は線形
        alpha = 0 if m >= 248 else 255 if m <= 200 else int(255 * (248 - m) / 48)
        px[x, y] = (r, g, b, min(a, alpha))
mask = im.getchannel('A').point(lambda a: 255 if a > 12 else 0)
bbox = mask.getbbox()
im = im.crop(bbox)
im.save(OUT)

# 仮表紙: 濃紺グラデーション＋金枠＋背表紙線＋星座（provisional）
cw, ch = 471, 619
cover = Image.new('RGBA', (cw, ch), (24, 18, 58, 255))
d = ImageDraw.Draw(cover)
for y in range(ch):
    t = y / ch
    d.line([(0, y), (cw, y)], fill=(int(24 + 22 * t), int(18 + 10 * t), int(58 + 34 * t), 255))
d.rounded_rectangle([6, 6, cw - 7, ch - 7], radius=18, outline=(201, 162, 75, 255), width=4)
d.rounded_rectangle([18, 18, cw - 19, ch - 19], radius=12, outline=(201, 162, 75, 160), width=2)
d.line([(44, 10), (44, ch - 10)], fill=(201, 162, 75, 200), width=3)
const = im.copy()
const.thumbnail((cw - 76, ch - 160), Image.LANCZOS)
cover.alpha_composite(const, ((cw - const.width) // 2 + 16, (ch - const.height) // 2))
cover.save(COVER)

for p in (REF, OUT, COVER):
    data = p.read_bytes()
    print(json.dumps({'file': str(p.relative_to(ROOT)),
                      'size': list(Image.open(p).size),
                      'sha256': hashlib.sha256(data).hexdigest()}))
print('cropBox', list(bbox))
