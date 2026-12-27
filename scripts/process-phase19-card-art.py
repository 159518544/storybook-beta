#!/usr/bin/env python3
# Phase 19 魔法の国カード残り22種のカード絵差し替え。
# ユーザー提供シート4点（2026-12-24）を象限分割し、境界から4px内側を
# 基準にカード絵窓546x600へ中心クロップ＋リサイズのみで変換する。
# 絵柄・色の改変、背景合成、透過化は行わない。空白象限は登録しない。
# 原本シートは assets/cards/reference/ へ無加工コピーで保持し、
# assets/asset_manifest.json に phase19_magic_card_art_20261224 を追加する。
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
    ("image-ebff3a12.png", 3, 2, [
        (0, 0, "mgc_ur01", "禁書を統べる少女"),
        (1, 0, "mgc_ur02", "永遠の魔導書"),
        (2, 0, "mgc_ur03", "魔力の根源・アルカナ"),
        (0, 1, "mgc_ur04", "天穹を裂く大魔法"),
        (1, 1, "mgc_ur05", "世界改変の儀式"),
        (2, 1, "mgc_n12", "魔法生物の召喚"),
    ]),
    ("image-91ab3e67.png", 3, 2, [
        (0, 0, "mgc_sr01", "魔導学院の主席研究官"),
        (1, 0, "mgc_sr02", "連鎖を紡ぐ魔女"),
        (2, 0, "mgc_sr03", "魔法陣の支配者"),
        (0, 1, "mgc_sr05", "翠玉の魔導騎士"),
        (1, 1, "mgc_sr06", "魔力を写す双子"),
        (2, 1, "mgc_sr07", "星詠みの預言者"),
    ]),
    ("image-c43efcfa.jpg", 2, 2, [
        (0, 0, "mgc_sr04", "禁忌の解呪"),
        (1, 0, "mgc_sr08", "禁書の欠片"),
        (0, 1, "mgc_sr09", "魔力反転"),
        (1, 1, "mgc_sr10", "魔女の契約"),
    ]),
    ("image-0b412de5.jpg", 3, 2, [
        (0, 0, "mgc_n10", "癒しの光"),
        (1, 0, "mgc_n11", "氷結の予言"),
        (2, 0, "mgc_t01", "魔力の火花"),
        (0, 1, "mgc_t02", "召喚された魔法生物"),
        (1, 1, "mgc_t03", "混沌の魔法精霊"),
        (2, 1, "mgc_t04", "契約魔人"),
    ]),
]
UNITS = {"mgc_ur01", "mgc_ur03", "mgc_sr01", "mgc_sr02", "mgc_sr03",
         "mgc_sr05", "mgc_sr06", "mgc_sr07", "mgc_t02", "mgc_t03", "mgc_t04"}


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
        ref_name = f"phase19_sheet_{Path(src_name).stem}_source_20261224{src.suffix.lower()}"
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
    assert len(cards) == 22, len(cards)
    manifest["phase19_magic_card_art_20261224"] = {
        "date": "2026-12-24", "status": "provisional",
        "notes": ("Phase 19 魔法の国カード残り22種（収集18種＝N3・SR10・UR5、"
                  "生成専用4種）のカード絵差し替え。ユーザー提供シート4点を"
                  "象限分割し、境界から4px内側を基準にカード絵窓546x600へ"
                  "中心クロップ＋リサイズのみで変換、絵柄・色は改変して"
                  "いない。原本シートは assets/cards/reference/ に無加工保持。"
                  "ID未提示分（SRフォロワー6種・SRスペル4種）はマスター照合し"
                  "全22種名称一致（表記差異なし）。これで魔法42種・収集107種"
                  "すべてにカード絵が揃った。フォロワー立ち絵は未提供のため"
                  "盤面表示は現行の仮アイコン維持。"
                  "加工スクリプト: scripts/process-phase19-card-art.py"),
        "sheets": sheets_meta, "cards": cards,
    }
    p17 = manifest.get("phase17_magic_country_20261224")
    if p17:
        p17["note"] = (p17.get("note", "") +
                       " Phase 18（2026-12-24）で20種（mgc_n01〜n09、"
                       "mgc_r01〜r11）のカード絵を provisional へ差し替え済み"
                       "（phase19_magic_card_art_20261224 参照）。")
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                        encoding="utf-8")
    print("manifest updated, cards:", len(cards))


if __name__ == "__main__":
    main()
