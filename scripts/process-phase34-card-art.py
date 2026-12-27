#!/usr/bin/env python3
# Phase 34 魔法の国新規カード3種。シート1（3列）カード絵546x600中心クロップ、
# シート2（2列立ち絵）透過抽出（Phase20方式: alpha縁整形＋連結成分重心割当。
# 白背景の場合は境界連結近白領域のみ透過化）。原本保持・マニフェスト登録。
import hashlib, json, shutil
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage
ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path.home() / "workspace/user/media_library/image"
ART_DIR = ROOT / "assets/cards/art"; REF_DIR = ROOT / "assets/cards/reference"
UNIT_DIR = ROOT / "assets/units"; MANIFEST = ROOT / "assets/asset_manifest.json"
TARGET_W, TARGET_H, INSET, PAD, ALPHA_FLOOR, MAX_DIM = 546, 600, 4, 6, 12, 1024
SHEET1, SHEET2 = "image-c870f964.png", "image-46cc6f4c.png"
CELLS = [(0, "mgc_sr13", "魔力の連弾"), (1, "mgc_r13", "魔晶の守護騎士"),
         (2, "mgc_r14", "閃光の魔導剣士")]
STANDEES = [("mgc_r13", "魔晶の守護騎士"), ("mgc_r14", "閃光の魔導剣士")]
def sha256(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def keep_ref(src_name, label):
    src = MEDIA / src_name
    if not src.exists(): raise SystemExit(f"missing {src}")
    ref = REF_DIR / f"phase34_{label}_{Path(src_name).stem}_source_20261225{src.suffix.lower()}"
    if ref.exists() and sha256(ref) != sha256(src):
        raise SystemExit("reference exists with different content")
    shutil.copyfile(src, ref)
    return src, ref
def crop_box(box):
    x0, y0, x1, y1 = box; w, h = x1 - x0, y1 - y0; ratio = TARGET_W / TARGET_H
    if w / h > ratio:
        cw = int(h * ratio); cx = x0 + (w - cw) // 2; return (cx, y0, cx + cw, y1)
    ch = int(w / ratio); cy = y0 + (h - ch) // 2; return (x0, cy, x1, cy + ch)
def clean_transparent(img):
    alpha = img[:, :, 3].astype(np.float32)
    clean = np.clip((alpha - ALPHA_FLOOR) / (254 - ALPHA_FLOOR) * 255, 0, 255)
    out = img.copy(); out[:, :, 3] = clean.astype(np.uint8)
    out[clean == 0, :3] = 0
    return out
def remove_white_bg(img):
    rgb = img[:, :, :3].astype(np.float32); mn = rgb.min(axis=2)
    near_white = mn >= 232
    lab, _ = ndimage.label(near_white, structure=np.ones((3, 3), int))
    border = set(np.unique(np.concatenate([lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border))
    pure_lab, pure_n = ndimage.label(mn >= 248, structure=np.ones((3, 3), int))
    pure_sizes = np.bincount(pure_lab.ravel())
    bg |= np.isin(pure_lab, [i for i in range(1, pure_n + 1) if pure_sizes[i] >= 400])
    fringe = ndimage.binary_dilation(bg, iterations=2) & (mn >= 200)
    region = bg | fringe
    alpha = np.ones_like(mn)
    est = np.clip((252.0 - mn) / (252.0 - 200.0), 0.0, 1.0)
    alpha[region] = est[region]
    out = np.zeros((*mn.shape, 4), dtype=np.uint8); a = alpha[:, :, None]
    restored = np.clip((rgb - (1.0 - a) * 255.0) / np.maximum(a, 1e-3), 0, 255)
    out[:, :, :3] = np.where(a > 0, restored, 0).astype(np.uint8)
    out[:, :, 3] = (alpha * 255).astype(np.uint8)
    return out
def extract_figures(img, count):
    mask = img[:, :, 3] > ALPHA_FLOOR
    lab, n = ndimage.label(mask, structure=np.ones((3, 3), int))
    width = img.shape[1]; slot_of = np.full(n + 1, -1, dtype=int)
    for lid in range(1, n + 1):
        ys, xs = np.nonzero(lab == lid)
        if len(xs): slot_of[lid] = min(count - 1, int(xs.mean() / width * count))
    figures = []
    for slot in range(count):
        keep = np.isin(lab, np.nonzero(slot_of == slot)[0])
        sub_lab, sub_n = ndimage.label(keep, structure=np.ones((3, 3), int))
        sizes = np.bincount(sub_lab.ravel())
        keep = np.isin(sub_lab, [i for i in range(1, sub_n + 1) if sizes[i] >= 20])
        out = np.where(keep[:, :, None], img, 0).astype(np.uint8)
        ys, xs = np.nonzero(keep); h, w = keep.shape
        x0, x1 = max(0, xs.min() - PAD), min(w, xs.max() + 1 + PAD)
        y0, y1 = max(0, ys.min() - PAD), min(h, ys.max() + 1 + PAD)
        figures.append((out[y0:y1, x0:x1], [int(x0), int(y0), int(x1), int(y1)]))
    return figures
def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    src1, ref1 = keep_ref(SHEET1, "sheet1")
    cards = {}
    with Image.open(src1) as im:
        im = im.convert("RGB"); W, H = im.size
        for col, card_id, name in CELLS:
            cell = (round(col * W / 3) + INSET, INSET,
                    round((col + 1) * W / 3) - INSET, H - INSET)
            box = crop_box(cell); out = ART_DIR / f"{card_id}.png"
            im.crop(box).resize((TARGET_W, TARGET_H), Image.LANCZOS).save(out, "PNG", optimize=True)
            cards[card_id] = {"name": name, "status": "provisional", "sourceFile": SHEET1,
              "reference": f"assets/cards/reference/{ref1.name}",
              "referenceSha256": sha256(ref1), "cell": [col, 0],
              "cellBoxInset4": list(cell), "cropBox": list(box),
              "file": f"assets/cards/art/{card_id}.png", "size": [TARGET_W, TARGET_H],
              "sha256": sha256(out)}
            print(card_id, name, cell, box)
    src2, ref2 = keep_ref(SHEET2, "sheet2")
    raw = Image.open(ref2); img = np.array(raw.convert("RGBA"))
    has_alpha = raw.mode in ("RGBA", "LA") and img[:, :, 3].min() < 250
    if has_alpha:
        processed = clean_transparent(img)
        method = "透過PNGシートの縁整形（alpha<=12除去・0..255リマップ、Phase20方式）＋連結成分の重心xで個体抽出"
    else:
        processed = remove_white_bg(img)
        method = "白背景シートの境界連結近白領域のみ透過化＋縁unmultiply（Phase20方式）＋連結成分の重心xで個体抽出"
    units = []
    for (card_id, name), (fig, crop) in zip(STANDEES, extract_figures(processed, len(STANDEES))):
        pil = Image.fromarray(fig)
        if max(pil.size) > MAX_DIM:
            scale = MAX_DIM / max(pil.size)
            pil = pil.resize((round(pil.width * scale), round(pil.height * scale)), Image.LANCZOS)
        dest = UNIT_DIR / f"{card_id}.png"; pil.save(dest, optimize=True)
        units.append({"cardId": card_id, "name": name, "status": "provisional",
          "sourceFile": SHEET2, "reference": f"assets/cards/reference/{ref2.name}",
          "referenceSha256": sha256(ref2), "sourceSize": [raw.width, raw.height],
          "method": method, "cropBox": crop, "file": f"assets/units/{card_id}.png",
          "size": [pil.width, pil.height], "sha256": sha256(dest)})
        print(card_id, name, pil.size, crop)
    assert len(cards) == 3 and len(units) == 2
    manifest["phase34_magic_card_art_20261225"] = {
      "date": "2026-12-25", "status": "provisional",
      "notes": ("Phase 34 魔法の国新規カード3種（魔力の連弾SR・魔晶の守護騎士R・"
        "閃光の魔導剣士R、全て通常ドロップ）のカード絵とフォロワー立ち絵2種。"
        "シート1（3列）を分割し境界4px内側基準で546x600中心クロップ＋リサイズのみ。"
        "シート2（2列立ち絵）はPhase20方式で透過抽出。絵柄・色改変なし。原本保持。"
        "加工スクリプト: scripts/process-phase34-card-art.py"),
      "sheets": {
        SHEET1: {"reference": f"assets/cards/reference/{ref1.name}",
          "referenceSha256": sha256(ref1), "size": [W, H], "grid": [3, 1]},
        SHEET2: {"reference": f"assets/cards/reference/{ref2.name}",
          "referenceSha256": sha256(ref2), "size": [raw.width, raw.height], "grid": [2, 1]}},
      "cards": cards, "units": units}
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("manifest updated", len(cards), len(units))
if __name__ == "__main__": main()
