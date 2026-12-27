#!/usr/bin/env python3
"""Phase 22/23 魔法陣4種・世界法則アイコン・魔法最終ボス立ち絵の統合。

ユーザー提供素材を assets/magic-circles/・assets/world-laws/・
assets/enemies/ へ登録する。原本は assets/cards/reference/ へ無加工保持。
加工は象限分割・透過縁整形・トリミング・リサイズのみで絵柄・色は改変しない。
最終ボスはユーザー指示「両方今の衣装で差し替えておいて 2枚目」により、
覚醒前・覚醒後とも2枚目（image-72e491e0.png）を使用する（1枚目も原本保持）。
割り当て・処理・SHA-256 を asset_manifest.json の
phase22_magic_law_boss_20261224 へ登録する（provisional）。
"""
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
UPLOAD = Path.home() / "workspace/user/media_library/image"
REF_DIR = ROOT / "assets/cards/reference"
ALPHA_FLOOR = 12
PAD = 6

CIRCLES = [
    # (circleId, name, color, emblem, quadrant col,row)
    ("flame", "炎の魔法陣", "赤", "炎", 0, 0),
    ("healing", "癒しの魔法陣", "緑", "花", 1, 0),
    ("knowledge", "知識の魔法陣", "青", "魔導書と星", 0, 1),
    ("amplification", "増幅の魔法陣", "紫", "魔力結晶", 1, 1),
]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def clean_transparent(img: np.ndarray) -> np.ndarray:
    alpha = img[:, :, 3].astype(np.float32)
    clean = np.clip((alpha - ALPHA_FLOOR) / (254 - ALPHA_FLOOR) * 255, 0, 255)
    out = img.copy()
    out[:, :, 3] = clean.astype(np.uint8)
    out[clean == 0, :3] = 0
    return out


def trim(img: np.ndarray, pad: int = PAD):
    mask = img[:, :, 3] > ALPHA_FLOOR
    ys, xs = np.nonzero(mask)
    h, w = mask.shape
    x0 = max(0, int(xs.min()) - pad); x1 = min(w, int(xs.max()) + 1 + pad)
    y0 = max(0, int(ys.min()) - pad); y1 = min(h, int(ys.max()) + 1 + pad)
    return img[y0:y1, x0:x1], [x0, y0, x1, y1]


def save_capped(pil: Image.Image, dest: Path, max_dim: int):
    if max(pil.size) > max_dim:
        scale = max_dim / max(pil.size)
        pil = pil.resize((round(pil.width * scale),
                          round(pil.height * scale)), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    pil.save(dest, optimize=True)
    return pil


def keep_reference(upload_name: str, ref_name: str) -> Path:
    src = UPLOAD / upload_name
    ref = REF_DIR / ref_name
    if not ref.exists() or sha256(ref) != sha256(src):
        shutil.copyfile(src, ref)
    return ref


def main() -> None:
    REF_DIR.mkdir(parents=True, exist_ok=True)

    # 魔法陣4種（2列2行シート）
    ref = keep_reference("image-81b0ee57.png",
                         "phase22_magic_circles_source_20261224.png")
    raw = Image.open(ref)
    sheet = clean_transparent(np.array(raw.convert("RGBA")))
    qw, qh = raw.width // 2, raw.height // 2
    circles = []
    for circle_id, name, color, emblem, col, row in CIRCLES:
        quad = sheet[row * qh:(row + 1) * qh, col * qw:(col + 1) * qw]
        fig, crop = trim(quad)
        crop = [crop[0] + col * qw, crop[1] + row * qh,
                crop[2] + col * qw, crop[3] + row * qh]
        dest = ROOT / "assets/magic-circles" / f"circle_{circle_id}_v1.png"
        pil = save_capped(Image.fromarray(fig), dest, 512)
        circles.append({
            "assetId": f"magic-circle.{circle_id}", "circleId": circle_id,
            "name": name, "color": color, "emblem": emblem,
            "status": "provisional", "sourceFile": "image-81b0ee57.png",
            "reference": f"assets/cards/reference/{ref.name}",
            "referenceSha256": sha256(ref),
            "sourceSize": [raw.width, raw.height],
            "method": ("2列2行シート象限分割＋透過PNGの縁整形"
                       "（alpha<=12除去・0..255リマップ）＋トリミング＋512pxリサイズ"),
            "cropBox": crop, "file": f"assets/magic-circles/{dest.name}",
            "size": [pil.width, pil.height], "sha256": sha256(dest),
        })
        print("circle", circle_id, pil.size, crop)

    # 世界法則「尽きない探求」アイコン/カード絵
    ref = keep_reference("image-7575c914.png",
                         "phase22_world_law_endless_quest_source_20261224.png")
    raw = Image.open(ref)
    img = clean_transparent(np.array(raw.convert("RGBA")))
    fig, crop = trim(img)
    dest = ROOT / "assets/world-laws/endless_quest_v1.png"
    pil = save_capped(Image.fromarray(fig), dest, 512)
    law = {
        "assetId": "world-law.endless-quest", "lawId": "endless-quest",
        "name": "尽きない探求", "status": "provisional",
        "sourceFile": "image-7575c914.png",
        "reference": f"assets/cards/reference/{ref.name}",
        "referenceSha256": sha256(ref),
        "sourceSize": [raw.width, raw.height],
        "method": "透過PNGの縁整形＋トリミング＋512pxリサイズ",
        "cropBox": crop, "file": "assets/world-laws/endless_quest_v1.png",
        "size": [pil.width, pil.height], "sha256": sha256(dest),
    }
    print("law", pil.size, crop)

    # 最終ボス立ち絵（覚醒前・覚醒後とも2枚目の衣装を使用）
    ref1 = keep_reference(
        "bdf11f57-bcd6-4bd4-8018-0a95e5ae7dbe.png",
        "phase23_magic_final_boss_awakened_source_20261224.png")
    ref2 = keep_reference("image-72e491e0.png",
                          "phase23_magic_final_boss_source_20261224.png")
    raw = Image.open(ref2)
    img = clean_transparent(np.array(raw.convert("RGBA")))
    fig, crop = trim(img)
    boss_variants = []
    for variant, dest_name in [
            ("normal", "magic_final_boss_v1.png"),
            ("awakened", "magic_final_boss_awakened_v1.png")]:
        dest = ROOT / "assets/enemies" / dest_name
        pil = save_capped(Image.fromarray(fig), dest, 1024)
        boss_variants.append({
            "variant": variant, "status": "provisional",
            "sourceFile": "image-72e491e0.png",
            "reference": f"assets/cards/reference/{ref2.name}",
            "referenceSha256": sha256(ref2),
            "sourceSize": [raw.width, raw.height],
            "method": ("透過PNGの縁整形＋トリミング＋1024pxリサイズ。"
                       "覚醒前・覚醒後とも2枚目の衣装を使用（ユーザー指示）。"
                       "1枚目は原本保持のみで未使用"),
            "cropBox": crop, "file": f"assets/enemies/{dest_name}",
            "size": [pil.width, pil.height], "sha256": sha256(dest),
        })
        print("boss", variant, pil.size, crop)

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["phase22_magic_law_boss_20261224"] = {
        "date": "2026-12-24", "status": "provisional",
        "notes": ("Phase 22/23 魔法陣4種（炎/癒し/知識/増幅）＋世界法則"
                  "「尽きない探求」アイコン＋魔法の国最終ボス（仮）立ち絵。"
                  "加工は象限分割・透過縁整形・トリミング・リサイズのみで"
                  "絵柄・色は改変していない。原本は assets/cards/reference/"
                  "phase22_*・phase23_*_source_20261224.png に無加工保持。"
                  "最終ボスは覚醒前・覚醒後とも2枚目"
                  "（image-72e491e0.png）の衣装を使用し、1枚目"
                  "（bdf11f57-bcd6-4bd4-8018-0a95e5ae7dbe.png）は原本保持のみ。"
                  "加工スクリプト: scripts/process-phase22-magic-law-boss.py"),
        "magicCircles": circles,
        "worldLaw": law,
        "finalBoss": {
            "assetId": "enemy.magic-final-boss",
            "enemyId": "magic-final-boss",
            "name": "魔法の国の最終ボス（仮）", "status": "provisional",
            "unusedSource": {
                "sourceFile": "bdf11f57-bcd6-4bd4-8018-0a95e5ae7dbe.png",
                "reference": f"assets/cards/reference/{ref1.name}",
                "referenceSha256": sha256(ref1),
                "note": "覚醒後として提供された1枚目。ユーザー指示により未使用（原本保持のみ）",
            },
            "variants": boss_variants,
        },
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print("manifest updated")


if __name__ == "__main__":
    main()
