#!/usr/bin/env python3
"""Closed Beta 0.2.3: 残り4種カード絵の合成。

ユーザーが立ち絵シート (image-8ca216ac.png) のカード絵流用を明示許可。
Beta 0.2.2 で抽出済みの透過立ち絵 assets/units/toy_u09〜u12.png を素材に、
絵本調の自作背景 (グラデーション＋星・紙片・ガーランド) へ合成して
カード絵窓比率 546x600 の assets/cards/art/toy_u09〜u12.png を生成する。
キャラクターの絵柄・色は改変しない (リサイズと配置のみ)。
正式背景素材の流用・改変はしない。
"""
import hashlib
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SS = 2  # supersample
W, H = 546 * SS, 600 * SS

CARDS = {
    # cardId: (name, top, mid, bottom, floor, accent, accent2, motif)
    "toy_u09": ("いたずら人形", (255, 243, 214), (252, 214, 170), (240, 178, 138),
                (222, 150, 108), (196, 74, 62), (58, 122, 120), "confetti"),
    "toy_u10": ("修理見習い", (255, 240, 210), (248, 210, 160), (233, 182, 128),
                (205, 152, 102), (176, 106, 58), (122, 92, 60), "gears"),
    "toy_u11": ("人形工房の見習い", (255, 238, 226), (250, 205, 196), (238, 176, 172),
                (214, 142, 140), (188, 96, 110), (96, 96, 140), "hearts"),
    "toy_u12": ("糸操りの人形師", (238, 224, 238), (216, 188, 218), (186, 152, 196),
                (150, 112, 160), (128, 52, 74), (240, 214, 150), "moon"),
}


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def star(draw, cx, cy, r, fill):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        rad = r if i % 2 == 0 else r * 0.45
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    draw.polygon(pts, fill=fill)


def gear(draw, cx, cy, r, fill):
    for i in range(8):
        ang = i * math.pi / 4
        x, y = cx + r * 0.92 * math.cos(ang), cy + r * 0.92 * math.sin(ang)
        draw.ellipse([x - r * 0.28, y - r * 0.28, x + r * 0.28, y + r * 0.28], fill=fill)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)
    draw.ellipse([cx - r * 0.42, cy - r * 0.42, cx + r * 0.42, cy + r * 0.42],
                 fill=(0, 0, 0, 0))


def heart(draw, cx, cy, s, fill):
    draw.ellipse([cx - s, cy - s * 0.9, cx, cy + s * 0.1], fill=fill)
    draw.ellipse([cx, cy - s * 0.9, cx + s, cy + s * 0.1], fill=fill)
    draw.polygon([(cx - s * 0.92, cy - s * 0.25), (cx + s * 0.92, cy - s * 0.25),
                  (cx, cy + s * 1.05)], fill=fill)


def background(spec, seed):
    name, top, mid, bottom, floor, accent, accent2, motif = spec
    img = Image.new("RGB", (W, H))
    px = img.load()
    for y in range(H):
        t = y / H
        c = lerp(top, mid, t / 0.55) if t < 0.55 else lerp(mid, bottom, (t - 0.55) / 0.45)
        for x in range(0, W, 4):
            for dx in range(4):
                if x + dx < W:
                    px[x + dx, y] = c
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    rng = random.Random(seed)

    # 中央の柔らかい光
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.08, H * 0.04, W * 0.92, H * 0.88], fill=(255, 252, 235, 120))
    ov.alpha_composite(glow.filter(ImageFilter.GaussianBlur(90 * SS // 2)))

    # 床 (下部バンド＋淡いダイヤ柄)
    floor_y = int(H * 0.82)
    d.rectangle([0, floor_y, W, H], fill=floor + (235,))
    d.rectangle([0, floor_y, W, floor_y + 3 * SS], fill=(255, 250, 235, 160))
    for row in range(3):
        yy = floor_y + int((row + 0.5) * (H - floor_y) / 3)
        for col in range(8):
            xx = int((col + (0.5 if row % 2 else 0)) * W / 7)
            s = 16 * SS
            d.polygon([(xx, yy - s // 2), (xx + s, yy), (xx, yy + s // 2), (xx - s, yy)],
                      fill=(255, 248, 230, 46))

    # ガーランド (上部2本)
    for gi, (y0, sag) in enumerate([(int(H * 0.015), int(H * 0.085)),
                                    (int(H * 0.075), int(H * 0.07))]):
        pts = []
        for i in range(41):
            t = i / 40
            pts.append((t * W, y0 + sag * 4 * t * (1 - t)))
        d.line(pts, fill=(120, 84, 60, 170), width=2 * SS)
        for i in range(9):
            t = (i + 0.5) / 9
            x, y = t * W, y0 + sag * 4 * t * (1 - t)
            col = accent if (i + gi) % 2 == 0 else accent2
            w, h = 17 * SS, 24 * SS
            d.polygon([(x - w, y), (x + w, y), (x, y + h)], fill=col + (215,))

    # モチーフ装飾 (控えめ・背景側)
    if motif == "confetti":
        for _ in range(46):
            x, y = rng.uniform(0, W), rng.uniform(H * 0.12, H * 0.8)
            col = rng.choice([accent, accent2, (232, 178, 84)])
            if rng.random() < 0.5:
                star(d, x, y, rng.uniform(5, 11) * SS, col + (150,))
            else:
                a = rng.uniform(0, math.pi)
                s = rng.uniform(6, 12) * SS
                d.line([x - s * math.cos(a), y - s * math.sin(a),
                        x + s * math.cos(a), y + s * math.sin(a)],
                       fill=col + (150,), width=3 * SS)
    elif motif == "gears":
        for (x, y, r) in [(0.13, 0.3, 34), (0.88, 0.24, 26), (0.9, 0.58, 40),
                          (0.1, 0.62, 24), (0.82, 0.42, 16)]:
            gear(d, W * x, H * y, r * SS, accent + (64,))
        for _ in range(26):
            star(d, rng.uniform(0, W), rng.uniform(H * 0.14, H * 0.78),
                 rng.uniform(4, 8) * SS, (255, 240, 200, 140))
    elif motif == "hearts":
        for _ in range(20):
            heart(d, rng.uniform(W * 0.05, W * 0.95), rng.uniform(H * 0.16, H * 0.78),
                  rng.uniform(6, 13) * SS, accent + (110,))
        for _ in range(24):
            star(d, rng.uniform(0, W), rng.uniform(H * 0.14, H * 0.78),
                 rng.uniform(4, 8) * SS, (255, 244, 220, 150))
    elif motif == "moon":
        # 三日月
        cx, cy, r = W * 0.84, H * 0.2, 34 * SS
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=accent2 + (225,))
        d.ellipse([cx - r * 0.45, cy - r * 1.05, cx + r * 1.25, cy + r * 0.8],
                  fill=lerp(mid, bottom, 0.25) + (255,))
        # 両脇のカーテン風ドレープ
        for side in (0, 1):
            for i in range(4):
                x = (i * 13 * SS) if side == 0 else W - i * 13 * SS
                d.line([x, 0, x + (26 * SS if side == 0 else -26 * SS), H * 0.86],
                       fill=accent + (70,), width=11 * SS)
        for _ in range(40):
            star(d, rng.uniform(0, W), rng.uniform(H * 0.1, H * 0.8),
                 rng.uniform(4, 9) * SS, (255, 240, 205, 165))

    # 紙片 (全種共通・控えめ)
    for _ in range(22):
        x, y = rng.uniform(0, W), rng.uniform(H * 0.12, H * 0.82)
        s = rng.uniform(5, 11) * SS
        a = rng.uniform(0, math.pi)
        pts = [(x + s * math.cos(a + k * math.pi / 2 + 0.4),
                y + s * 0.62 * math.sin(a + k * math.pi / 2 + 0.4)) for k in range(4)]
        d.polygon(pts, fill=(255, 250, 238, 92))

    img = Image.alpha_composite(img.convert("RGBA"), ov)

    # 紙の質感 (微細ノイズ) とビネット
    noise = Image.effect_noise((W // 2, H // 2), 14).resize((W, H)).convert("L")
    img = Image.blend(img, Image.merge("RGBA", (noise, noise, noise,
                                                Image.new("L", (W, H), 255))), 0.045)
    vig = Image.new("L", (W, H), 0)
    vd = ImageDraw.Draw(vig)
    vd.ellipse([-W * 0.25, -H * 0.2, W * 1.25, H * 1.15], fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(70 * SS // 2))
    dark = Image.new("RGBA", (W, H), (70, 40, 30, 255))
    img = Image.composite(img, Image.blend(img, dark, 0.22), vig)
    return img


def compose(card_id, spec):
    img = background(spec, seed=sum(card_id.encode()) * 7919)
    unit = Image.open(ROOT / f"assets/units/{card_id}.png").convert("RGBA")
    target_h = int(H * 0.89)
    scale = target_h / unit.height
    if unit.width * scale > W * 0.88:
        scale = W * 0.88 / unit.width
    unit = unit.resize((round(unit.width * scale), round(unit.height * scale)),
                       Image.LANCZOS)
    x = (W - unit.width) // 2
    feet_y = int(H * 0.96)
    y = feet_y - unit.height
    # 足元の柔らかい影
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sw = unit.width * 0.42
    sd.ellipse([W / 2 - sw, feet_y - 13 * SS, W / 2 + sw, feet_y + 13 * SS],
               fill=(60, 32, 24, 120))
    img.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(9 * SS)))
    img.alpha_composite(unit, (x, y))
    out = img.convert("RGB").resize((546, 600), Image.LANCZOS)
    path = ROOT / f"assets/cards/art/{card_id}.png"
    out.save(path, optimize=True)
    return path


def main():
    rows = []
    for card_id, spec in CARDS.items():
        path = compose(card_id, spec)
        src = ROOT / f"assets/units/{card_id}.png"
        rows.append({
            "cardId": card_id,
            "name": spec[0],
            "sourceStandee": f"assets/units/{card_id}.png",
            "sourceStandeeSha256": hashlib.sha256(src.read_bytes()).hexdigest(),
            "file": f"assets/cards/art/{card_id}.png",
            "size": [546, 600],
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        })
        print(card_id, rows[-1]["sha256"])
    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["beta023_card_art_20261221"] = {
        "date": "2026-12-21",
        "status": "provisional",
        "notes": (
            "Closed Beta 0.2.3 残り4種カード絵。ユーザーが立ち絵シート "
            "(image-8ca216ac.png、beta022_sheet1) のカード絵流用を明示許可したため、"
            "Beta 0.2.2 抽出済み透過立ち絵を素材に、絵本調の自作背景 "
            "(グラデーション＋星・紙片・ガーランド、正式背景素材の流用なし) へ合成し、"
            "足元影を置いた。キャラクターの絵柄・色は改変せずリサイズと配置のみ。"
            "処理は scripts/process-beta023-card-art.py で再現可能。"
            "正式採否未明示のため provisional、仮アイコンフォールバック維持。"
            "これで Beta 0.2 新規24種全てにカード絵が揃った。"
        ),
        "sheet": "assets/cards/reference/beta022_sheet1_toy_low_20261221.png",
        "cards": rows,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("manifest updated")


if __name__ == "__main__":
    main()
