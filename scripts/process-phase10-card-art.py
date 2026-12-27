#!/usr/bin/env python3
# Phase 10 おもちゃの国限定召喚 新規限定カード7種のカード絵加工。
# ユーザー提供画像（2026-12-24）をカード絵窓 546x600 へ中心クロップ＋
# リサイズのみで変換する。絵柄・色の改変、背景合成、透過化は行わない。
# 原本は assets/cards/reference/ へ無加工コピーで保持し、
# 割り当て・クロップ範囲・SHA-256 を assets/asset_manifest.json の
# phase10_limited_card_art_20261224 へ登録する（provisional）。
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

# cardId: (提供ファイル名, カード名)
ASSIGNMENTS = {
    "toy_s10": ("image-76e2c22c.jpg", "ほどかれた運命"),
    "toy_u18": ("image-ee1d86ca.jpg", "終幕を知らない人形"),
    "toy_u19": ("image-886cdd2b.jpg", "永遠の人形劇"),
    "toy_u20": ("image-ef75edbb.png", "原初の傀儡・ノクス"),
    "toy_u21": ("image-7ff26af8.jpg", "駆け巡る人形騎兵"),
    "toy_u22": ("image-7020dbf1.jpg", "終末の人形・レクイエム"),
    "toy_s11": ("image-e7dc2d90.png", "終演へのカウントダウン"),
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def center_crop_box(w: int, h: int):
    target_ratio = TARGET_W / TARGET_H
    ratio = w / h
    if ratio > target_ratio:  # 横長: 左右を落とす
        cw = int(h * target_ratio)
        x0 = (w - cw) // 2
        return (x0, 0, x0 + cw, h)
    ch = int(w / target_ratio)
    y0 = (h - ch) // 2
    return (0, y0, w, y0 + ch)


def main() -> None:
    cards = {}
    for card_id, (src_name, card_name) in ASSIGNMENTS.items():
        src = MEDIA / src_name
        if not src.exists():
            raise SystemExit(f"missing source image: {src}")
        ref_name = f"phase10_{card_id}_source_20261224{src.suffix.lower()}"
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
            "standee": "未提供（盤面表示はカード絵流用・provisional）",
        }
        print(card_id, card_name, src_size, "crop", box, "->", out_path.name)

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    manifest["phase10_limited_card_art_20261224"] = {
        "date": "2026-12-24",
        "status": "provisional",
        "notes": (
            "Phase 10 おもちゃの国限定召喚の新規限定カード7種。"
            "ユーザー提供画像をカード絵窓546x600へ中心クロップ＋リサイズのみで変換し、"
            "絵柄・色は改変していない。原本は assets/cards/reference/ に無加工保持。"
            "立ち絵は未提供のため盤面表示はカード絵を流用する（provisional、"
            "正式立ち絵が届いたら assets/units/ へ登録して差し替え可能）。"
            "加工スクリプト: scripts/process-phase10-card-art.py"
        ),
        "cards": cards,
    }
    MANIFEST.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("manifest updated:", MANIFEST)


if __name__ == "__main__":
    main()
