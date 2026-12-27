#!/usr/bin/env python3
# Phase 14: SR金フレーム / UR虹フレーム取り込み。
# 提供画像は提供時点で透過済み（白背景の残存なし、濃紺背景で目視確認済み）。
# 絵柄は改変せず、微小アルファ（縁ハロー）の除去と、カードキャンバス
# 600x1000（3:5）へのリサイズ（premultiplied、ハロー再発防止）のみ行う。
# 原本と置き換え前の旧フレームは assets/cards/reference/ に保持し、
# assets/asset_manifest.json に provisional・SHA-256 を記録する。
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path.home() / "workspace/user/media_library/image"
FRAMES = [
    # (rarity, 提供ファイル, 原本保持名, 旧フレーム保持名)
    ("SR", "image-baf5da00.png",
     "phase14_frame_sr_gold_original_20261224.png",
     "phase13_frame_sr_before_phase14.png"),
    ("UR", "image-b8317267.png",
     "phase14_frame_ur_rainbow_original_20261224.png",
     "phase13_frame_ur_before_phase14.png"),
]
CANVAS = (600, 1000)


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def process(src_path, dst_path):
    im = Image.open(src_path).convert("RGBA")
    arr = np.asarray(im).astype(np.float32)
    alpha = arr[:, :, 3]
    # 微小アルファのハロー除去＋アルファ正規化（最大値254前後→255）。
    # 色は改変しない（白背景へのブレンド残存がないことを濃紺合成で確認済み）。
    alpha = np.clip((alpha - 8.0) / (247.0 - 8.0), 0.0, 1.0) * 255.0
    arr[:, :, 3] = alpha
    # premultiplied リサイズで透明部の色にじみ（ハロー）を防ぐ
    premul = arr.copy()
    premul[:, :, :3] *= (alpha / 255.0)[:, :, None]
    small = Image.fromarray(premul.astype(np.uint8), "RGBA").resize(
        CANVAS, Image.LANCZOS)
    out = np.asarray(small).astype(np.float32)
    a = out[:, :, 3:4] / 255.0
    rgb = np.where(a > 0.004, out[:, :, :3] / np.maximum(a, 0.004), 0)
    out[:, :, :3] = np.clip(rgb, 0, 255)
    # リサイズで生じた微小アルファも除去
    out[:, :, 3] = np.where(out[:, :, 3] < 6, 0, out[:, :, 3])
    Image.fromarray(out.astype(np.uint8), "RGBA").save(dst_path, optimize=True)


def main():
    ref_dir = ROOT / "assets/cards/reference"
    entries = {}
    for rarity, media_name, original_name, old_name in FRAMES:
        src = MEDIA / media_name
        dst = ROOT / f"assets/cards/frames/{rarity}.png"
        original = ref_dir / original_name
        old = ref_dir / old_name
        if not original.exists():
            shutil.copyfile(src, original)
        # 置き換え前の旧フレームを保持（再実行時に新フレームで上書きしない）
        if not old.exists() and dst.exists():
            shutil.copyfile(dst, old)
        process(src, dst)
        entries[rarity] = {
            "file": f"assets/cards/frames/{rarity}.png",
            "status": "provisional",
            "sha256": sha256(dst),
            "size": list(CANVAS),
            "original": f"assets/cards/reference/{original_name}",
            "originalSha256": sha256(original),
            "originalSize": list(Image.open(original).size),
            "previousFrame": f"assets/cards/reference/{old_name}",
            "previousFrameSha256": sha256(old) if old.exists() else None,
        }
        print(rarity, entries[rarity]["sha256"], dst.stat().st_size)

    # 濃紺背景での目視確認用合成（証跡スクリーンショット）
    shots = ROOT / "screenshots"
    shots.mkdir(exist_ok=True)
    canvas = Image.new("RGBA", (CANVAS[0] * 2 + 24, CANVAS[1]), (20, 26, 56, 255))
    for i, rarity in enumerate(["SR", "UR"]):
        frame = Image.open(ROOT / f"assets/cards/frames/{rarity}.png")
        canvas.alpha_composite(frame, (i * (CANVAS[0] + 24), 0))
    canvas.convert("RGB").save(shots / "phase14-frame-navy-check.png")

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["phase14_card_frames_20261224"] = {
        "date": "2026-12-24",
        "status": "provisional",
        "notes": (
            "SR=金フレーム、UR=虹フレーム（ユーザー提供）。提供時点で透過済みで"
            "白背景の残存はなく、濃紺背景合成で白ハローがないことを確認。"
            "絵柄は改変せず微小アルファ除去と600x1000化のみ。N/Rは既存維持。"
            "正式採用判断待ちのためprovisional。原本と旧SR/URフレームは"
            "assets/cards/reference/に保持。"
        ),
        "frames": entries,
    }
    # 既存カードUI一覧のSR/UR行も現行ファイルへ追随させる
    for row in manifest.get("card_ui_20261220", {}).get("files", []):
        for rarity, entry in entries.items():
            if row.get("file") == entry["file"]:
                row["status"] = "provisional"
                row["sha256"] = entry["sha256"]
                row["note"] = "Phase 14で差し替え（provisional、旧版はreference保持）"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print("manifest updated")


if __name__ == "__main__":
    main()
