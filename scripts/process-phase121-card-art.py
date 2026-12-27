#!/usr/bin/env python3
# Phase 12.1 無属性限定UR6種のカード絵統合。
# ユーザー提供画像（2026-12-24）をカード絵窓 546x600 へ中心クロップ＋
# リサイズのみで変換する。絵柄・色の改変、背景合成、透過化は行わない。
# 原本は assets/cards/reference/ へ無加工コピーで保持し、
# assets/asset_manifest.json の phase12_neutral_limited_card_art_20261224
# のUR6種を pending から provisional へ更新する。
# 立ち絵は未提供のため、盤面表示はカード絵流用（assets.js の CARD_ART）。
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

ASSIGNMENTS = {
    "neu_l07": ("image-e9b8ecf4.jpg", "時を告げる車掌"),
    "neu_l08": ("image-19e0f9d9.png", "白紙への回帰"),
    "neu_l09": ("image-e7b060c9.jpg", "星海の守護者"),
    "neu_l10": ("image-c93f5c04.png", "鏡界反転"),
    "neu_l11": ("image-d3a585da.jpg", "星骸の観測者"),
    "neu_l12": ("image-82a9394b.jpg", "永劫の幼星"),
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def center_crop_box(w: int, h: int):
    target_ratio = TARGET_W / TARGET_H
    ratio = w / h
    if ratio > target_ratio:
        cw = int(h * target_ratio)
        x0 = (w - cw) // 2
        return (x0, 0, x0 + cw, h)
    ch = int(w / target_ratio)
    y0 = (h - ch) // 2
    return (0, y0, w, y0 + ch)


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    section = manifest["phase12_neutral_limited_card_art_20261224"]
    cards = section["cards"]
    for card_id, (src_name, card_name) in ASSIGNMENTS.items():
        src = MEDIA / src_name
        if not src.exists():
            raise SystemExit(f"missing source image: {src}")
        ref_name = f"phase121_{card_id}_source_20261224{src.suffix.lower()}"
        ref_path = REF_DIR / ref_name
        if ref_path.exists() and sha256(ref_path) != sha256(src):
            raise SystemExit(f"reference already exists with different content: {ref_path}")
        shutil.copyfile(src, ref_path)
        with Image.open(src) as im:
            im = im.convert("RGB")
            box = center_crop_box(*im.size)
            out = im.crop(box).resize((TARGET_W, TARGET_H), Image.LANCZOS)
            out_path = ART_DIR / f"{card_id}.png"
            out.save(out_path, "PNG", optimize=True)
            src_size = list(im.size)
        cards[card_id] = {
            "name": card_name,
            "status": "provisional",
            "sourceFile": src_name,
            "reference": f"assets/cards/reference/{ref_name}",
            "referenceSha256": sha256(ref_path),
            "sourceSize": src_size,
            "cropBox": list(box),
            "file": f"assets/cards/art/{card_id}.png",
            "size": [TARGET_W, TARGET_H],
            "sha256": sha256(out_path),
            "standee": "未提供（ユニットは盤面表示にカード絵流用・provisional）",
        }
        print(card_id, card_name, src_size, "crop", box, "->", out_path.name)
    section["notes"] = (
        "Phase 12 無属性限定召喚の新規限定カード12種（SR6＋UR6）。"
        "ユーザー提供画像をカード絵窓546x600へ中心クロップ＋リサイズのみで変換し、"
        "絵柄・色は改変していない。原本は assets/cards/reference/ に無加工保持。"
        "立ち絵は未提供のため盤面表示はカード絵を流用する（provisional、"
        "正式立ち絵が届いたら assets/units/ へ登録して差し替え可能）。"
        "UR6種（neu_l07〜neu_l12）は Phase 12.1（2026-12-24）で提供画像を統合し"
        "pending から provisional へ更新した。"
        "加工スクリプト: scripts/process-phase12-card-art.py（SR6種）／"
        "scripts/process-phase121-card-art.py（UR6種）"
    )
    MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("manifest updated:", MANIFEST)


if __name__ == "__main__":
    main()
