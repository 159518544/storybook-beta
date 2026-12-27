#!/usr/bin/env python3
"""Phase 09 切符ポスト素材の配布用加工（再現用）。

入力（原本は assets/ticket-post/reference/ に保持、改変しない）:
  ticket_post_source_20261223.png       切符ポスト本体（透過PNG）
  ticket_pink_source_20261223.png       ピンクの切符（透過PNG）
  gift_garden_bg_source_20261223.png    絵本背景（薔薇・温室）
  garden_keeper_source_20261223.jpg     花園の管理人 立ち絵（白背景）
出力: assets/ticket-post/*.webp
加工は透過（管理人のみ境界接続の白背景除去）・トリミング・リサイズのみ。
絵柄・色は改変しない。正式採否未明示のため provisional。
"""
import hashlib
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(__file__), '..')
REF = os.path.join(ROOT, 'assets/ticket-post/reference')
OUT = os.path.join(ROOT, 'assets/ticket-post')
os.makedirs(OUT, exist_ok=True)


def save(img, name, results, quality=90):
    path = os.path.join(OUT, name + '.webp')
    img.save(path, 'WEBP', quality=quality, method=6)
    data = open(path, 'rb').read()
    results[name] = {
        'file': f'assets/ticket-post/{name}.webp',
        'size': list(img.size),
        'bytes': len(data),
        'sha256': hashlib.sha256(data).hexdigest(),
    }
    print(name, img.size, len(data), results[name]['sha256'])


def trimmed_rgba(src, width):
    img = Image.open(os.path.join(REF, src)).convert('RGBA')
    bbox = img.getchannel('A').getbbox()
    if bbox:
        img = img.crop(bbox)
    if img.width > width:
        img = img.resize((width, round(img.height * width / img.width)),
                         Image.LANCZOS)
    return img


def keeper_transparent(src, height):
    """純白背景を透過化する。

    背景は min(R,G,B)>242 の純白、衣装の白・レースはクリーム色で
    閾値未満のため不透明のまま残る（成分分析で確認済み。髪の間に
    閉じ込められた背景の白も除去できる）。縁は背景領域からの距離で
    2.5pxフェザーし、白フリンジを抑える。
    """
    rgb = np.array(Image.open(os.path.join(REF, src)).convert('RGB'))
    mn = rgb.min(axis=2).astype(int)
    mx = rgb.max(axis=2).astype(int)
    bg = (mn > 242) & ((mx - mn) < 18)
    dist = ndimage.distance_transform_edt(~bg)
    alpha = np.clip(dist / 2.5, 0, 1)
    rgba = np.dstack([rgb, (alpha * 255).astype(np.uint8)])
    img = Image.fromarray(rgba)
    bbox = img.getchannel('A').getbbox()
    if bbox:
        img = img.crop(bbox)
    if img.height > height:
        img = img.resize((round(img.width * height / img.height), height),
                         Image.LANCZOS)
    return img


def main():
    results = {}
    save(trimmed_rgba('ticket_post_source_20261223.png', 512),
         'ticket_post', results)
    save(trimmed_rgba('ticket_pink_source_20261223.png', 768),
         'ticket_pink', results)
    bg = Image.open(os.path.join(
        REF, 'gift_garden_bg_source_20261223.png')).convert('RGB')
    save(bg, 'gift_garden_bg', results, quality=85)
    save(keeper_transparent('garden_keeper_source_20261223.jpg', 1024),
         'garden_keeper', results)
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
