#!/usr/bin/env python3
# Phase 18 魔法の国カード20種のカード絵差し替え。
# ユーザー提供シート4点（2026-12-24）を象限分割し、境界から4px内側を
# 基準にカード絵窓546x600へ中心クロップ＋リサイズのみで変換する。
# 絵柄・色の改変、背景合成、透過化は行わない。空白象限は登録しない。
# 原本シートは assets/cards/reference/ へ無加工コピーで保持し、
# assets/asset_manifest.json に phase18_magic_card_art_20261224 を追加する。
# フォロワー立ち絵は未提供のため盤面表示は現行維持（仮アイコン）。
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path.home() / "workspace/user/media_library/image"
ART_DIR = ROOT / "assets/cards/art"
REF_DIR = ROOT / "assets/cards/reference"
MANIFEST = ROOT / "assets/asset_manifest.json"
TARGET_W, TARGET_H = 546, 600
INSET = 4

# sheet: (file, cols, rows, [(col,row,cardId,name),...]) 空白象限は含めない
SHEETS = [
    ("image-915c4433.png", 3, 2, [
        (0, 0, "mgc_n05", "初級火炎魔法"),
        (1, 0, "mgc_n06", "魔導書の解読"),
        (2, 0, "mgc_n07", "魔力の矢"),
        (0, 1, "mgc_n08", "魔力の供給"),
        (1, 1, "mgc_n09", "魔法の障壁"),
        # (2,1) 空白・使用しない
    ]),
    ("image-dc9eac7c.png", 2, 2, [
        (0, 0, "mgc_n01", "魔導書の使い魔"),
        (1, 0, "mgc_n02", "学院の優等生"),
        (0, 1, "mgc_n03", "魔力喰らいの精霊"),
        (1, 1, "mgc_n04", "見習い魔法使い"),
    ]),
    ("image-195cb0d7.jpg", 3, 2, [
        (0, 0, "mgc_r01", "魔導学院の研究者"),
        (1, 0, "mgc_r02", "連鎖の魔術師"),
        (2, 0, "mgc_r03", "魔法陣の守護者"),
        (0, 1, "mgc_r04", "魔力を宿す魔剣士"),
        (1, 1, "mgc_r05", "禁書の管理人"),
        # (2,1) 空白・使用しない
    ]),
    ("image-11925ad5.jpg", 3, 2, [
        (0, 0, "mgc_r06", "詠唱促進"),
        (1, 0, "mgc_r07", "魔法妨害"),
        (2, 0, "mgc_r08", "魔力収束"),
        (0, 1, "mgc_r09", "魔法陣の強化"),
        (1, 1, "mgc_r10", "星降る魔法"),
        (2, 1, "mgc_r11", "混沌の召喚術"),
    ]),
]
UNITS = {"mgc_n01", "mgc_n02", "mgc_n03", "mgc_n04",
         "mgc_r01", "mgc_r02", "mgc_r03", "mgc_r04", "mgc_r05"}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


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


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    cards = {}
    sheets_meta = {}
    for src_name, cols, rows, cells in SHEETS:
        src = MEDIA / src_name
        if not src.exists():
            raise SystemExit(f"missing source image: {src}")
        ref_name = f"phase18_sheet_{Path(src_name).stem}_source_20261224{src.suffix.lower()}"
        ref_path = REF_DIR / ref_name
        if ref_path.exists() and sha256(ref_path) != sha256(src):
            raise SystemExit(f"reference exists with different content: {ref_path}")
        shutil.copyfile(src, ref_path)
        with Image.open(src) as im:
            im = im.convert("RGB")
            W, H = im.size
            sheets_meta[src_name] = {
                "reference": f"assets/cards/reference/{ref_name}",
                "referenceSha256": sha256(ref_path),
                "size": [W, H], "grid": [cols, rows],
                "blankCellsUnused": [[2, 1]] if (cols, rows) == (3, 2)
                and len(cells) == 5 else [],
            }
            for col, row, card_id, name in cells:
                cell = (round(col * W / cols) + INSET,
                        round(row * H / rows) + INSET,
                        round((col + 1) * W / cols) - INSET,
                        round((row + 1) * H / rows) - INSET)
                box = center_crop_box(cell)
                out_path = ART_DIR / f"{card_id}.png"
                im.crop(box).resize((TARGET_W, TARGET_H),
                                    Image.LANCZOS).save(
                                        out_path, "PNG", optimize=True)
                cards[card_id] = {
                    "name": name, "status": "provisional",
                    "sourceFile": src_name,
                    "reference": f"assets/cards/reference/{ref_name}",
                    "referenceSha256": sha256(ref_path),
                    "cell": [col, row], "cellBoxInset4": list(cell),
                    "cropBox": list(box),
                    "file": f"assets/cards/art/{card_id}.png",
                    "size": [TARGET_W, TARGET_H],
                    "sha256": sha256(out_path),
                    "standee": ("未提供（盤面表示は現行の仮アイコン維持）"
                                if card_id in UNITS else "スペル（盤面に出ない）"),
                }
                print(card_id, name, "cell", cell, "crop", box)
    assert len(cards) == 20, len(cards)
    manifest["phase18_magic_card_art_20261224"] = {
        "date": "2026-12-24", "status": "provisional",
        "notes": ("Phase 18 魔法の国カード20種（N9種 mgc_n01〜n09＋"
                  "R11種 mgc_r01〜r11）のカード絵差し替え。ユーザー提供"
                  "シート4点を象限分割し、境界から4px内側を基準に"
                  "カード絵窓546x600へ中心クロップ＋リサイズのみで変換、"
                  "絵柄・色は改変していない。空白象限2つは登録していない。"
                  "原本シートは assets/cards/reference/ に無加工保持。"
                  "カード名はマスターと全20種一致（表記差異なし）。"
                  "フォロワー9種の立ち絵は未提供のため盤面表示は現行の"
                  "仮アイコン維持。残り魔法22種（N3・SR9・UR5・生成4・"
                  "他1）は仮アイコン pending 維持。"
                  "加工スクリプト: scripts/process-phase18-card-art.py"),
        "sheets": sheets_meta, "cards": cards,
    }
    p17 = manifest.get("phase17_magic_country_20261224")
    if p17:
        p17["note"] = (p17.get("note", "") +
                       " Phase 18（2026-12-24）で20種（mgc_n01〜n09、"
                       "mgc_r01〜r11）のカード絵を provisional へ差し替え済み"
                       "（phase18_magic_card_art_20261224 参照）。")
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                        encoding="utf-8")
    print("manifest updated, cards:", len(cards))


if __name__ == "__main__":
    main()
