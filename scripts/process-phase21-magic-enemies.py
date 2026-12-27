#!/usr/bin/env python3
"""Phase 21 魔法の国 敵立ち絵7種・浮遊島・戦闘背景2点の統合。

ユーザー提供素材を assets/enemies/・assets/world-select/・
assets/backgrounds/ へ登録する。原本は assets/cards/reference/ へ
無加工保持。加工は透過縁整形／白背景透過化／リサイズのみで、
絵柄・色は改変しない。割り当て・処理・SHA-256 を
asset_manifest.json の phase21_magic_enemies_20261224 へ登録する
（provisional）。
"""
import hashlib
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
UPLOAD = Path.home() / "workspace/user/media_library/image"
REF_DIR = ROOT / "assets/cards/reference"
ALPHA_FLOOR = 12
PAD = 6
MAX_DIM = 1024

# (upload, reference name, [(enemyId, name) 左から], out dir)
SHEETS = [
    ("image-1a2474e2.png", "phase21_sheet1_magic_enemies_source_20261224.png", [
        ("lost-magic-creature", "迷子の魔法生物"),
        ("runaway-student", "暴走した学院生"),
        ("academy-guard", "魔導学院の警備兵"),
        ("forgotten-chant-spirit", "忘れられた詠唱精霊")]),
    ("image-22ca6359.png", "phase21_sheet2_magic_elites_source_20261224.png", [
        ("forbidden-giant", "禁忌の魔導巨兵"),
        ("forbidden-witch", "禁術に溺れた魔女")]),
    ("image-32058d61.png", "phase21_magic_midboss_source_20261224.png", [
        ("forbidden-grimoire-guardian", "禁書の守護者（仮）")]),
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


def remove_white_bg(img: np.ndarray) -> np.ndarray:
    rgb = img[:, :, :3].astype(np.float32)
    mn = rgb.min(axis=2)
    near_white = mn >= 232
    lab, _ = ndimage.label(near_white, structure=np.ones((3, 3), int))
    border_labels = set(np.unique(np.concatenate(
        [lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border_labels))
    pure_lab, pure_n = ndimage.label(mn >= 248,
                                     structure=np.ones((3, 3), int))
    pure_sizes = np.bincount(pure_lab.ravel())
    bg |= np.isin(pure_lab, [i for i in range(1, pure_n + 1)
                             if pure_sizes[i] >= 400])
    fringe = ndimage.binary_dilation(bg, iterations=2) & (mn >= 200)
    region = bg | fringe
    alpha = np.ones_like(mn)
    est = np.clip((252.0 - mn) / (252.0 - 200.0), 0.0, 1.0)
    alpha[region] = est[region]
    out = np.zeros((*mn.shape, 4), dtype=np.uint8)
    a = alpha[:, :, None]
    safe = np.maximum(a, 1e-3)
    restored = np.clip((rgb - (1.0 - a) * 255.0) / safe, 0, 255)
    out[:, :, :3] = np.where(a > 0, restored, 0).astype(np.uint8)
    out[:, :, 3] = (alpha * 255).astype(np.uint8)
    return out


def extract_figures(img: np.ndarray, count: int):
    mask = img[:, :, 3] > ALPHA_FLOOR
    lab, n = ndimage.label(mask, structure=np.ones((3, 3), int))
    width = img.shape[1]
    slot_of = np.full(n + 1, -1, dtype=int)
    for label_id in range(1, n + 1):
        ys, xs = np.nonzero(lab == label_id)
        if len(xs) == 0:
            continue
        slot = min(count - 1, int(xs.mean() / width * count))
        slot_of[label_id] = slot
    figures = []
    for slot in range(count):
        keep = np.isin(lab, np.nonzero(slot_of == slot)[0])
        sub_lab, sub_n = ndimage.label(keep, structure=np.ones((3, 3), int))
        sizes = np.bincount(sub_lab.ravel())
        keep = np.isin(sub_lab, [i for i in range(1, sub_n + 1)
                                 if sizes[i] >= 20])
        out = np.where(keep[:, :, None], img, 0).astype(np.uint8)
        ys, xs = np.nonzero(keep)
        h, w = keep.shape
        x0 = max(0, xs.min() - PAD); x1 = min(w, xs.max() + 1 + PAD)
        y0 = max(0, ys.min() - PAD); y1 = min(h, ys.max() + 1 + PAD)
        figures.append((out[y0:y1, x0:x1],
                        [int(x0), int(y0), int(x1), int(y1)]))
    return figures


def save_capped(pil: Image.Image, dest: Path, max_dim: int = MAX_DIM):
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
    rows = []
    for upload_name, ref_name, units in SHEETS:
        ref = keep_reference(upload_name, ref_name)
        raw = Image.open(ref)
        img = np.array(raw.convert("RGBA"))
        processed = clean_transparent(img)
        method = ("透過PNGの縁整形（alpha<=12除去・0..255リマップ、"
                  "beta022方式）＋連結成分の重心xで個体抽出")
        figures = extract_figures(processed, len(units))
        for (enemy_id, name), (fig, crop) in zip(units, figures):
            dest = ROOT / "assets/enemies" / f"{enemy_id.replace('-', '_')}_v1.png"
            pil = save_capped(Image.fromarray(fig), dest)
            rows.append({
                "enemyId": enemy_id, "name": name, "status": "provisional",
                "sourceFile": upload_name,
                "reference": f"assets/cards/reference/{ref.name}",
                "referenceSha256": sha256(ref),
                "sourceSize": [raw.width, raw.height], "method": method,
                "cropBox": crop,
                "file": f"assets/enemies/{dest.name}",
                "size": [pil.width, pil.height], "sha256": sha256(dest),
            })
            print(enemy_id, name, pil.size, crop)

    # 浮遊島（白背景JPG → 透過PNG）
    ref = keep_reference("image-f5948fa6.jpg",
                         "phase21_magic_island_source_20261224.jpg")
    raw = Image.open(ref)
    processed = remove_white_bg(np.array(raw.convert("RGBA")))
    figures = extract_figures(processed, 1)
    fig, crop = figures[0]
    dest = ROOT / "assets/world-select/world_magic.png"
    pil = save_capped(Image.fromarray(fig), dest, 900)
    island = {
        "assetId": "world.magic", "name": "魔法の国の浮遊島",
        "status": "provisional", "sourceFile": "image-f5948fa6.jpg",
        "reference": f"assets/cards/reference/{ref.name}",
        "referenceSha256": sha256(ref),
        "sourceSize": [raw.width, raw.height],
        "method": "白背景JPGの境界連結近白領域のみ透過化＋縁unmultiply＋トリミング＋900pxリサイズ",
        "cropBox": crop, "file": "assets/world-select/world_magic.png",
        "size": [pil.width, pil.height], "sha256": sha256(dest),
    }
    print("world.magic", pil.size, crop)

    # 戦闘背景2点（WebP化のみ。第2・3階層用は小サイズ原本）
    backgrounds = []
    for upload_name, ref_name, asset_id, name, dest_name in [
        ("image-e8993056.jpg", "phase21_magic_battle_bg1_source_20261224.jpg",
         "bg.magic-academy-city", "浮遊学院都市 戦闘背景",
         "magic_academy_city_battle_v1.webp"),
        ("image-e3177aee.jpg", "phase21_magic_battle_bg2_source_20261224.jpg",
         "bg.magic-forbidden-archive", "禁書保管庫 戦闘背景",
         "magic_forbidden_archive_battle_v1.webp"),
    ]:
        ref = keep_reference(upload_name, ref_name)
        raw = Image.open(ref).convert("RGB")
        dest = ROOT / "assets/backgrounds" / dest_name
        raw.save(dest, quality=88, method=6)
        backgrounds.append({
            "assetId": asset_id, "name": name, "status": "provisional",
            "sourceFile": upload_name,
            "reference": f"assets/cards/reference/{ref.name}",
            "referenceSha256": sha256(ref),
            "sourceSize": [raw.width, raw.height],
            "method": "WebP化のみ（絵柄・色無改変）",
            "file": f"assets/backgrounds/{dest_name}",
            "size": [raw.width, raw.height], "sha256": sha256(dest),
        })
        print(asset_id, raw.size)

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["phase21_magic_enemies_20261224"] = {
        "date": "2026-12-24", "status": "provisional",
        "notes": ("Phase 21 魔法の国 敵立ち絵7種（通常4・強敵2・中ボス相当1）"
                  "＋浮遊島アイコン＋戦闘背景2点。敵シートは透過PNGで"
                  "beta022方式の縁整形＋連結成分の重心xで個体抽出。浮遊島は"
                  "白背景JPGで境界連結近白領域のみ透過化し縁をunmultiplyした。"
                  "背景はWebP化のみ。絵柄・色は改変していない。原本は"
                  "assets/cards/reference/phase21_*_source_20261224.* に"
                  "無加工保持。第4・5階層背景「天穹の魔導宮」は未提供のため"
                  "pending登録。加工スクリプト: "
                  "scripts/process-phase21-magic-enemies.py"),
        "enemies": rows, "island": island, "backgrounds": backgrounds,
        "pending": [{
            "assetId": "bg.magic-celestial-palace",
            "name": "天穹の魔導宮 戦闘背景（第4・5階層・未提供）",
            "status": "pending", "file": None,
        }],
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print(f"done: {len(rows)} enemies + island + {len(backgrounds)} backgrounds")


if __name__ == "__main__":
    main()
