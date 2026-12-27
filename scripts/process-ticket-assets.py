#!/usr/bin/env python3
"""Phase 03.3E 切符売り場素材の切り出し・透過化（再現用）。

入力（原本は assets/cards/reference/ に保持）:
  ticket_sheet_20261221.png        切符6種＋金貨＋交換ポイント（RGBAシート）
  summon_machine_sheet_20261221.jpg 召喚機本体・回転歯車・魔力コア（白背景）
出力: assets/ticket-office/*.png（α≤12ノイズ除去＋トリミング。
      召喚機シートは白かぶり除去つき白背景透過化）
背景2点は無改変コピー（ticket_office_bg.png / summon_railway_bg.png）。
"""
import hashlib
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(__file__), '..')
REF = os.path.join(ROOT, 'assets/cards/reference')
OUT = os.path.join(ROOT, 'assets/ticket-office')
os.makedirs(OUT, exist_ok=True)

TICKET_NAMES = [  # (上段4・下段4) 読み順
    'ticket_gold', 'ticket_curse', 'ticket_phantom', 'ticket_reverse',
    'ticket_trial', 'ticket_summon', 'currency_gold', 'currency_exchange_point',
]
MACHINE_NAMES = ['summon_machine_body', 'summon_machine_ring', 'summon_machine_core']


def components(mask, min_area=3000):
    lab, _ = ndimage.label(mask)
    boxes = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if (lab[sl] == i).sum() > min_area:
            boxes.append((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop))
    # 読み順（行優先）: y中心が近いものを同じ行とみなす
    boxes.sort(key=lambda b: ((b[1] + b[3]) // 2 // 200, b[0]))
    return boxes


def save(img, name, results):
    path = os.path.join(OUT, name + '.png')
    img.save(path)
    data = open(path, 'rb').read()
    results[name] = {
        'file': f'assets/ticket-office/{name}.png',
        'size': list(img.size),
        'sha256': hashlib.sha256(data).hexdigest(),
    }
    print(name, img.size, results[name]['sha256'])


def main():
    results = {}
    # --- 切符シート（RGBA）: α≤12 を透明化してから成分ごとに切り出す ---
    sheet = np.array(Image.open(os.path.join(
        REF, 'ticket_sheet_20261221.png')).convert('RGBA'))
    sheet[sheet[:, :, 3] <= 12, 3] = 0
    boxes = components(sheet[:, :, 3] > 12, 2000)
    assert len(boxes) == 8, boxes
    for name, (x0, y0, x1, y1) in zip(TICKET_NAMES, boxes):
        crop = Image.fromarray(sheet[y0:y1, x0:x1])
        save(crop, name, results)

    # --- 召喚機シート（白背景JPG）: 白かぶり除去つき透過化 ---
    # α = clamp((250 - min(R,G,B)) / 60)。淡い発光は半透明になり、
    # 歯車内側の白・コア外周の白は透明になる。色は白で割って復元する。
    rgb = np.array(Image.open(os.path.join(
        REF, 'summon_machine_sheet_20261221.jpg')).convert('RGB')).astype(np.float64)
    alpha = np.clip((250.0 - rgb.min(axis=2)) / 60.0, 0, 1)
    alpha[alpha <= 12 / 255] = 0
    safe = np.maximum(alpha, 1e-6)
    color = np.clip((rgb - (1 - alpha)[..., None] * 255.0) / safe[..., None], 0, 255)
    rgba = np.dstack([color, alpha * 255]).astype(np.uint8)
    boxes = components(rgb.min(axis=2) < 235)
    assert len(boxes) == 3, boxes
    for name, (x0, y0, x1, y1) in zip(MACHINE_NAMES, boxes):
        crop = Image.fromarray(rgba[y0:y1, x0:x1])
        # トリミング（α>0 の範囲）
        bbox = crop.getchannel('A').getbbox()
        if bbox:
            crop = crop.crop(bbox)
        save(crop, name, results)
        results[name]['source_box'] = [int(x0), int(y0), int(x1), int(y1)]

    # 召喚機本体の円窓中心（濃紺領域の重心）を推定し、歯車・コアの
    # 中心合わせ座標として記録する（CSSでは中心基準で重ねる）。
    body = np.array(Image.open(os.path.join(
        OUT, 'summon_machine_body.png')).convert('RGBA')).astype(int)
    dark_blue = (body[:, :, 2] > 60) & (body[:, :, 0] < 60) & \
        (body[:, :, 1] < 80) & (body[:, :, 3] > 200)
    ys, xs = np.nonzero(dark_blue)
    # 円窓は上半分。中央付近の塊だけを使う
    sel = (ys < body.shape[0] * 0.6)
    cx, cy = xs[sel].mean(), ys[sel].mean()
    results['summon_machine_body']['window_center'] = [
        round(float(cx / body.shape[1]), 4), round(float(cy / body.shape[0]), 4)]
    print('window_center', results['summon_machine_body']['window_center'],
          'body size', body.shape[1], body.shape[0])

    for name in ['ticket_office_bg', 'summon_railway_bg']:
        path = os.path.join(ROOT, 'assets/backgrounds', name + '.png')
        data = open(path, 'rb').read()
        results[name] = {
            'file': f'assets/backgrounds/{name}.png',
            'size': list(Image.open(path).size),
            'sha256': hashlib.sha256(data).hexdigest(),
        }
        print(name, results[name]['size'], results[name]['sha256'])
    print(json.dumps(results, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
