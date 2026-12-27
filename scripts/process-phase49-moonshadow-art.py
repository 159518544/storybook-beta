#!/usr/bin/env python3
"""Phase 49 月影の国カード絵・ロゼリア立ち絵差し替え。

ユーザー提供シート4点（各3列×2行、1点は右下空白）から N01〜N10・
R01〜R10 のカード絵23点（N05/R01/R05は昼夜両形態）を象限分割し、
境界4px内側基準でカード絵窓546x600へ中心クロップ＋リサイズのみ。
ロゼリア立ち絵シート（左=通常・右=覚醒、透過済み）は2分割＋
alphaトリミングのみ。絵柄・色改変、背景合成、透過化は行わない。
原本は assets/cards/reference/ と assets/characters/source/ に無加工保持し、
assets/asset_manifest.json に phase49_moonshadow_art_20261226 を追加する。
盤面用立ち絵はカード絵を流用しない既存方針のため未登録（pending維持）。
"""
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path.home() / "workspace/user/media_library/image"
ART_DIR = ROOT / "assets/cards/art"
REF_DIR = ROOT / "assets/cards/reference"
CHAR_DIR = ROOT / "assets/characters"
CHAR_SRC_DIR = CHAR_DIR / "source"
MANIFEST = ROOT / "assets/asset_manifest.json"
TARGET_W, TARGET_H, INSET = 546, 600, 4

# sheet: (file, [(col,row,出力名,cardId,カード名,形態),...]) 空白象限は含めない
SHEETS = [
    ("image-58e99399.png", [
        (0, 0, "moon_n07", "moon_n07", "血の魔弾", None),
        (1, 0, "moon_n08", "moon_n08", "月明かりの祝福", None),
        (2, 0, "moon_n09", "moon_n09", "夜の訪れ", None),
        (0, 1, "moon_n10", "moon_n10", "朝焼けの祈り", None),
        (1, 1, "moon_n05_night", "moon_n05", "王都の使用人", "night"),
        # (2,1) 空白・使用しない
    ]),
    ("image-416a7278.jpg", [
        (0, 0, "moon_n01", "moon_n01", "夜に怯える街の少女", None),
        (1, 0, "moon_n02", "moon_n02", "白銀の見習い騎士", None),
        (2, 0, "moon_n03", "moon_n03", "紅月のコウモリ", None),
        (0, 1, "moon_n04", "moon_n04", "血に飢えた眷属", None),
        (1, 1, "moon_n05_day", "moon_n05", "王都の使用人", "day"),
        (2, 1, "moon_n06", "moon_n06", "薔薇園の庭師", None),
    ]),
    ("image-fce5b5ee.jpg", [
        (0, 0, "moon_r01_day", "moon_r01", "薔薇園の令嬢", "day"),
        (1, 0, "moon_r02", "moon_r02", "白銀の聖騎士", None),
        (2, 0, "moon_r03", "moon_r03", "紅月の狩人", None),
        (0, 1, "moon_r04", "moon_r04", "血晶の管理人", None),
        (1, 1, "moon_r05_day", "moon_r05", "仮面の伯爵", "day"),
        (2, 1, "moon_r06", "moon_r06", "追放された混血児", None),
    ]),
    ("image-b8d1fa33.jpg", [
        (0, 0, "moon_r07", "moon_r07", "血の供物", None),
        (1, 0, "moon_r08", "moon_r08", "吸血の烙印", None),
        (2, 0, "moon_r09", "moon_r09", "不死の契約", None),
        (0, 1, "moon_r10", "moon_r10", "白銀の制裁", None),
        (1, 1, "moon_r01_night", "moon_r01", "薔薇園の令嬢", "night"),
        (2, 1, "moon_r05_night", "moon_r05", "仮面の伯爵", "night"),
    ]),
]
ROSELIA_SHEET = "image-b9fb110c.png"
ROSELIA = [
    (0, "char.roselia-day", "roselia_day_v1.png",
     "ロゼリア・ヴァルクレア（通常・昼）",
     "黒髪から深紅の毛先へのグラデーション・白ドレス"),
    (1, "char.roselia-night", "roselia_night_v1.png",
     "ロゼリア・ヴァルクレア（覚醒・夜）",
     "黒髪から銀白色の毛先へのグラデーション・黒赤ドレス"),
]


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def keep_ref(src_name, ref_dir, ref_name):
    src = MEDIA / src_name
    if not src.exists():
        raise SystemExit(f"missing source image: {src}")
    ref = ref_dir / ref_name
    if ref.exists() and sha256(ref) != sha256(src):
        raise SystemExit(f"reference exists with different content: {ref}")
    shutil.copyfile(src, ref)
    return src, ref


def center_crop_box(box):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    ratio = TARGET_W / TARGET_H
    if w / h > ratio:
        cw = int(h * ratio)
        cx = x0 + (w - cw) // 2
        return (cx, y0, cx + cw, y1)
    ch = int(w / ratio)
    cy = y0 + (h - ch) // 2
    return (x0, cy, x1, cy + ch)


def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    cards, sheets_meta = {}, {}
    for src_name, cells in SHEETS:
        ref_name = (f"phase49_sheet_{Path(src_name).stem}"
                    f"_source_20261226{Path(src_name).suffix.lower()}")
        _, ref = keep_ref(src_name, REF_DIR, ref_name)
        with Image.open(ref) as im:
            im = im.convert("RGB")
            W, H = im.size
            sheets_meta[src_name] = {
                "reference": f"assets/cards/reference/{ref_name}",
                "referenceSha256": sha256(ref),
                "size": [W, H], "grid": [3, 2],
                "blankCellsUnused": [[2, 1]] if len(cells) == 5 else [],
            }
            for col, row, out_name, card_id, name, phase in cells:
                cell = (round(col * W / 3) + INSET,
                        round(row * H / 2) + INSET,
                        round((col + 1) * W / 3) - INSET,
                        round((row + 1) * H / 2) - INSET)
                box = center_crop_box(cell)
                out_path = ART_DIR / f"{out_name}.png"
                im.crop(box).resize((TARGET_W, TARGET_H),
                                    Image.LANCZOS).save(
                                        out_path, "PNG", optimize=True)
                cards[out_name] = {
                    "cardId": card_id, "name": name, "phase": phase,
                    "status": "provisional",
                    "sourceFile": src_name,
                    "reference": f"assets/cards/reference/{ref_name}",
                    "referenceSha256": sha256(ref),
                    "cell": [col, row], "cellBoxInset4": list(cell),
                    "cropBox": list(box),
                    "file": f"assets/cards/art/{out_name}.png",
                    "size": [TARGET_W, TARGET_H],
                    "sha256": sha256(out_path),
                }
                print(out_name, cards[out_name]["sha256"])

    ref_name = "phase49_roselia_source_20261226.png"
    _, ref = keep_ref(ROSELIA_SHEET, CHAR_SRC_DIR, ref_name)
    characters = {}
    with Image.open(ref) as im:
        im = im.convert("RGBA")
        W, H = im.size
        # 2体はx範囲が重なるため単純2分割では切れる。連結成分の重心で
        # 左右へ割り当て、相手側の断片を除去する（Phase 34方式）。
        arr = np.array(im)
        mask = arr[:, :, 3] > 12
        lab, n = ndimage.label(mask, structure=np.ones((3, 3), int))
        slot_of = np.full(n + 1, -1, dtype=int)
        for lid in range(1, n + 1):
            ys, xs = np.nonzero(lab == lid)
            if len(xs):
                slot_of[lid] = min(1, int(xs.mean() / W * 2))
        for index, asset_id, file_name, label, note in ROSELIA:
            keep = np.isin(lab, np.nonzero(slot_of == index)[0])
            sub_lab, sub_n = ndimage.label(
                keep, structure=np.ones((3, 3), int))
            sizes = np.bincount(sub_lab.ravel())
            keep = np.isin(sub_lab, [i for i in range(1, sub_n + 1)
                                     if sizes[i] >= 20])
            out_arr = np.where(keep[:, :, None], arr, 0).astype(np.uint8)
            ys, xs = np.nonzero(keep)
            box = (int(max(0, xs.min() - 6)), int(max(0, ys.min() - 6)),
                   int(min(W, xs.max() + 1 + 6)),
                   int(min(H, ys.max() + 1 + 6)))
            trimmed = Image.fromarray(out_arr).crop(box)
            bbox = (0, 0, trimmed.size[0], trimmed.size[1])
            out_path = CHAR_DIR / file_name
            trimmed.save(out_path, "PNG", optimize=True)
            characters[asset_id] = {
                "label": label, "note": note, "status": "provisional",
                "sourceFile": ROSELIA_SHEET,
                "position": ["左", "右"][index],
                "reference": f"assets/characters/source/{ref_name}",
                "referenceSha256": sha256(ref),
                "sourceSize": [W, H],
                "method": "連結成分の重心割当＋alphaトリミングのみ。透過済み素材のため"
                          "白背景除去なし。絵柄・色改変なし",
                "cropBox": list(box),
                "file": f"assets/characters/{file_name}",
                "size": list(trimmed.size),
                "sha256": sha256(out_path),
            }
            print(asset_id, trimmed.size, characters[asset_id]["sha256"])

    manifest["phase49_moonshadow_art_20261226"] = {
        "date": "2026-12-26",
        "status": "provisional",
        "notes": "Phase 49 月影の国N01〜N10・R01〜R10カード絵23点"
                 "（N05/R01/R05は昼夜両形態）＋ロゼリア通常・覚醒立ち絵2点。"
                 "ユーザー提供シート5点から象限分割＋中心クロップ"
                 "（立ち絵は2分割＋alphaトリミング）のみ。絵柄・色改変なし。"
                 "盤面用立ち絵はカード絵を流用しない既存方針のため未登録。"
                 "加工スクリプト: scripts/process-phase49-moonshadow-art.py",
        "sheets": sheets_meta,
        "cards": cards,
        "characters": characters,
    }
    MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print("manifest updated", len(cards), "cards,", len(characters), "characters")


if __name__ == "__main__":
    main()
