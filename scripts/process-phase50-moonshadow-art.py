#!/usr/bin/env python3
"""Phase 50 月影の国SR/UR/限定カード絵差し替え。

ユーザー提供シート4点（各3列×2行）から SR01〜SR05（SR01は昼夜両形態）・
UR01〜UR05・生成専用T01・限定GSR01〜GSR03/GUR01〜GUR03 のカード絵18点を
象限分割し、境界4px内側基準でカード絵窓546x600へ中心クロップ＋
リサイズのみ（Phase 49方式）。絵柄・色改変、背景合成、透過化は行わない。
シート3は下左（GUR01）のみ採用し他5象限は未使用、シート4は下左を
使用しない。未使用象限は登録しない。原本は assets/cards/reference/ に
無加工保持し、assets/asset_manifest.json に
phase50_moonshadow_art_20261226 を追加する。
盤面用立ち絵はカード絵を流用しない既存方針のため未登録（pending維持）。
"""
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
TARGET_W, TARGET_H, INSET = 546, 600, 4

# sheet: (file, [(col,row,出力名,cardId,カード名,形態),...], [未使用象限])
SHEETS = [
    ("image-06b71746.png", [
        (0, 0, "moon_sr01_day", "moon_sr01", "仮面舞踏会の女主人", "day"),
        (1, 0, "moon_sr01_night", "moon_sr01", "仮面舞踏会の女主人", "night"),
        (2, 0, "moon_sr02", "moon_sr02", "血狂いの処刑人", None),
        (0, 1, "moon_sr03", "moon_sr03", "月影を操る魔女", None),
        (1, 1, "moon_sr04", "moon_sr04", "紅月の契約", None),
        (2, 1, "moon_sr05", "moon_sr05", "血晶の奔流", None),
    ], []),
    ("image-90fe35f9.png", [
        (0, 0, "moon_ur01", "moon_ur01", "紅月の吸血姫", None),
        (1, 0, "moon_ur02", "moon_ur02", "白銀の聖女", None),
        (2, 0, "moon_ur03", "moon_ur03", "原初の吸血鬼", None),
        (0, 1, "moon_ur04", "moon_ur04", "永遠の紅月", None),
        (1, 1, "moon_ur05", "moon_ur05", "原初の血契約", None),
        (2, 1, "moon_t01", "moon_t01", "白銀騎士", None),
    ], []),
    ("image-60a922c5.jpg", [
        (0, 1, "moon_gur01", "moon_gur01", "白夜と紅月の守護姫", None),
    ], [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1]]),
    ("image-4fe2d871.jpg", [
        (0, 0, "moon_gsr01", "moon_gsr01", "永夜のカウントダウン", None),
        (1, 0, "moon_gsr02", "moon_gsr02", "白銀騎士団の総進撃", None),
        (2, 0, "moon_gsr03", "moon_gsr03", "偽りの聖女・ヴェルリア", None),
        # (0,1) 使用しない
        (1, 1, "moon_gur02", "moon_gur02", "血禍の支配者", None),
        (2, 1, "moon_gur03", "moon_gur03", "終夜の執行者・ノクティス", None),
    ], [[0, 1]]),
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
    for src_name, cells, unused in SHEETS:
        ref_name = (f"phase50_sheet_{Path(src_name).stem}"
                    f"_source_20261226{Path(src_name).suffix.lower()}")
        _, ref = keep_ref(src_name, REF_DIR, ref_name)
        with Image.open(ref) as im:
            im = im.convert("RGB")
            W, H = im.size
            sheets_meta[src_name] = {
                "reference": f"assets/cards/reference/{ref_name}",
                "referenceSha256": sha256(ref),
                "size": [W, H], "grid": [3, 2],
                "unusedCells": unused,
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

    manifest["phase50_moonshadow_art_20261226"] = {
        "date": "2026-12-26",
        "status": "provisional",
        "notes": "Phase 50 月影の国SR01〜SR05（SR01は昼夜両形態）・"
                 "UR01〜UR05・生成専用T01・限定GSR01〜GSR03/GUR01〜GUR03"
                 "カード絵18点。ユーザー提供シート4点から象限分割＋"
                 "中心クロップのみ。絵柄・色改変なし。シート3は下左"
                 "（GUR01）のみ採用・他5象限未使用、シート4下左は"
                 "使用しない（未使用象限は登録しない）。"
                 "盤面用立ち絵はカード絵を流用しない既存方針のため未登録。"
                 "加工スクリプト: scripts/process-phase50-moonshadow-art.py",
        "sheets": sheets_meta,
        "cards": cards,
    }
    MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print("manifest updated", len(cards), "cards")


if __name__ == "__main__":
    main()
