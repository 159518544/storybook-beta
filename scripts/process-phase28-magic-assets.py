#!/usr/bin/env python3
# Phase 28 魔法の国素材差し替え: 天穹の魔導宮背景 / 禁書保管庫背景（高解像度）/
# マップ施設アイコン7点 / 魔導書座。加工は透過縁整形・トリミング・リサイズ・
# WebP化のみで絵柄・色は改変しない。原本は assets/cards/reference/ に無加工保持。
import hashlib, json, shutil
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / 'user' / 'media_library' / 'image'
REF = ROOT / 'assets' / 'cards' / 'reference'
REF.mkdir(parents=True, exist_ok=True)

def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()

def keep_original(src_name, ref_name):
    dst = REF / ref_name
    if not dst.exists():
        shutil.copyfile(SRC / src_name, dst)
    return dst

def clean_alpha(im):
    """alpha<=12 を除去し 0..255 へリマップ（縁整形のみ）。"""
    im = im.convert('RGBA')
    a = np.array(im)[:, :, 3].astype(np.float32)
    a = np.clip((a - 12) * 255.0 / (255 - 12), 0, 255).astype(np.uint8)
    out = np.array(im); out[:, :, 3] = a
    return Image.fromarray(out, 'RGBA')

def trim(im, pad=4):
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 0)
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, im.width)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, im.height)
    return im.crop((x0, y0, x1, y1)), [int(x0), int(y0), int(x1), int(y1)]

manifest = {
    'date': '2026-12-25', 'status': 'provisional',
    'notes': ('Phase 28 魔法の国素材差し替え。天穹の魔導宮・戦闘背景（第4・5階層、pending解消）／'
              '禁書保管庫・戦闘背景（第2・3階層、高解像度版へ差し替え）／マップ施設アイコン7点／'
              '魔導書座。加工は透過縁整形・トリミング・リサイズ・WebP化のみで絵柄・色は改変していない。'
              '原本は assets/cards/reference/phase28_*_source_20261225.* に無加工保持。'
              '素材一覧⑥限定ガチャバナー「禁書に刻まれた叡智」の画像は未添付のため、'
              'バナー名のみ変更し画像は現行維持。'
              '加工スクリプト: scripts/process-phase28-magic-assets.py'),
    'backgrounds': [], 'mapFacilities': [], 'constellation': None,
    'gachaBanner': {'name': '禁書に刻まれた叡智', 'image': None,
                    'status': 'pending', 'note': 'バナー画像は未添付のため現行表示維持'},
}

# --- 戦闘背景2点（WebP化のみ） ---
for src_name, ref_name, out_rel, asset_id, name, floors in [
    ('image-2abe54e8.png', 'phase28_celestial_palace_bg_source_20261225.png',
     'assets/backgrounds/magic_celestial_palace_battle_v1.webp',
     'bg.magic-celestial-palace', '天穹の魔導宮', [4, 5]),
    ('image-2cce6458.jpg', 'phase28_forbidden_archive_bg_source_20261225.jpg',
     'assets/backgrounds/magic_forbidden_archive_battle_v2.webp',
     'bg.magic-forbidden-archive', '禁書保管庫', [2, 3]),
]:
    ref = keep_original(src_name, ref_name)
    im = Image.open(SRC / src_name).convert('RGB')
    out = ROOT / out_rel
    im.save(out, 'WEBP', quality=88)
    manifest['backgrounds'].append({
        'assetId': asset_id, 'name': name, 'floors': floors, 'status': 'provisional',
        'sourceFile': src_name, 'reference': f'assets/cards/reference/{ref_name}',
        'referenceSha256': sha(ref), 'sourceSize': list(im.size),
        'method': 'WebP化のみ（quality 88、リサイズなし）',
        'file': out_rel, 'size': list(im.size), 'sha256': sha(out)})

# --- マップ施設アイコン7点（連結成分抽出） ---
FACILITIES = [  # (assetId, 施設名, マス種類, 出力ファイル)
    ('map.facility.magic-town', '学院街', 'battle', 'facility_magic_town.png'),
    ('map.facility.magic-tower', '禁忌の研究塔', 'elite', 'facility_magic_tower.png'),
    ('map.facility.magic-lab', '魔法研究室', 'event', 'facility_magic_lab.png'),
    ('map.facility.magic-chest', '魔導宝箱', 'chest', 'facility_magic_chest.png'),
    ('map.facility.magic-spring', '魔力の泉', 'rest', 'facility_magic_spring.png'),
    ('map.facility.magic-archive', '禁書保管庫', 'midboss', 'facility_magic_archive.png'),
    ('map.facility.magic-palace', '天穹の魔導宮', 'finalboss', 'facility_magic_palace.png'),
]
ref = keep_original('image-f6e2a810.png', 'phase28_map_facilities_source_20261225.png')
sheet = Image.open(SRC / 'image-f6e2a810.png').convert('RGBA')
a = np.array(sheet)[:, :, 3]
lab, n = ndimage.label(a > 12)
comps = []
for i, s in enumerate(ndimage.find_objects(lab), 1):
    area = int((lab[s] == i).sum())
    if area > 200:
        comps.append((s[1].start, s[0].start, s[1].stop, s[0].stop))
assert len(comps) == 7, f'施設アイコン成分 {len(comps)} != 7'
# 上段（y中心<シート高さ/2）を左→右、下段を左→右
mid = sheet.height / 2
ordered = (sorted([c for c in comps if (c[1] + c[3]) / 2 < mid], key=lambda c: c[0]) +
           sorted([c for c in comps if (c[1] + c[3]) / 2 >= mid], key=lambda c: c[0]))
for (asset_id, name, node_type, fname), box in zip(FACILITIES, ordered):
    crop = clean_alpha(sheet.crop(box))
    crop, _ = trim(crop)
    if max(crop.size) > 512:
        k = 512 / max(crop.size)
        crop = crop.resize((round(crop.width * k), round(crop.height * k)),
                           Image.LANCZOS)
    out = ROOT / 'assets' / 'constellation' / fname
    crop.save(out)
    manifest['mapFacilities'].append({
        'assetId': asset_id, 'name': name, 'nodeType': node_type,
        'status': 'provisional', 'sourceFile': 'image-f6e2a810.png',
        'reference': 'assets/cards/reference/phase28_map_facilities_source_20261225.png',
        'referenceSha256': sha(ref), 'sourceSize': list(sheet.size),
        'method': '連結成分抽出＋透過縁整形＋トリミング＋512pxリサイズ',
        'cropBox': [int(v) for v in box],
        'file': f'assets/constellation/{fname}', 'size': list(crop.size),
        'sha256': sha(out)})

# --- 魔導書座（星座） ---
ref = keep_original('image-f847f523.png', 'phase28_magic_book_constellation_source_20261225.png')
im = clean_alpha(Image.open(SRC / 'image-f847f523.png'))
im, box = trim(im)
if im.width > 1400:
    k = 1400 / im.width
    im = im.resize((1400, round(im.height * k)), Image.LANCZOS)
out = ROOT / 'assets' / 'constellation' / 'magic_book_constellation.png'
im.save(out)
manifest['constellation'] = {
    'assetId': 'constellation.magic-book', 'name': '魔導書座',
    'status': 'provisional', 'sourceFile': 'image-f847f523.png',
    'reference': 'assets/cards/reference/phase28_magic_book_constellation_source_20261225.png',
    'referenceSha256': sha(ref), 'method': '透過縁整形＋トリミング＋幅1400pxリサイズ',
    'cropBox': box, 'file': 'assets/constellation/magic_book_constellation.png',
    'size': list(im.size), 'sha256': sha(out)}

mpath = ROOT / 'assets' / 'asset_manifest.json'
data = json.loads(mpath.read_text(encoding='utf-8'))
data['phase28_magic_assets_20261225'] = manifest
mpath.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n',
                 encoding='utf-8')
print(json.dumps(manifest, ensure_ascii=False, indent=1))
