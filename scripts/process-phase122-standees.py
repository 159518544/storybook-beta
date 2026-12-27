#!/usr/bin/env python3
"""Phase 12.2 無属性限定フォロワー立ち絵7種の差し替え。

ユーザー提供立ち絵を assets/units/ へ登録し、盤面表示をカード絵流用から
立ち絵へ差し替える。原本は assets/cards/reference/ へ無加工保持。
- 透過PNG（永劫の幼星・時を告げる車掌・境界の守門者）:
  beta022 と同じ縁整形（alpha<=12 を0、12..254 を 0..255 へリマップ）。
- 白背景JPG（双星の旅人・星骸の観測者・星海の守護者・歪みの錬金術師）:
  画像境界と連結した近白領域のみを背景として透過化する。衣装内部の白は
  境界と連結しないため保持される。縁は白背景合成の逆算（unmultiply）で
  ハローを除去する。絵柄・色は改変しない。
割り当て・処理・SHA-256 を asset_manifest.json の
phase122_neutral_limited_standees_20261224 へ登録する（provisional）。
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
UNIT_DIR = ROOT / "assets/units"
ALPHA_FLOOR = 12
PAD = 6
MAX_DIM = 1024  # 既存立ち絵の寸法帯に合わせる上限（表示はCSS側で拡縮）

# (cardId, name, upload file)
UNITS = [
    ("neu_l03", "境界の守門者", "image-51834c5b.png"),
    ("neu_l04", "双星の旅人", "image-321b47ea.jpg"),
    ("neu_l05", "歪みの錬金術師", "image-33ecad95.jpg"),
    ("neu_l07", "時を告げる車掌", "image-01ca6abb.png"),
    ("neu_l09", "星海の守護者", "image-f43a5090.jpg"),
    ("neu_l11", "星骸の観測者", "image-f188e202.jpg"),
    ("neu_l12", "永劫の幼星", "image-bbf6e3aa.png"),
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
    lab, n = ndimage.label(near_white, structure=np.ones((3, 3), int))
    border_labels = set(np.unique(np.concatenate(
        [lab[0, :], lab[-1, :], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(border_labels))
    # 縁のフリンジ（近白でないが白に寄った境界ピクセル）も背景側へ含める
    fringe = ndimage.binary_dilation(bg, iterations=2) & (mn >= 200)
    region = bg | fringe
    # 白背景合成の逆算: alpha は最小チャンネルから推定し、色を復元する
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


def trim(img: np.ndarray) -> tuple[np.ndarray, list[int]]:
    mask = img[:, :, 3] > ALPHA_FLOOR
    ys, xs = np.nonzero(mask)
    h, w = mask.shape
    x0 = max(0, xs.min() - PAD); x1 = min(w, xs.max() + 1 + PAD)
    y0 = max(0, ys.min() - PAD); y1 = min(h, ys.max() + 1 + PAD)
    return img[y0:y1, x0:x1], [int(x0), int(y0), int(x1), int(y1)]


def main() -> None:
    REF_DIR.mkdir(parents=True, exist_ok=True)
    UNIT_DIR.mkdir(parents=True, exist_ok=True)
    rows = []
    for card_id, name, upload_name in UNITS:
        src = UPLOAD / upload_name
        ext = src.suffix
        ref = REF_DIR / f"phase122_{card_id}_standee_source_20261224{ext}"
        if not ref.exists() or sha256(ref) != sha256(src):
            shutil.copyfile(src, ref)
        raw = Image.open(ref)
        img = np.array(raw.convert("RGBA"))
        src_size = [raw.width, raw.height]
        has_alpha = raw.mode in ("RGBA", "LA") and img[:, :, 3].min() < 250
        if has_alpha:
            processed = clean_transparent(img)
            method = "透過PNGの縁整形（alpha<=12除去・0..255リマップ、beta022方式）"
        else:
            processed = remove_white_bg(img)
            method = "白背景の境界連結近白領域のみ透過化＋縁unmultiply（衣装内部の白は保持）"
        trimmed, crop = trim(processed)
        pil = Image.fromarray(trimmed)
        if max(pil.size) > MAX_DIM:
            scale = MAX_DIM / max(pil.size)
            pil = pil.resize((round(pil.width * scale), round(pil.height * scale)),
                             Image.LANCZOS)
        dest = UNIT_DIR / f"{card_id}.png"
        pil.save(dest, optimize=True)
        rows.append({
            "cardId": card_id, "name": name, "status": "provisional",
            "sourceFile": upload_name,
            "reference": f"assets/cards/reference/{ref.name}",
            "referenceSha256": sha256(ref),
            "sourceSize": src_size, "method": method, "cropBox": crop,
            "file": f"assets/units/{card_id}.png",
            "size": [pil.width, pil.height], "sha256": sha256(dest),
        })
        print(card_id, name, pil.size, f"aspect={pil.width/pil.height:.3f}", method[:12])

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["phase122_neutral_limited_standees_20261224"] = {
        "date": "2026-12-24", "status": "provisional",
        "notes": ("Phase 12.2 無属性限定フォロワー立ち絵7種（境界の守門者・双星の旅人・"
                  "歪みの錬金術師・時を告げる車掌・星海の守護者・星骸の観測者・永劫の幼星）。"
                  "盤面表示をカード絵流用から立ち絵へ差し替えた。透過PNGはbeta022方式の縁整形、"
                  "白背景JPGは境界連結近白領域のみ透過化し縁をunmultiplyした。絵柄・色は改変していない。"
                  "原本は assets/cards/reference/phase122_* に無加工保持。双星の旅人は1体分の立ち絵で"
                  "追加召喚個体も同じ立ち絵を使う。加工スクリプト: scripts/process-phase122-standees.py"),
        "units": rows,
    }
    # Phase 12 カード絵側の standee 記述も更新
    cards = manifest.get("phase12_neutral_limited_card_art_20261224", {}).get("cards", {})
    for row in rows:
        if row["cardId"] in cards:
            cards[row["cardId"]]["standee"] = (
                f"Phase 12.2で立ち絵登録済み（{row['file']}、provisional）")
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"done: {len(rows)} units")


if __name__ == "__main__":
    main()
