#!/usr/bin/env python3
"""Phase 20 魔法の国フォロワー立ち絵20種の差し替え。

ユーザー提供シート4点（各5体横並び、白背景）を assets/units/ へ登録し、
盤面表示を仮アイコンから立ち絵へ差し替える。原本シートは
assets/cards/reference/ へ無加工保持。
- 透過PNGシート（シート1・2・4）: beta022/Phase12.2 と同じ縁整形
  （alpha<=12 を0、12..254 を 0..255 へリマップ）。
- 白背景JPGシート（シート3）: 画像境界と連結した近白領域のみを背景として
  透過化する。衣装内部の白は境界と連結しないため保持される。縁は
  白背景合成の逆算（unmultiply）でハローを除去する。
- 個体抽出: 連結成分ごとに重心xで5枠のいずれかへ割り当て、枠をまたぐ
  エフェクトや分離した小物（本・砂時計・星等）も元の個体へ含める。
絵柄・色は改変しない。割り当て・処理・SHA-256 を asset_manifest.json の
phase20_magic_standees_20261224 へ登録する（provisional）。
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
MAX_DIM = 1024

# (sheet file, [(cardId, name) x5 左から])
SHEETS = [
    ("image-0eaaff06.png", [
        ("mgc_n01", "魔導書の使い魔"), ("mgc_n02", "学院の優等生"),
        ("mgc_n03", "魔力喰らいの精霊"), ("mgc_n04", "見習い魔法使い"),
        ("mgc_r01", "魔導学院の研究者")]),
    ("image-90503691.png", [
        ("mgc_r02", "連鎖の魔術師"), ("mgc_r03", "魔法陣の守護者"),
        ("mgc_r04", "魔力を宿す魔剣士"), ("mgc_r05", "禁書の管理人"),
        ("mgc_sr01", "魔導学院の主席研究官")]),
    ("image-565e164b.jpg", [
        ("mgc_sr02", "連鎖を紡ぐ魔女"), ("mgc_sr03", "魔法陣の支配者"),
        ("mgc_sr05", "翠玉の魔導騎士"), ("mgc_sr06", "魔力を写す双子"),
        ("mgc_sr07", "星詠みの預言者")]),
    ("image-22282765.png", [
        ("mgc_ur01", "禁書を統べる少女"), ("mgc_ur03", "魔力の根源・アルカナ"),
        ("mgc_t02", "召喚された魔法生物"), ("mgc_t03", "混沌の魔法精霊"),
        ("mgc_t04", "契約魔人")]),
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
    # エフェクトや髪に囲まれた大きな純白ポケット（背景の透け）も背景側へ含める。
    # 衣装の白は純白の大面積成分にならないため保持される。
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


def extract_figures(img: np.ndarray, count: int = 5):
    """連結成分を重心xで count 枠へ割り当て、個体ごとのRGBAと切り出し範囲を返す。"""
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
        # 枠内の小ノイズ（数ピクセルの孤立成分）は除く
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


def main() -> None:
    REF_DIR.mkdir(parents=True, exist_ok=True)
    UNIT_DIR.mkdir(parents=True, exist_ok=True)
    rows = []
    for sheet_no, (upload_name, units) in enumerate(SHEETS, start=1):
        src = UPLOAD / upload_name
        ext = src.suffix
        ref = REF_DIR / f"phase20_sheet{sheet_no}_standees_source_20261224{ext}"
        if not ref.exists() or sha256(ref) != sha256(src):
            shutil.copyfile(src, ref)
        raw = Image.open(ref)
        img = np.array(raw.convert("RGBA"))
        has_alpha = raw.mode in ("RGBA", "LA") and img[:, :, 3].min() < 250
        if has_alpha:
            processed = clean_transparent(img)
            method = ("透過PNGシートの縁整形（alpha<=12除去・0..255リマップ、"
                      "beta022方式）＋連結成分の重心xで個体抽出")
        else:
            processed = remove_white_bg(img)
            method = ("白背景JPGシートの境界連結近白領域のみ透過化＋縁unmultiply"
                      "（衣装内部の白は保持）＋連結成分の重心xで個体抽出")
        figures = extract_figures(processed, len(units))
        for (card_id, name), (fig, crop) in zip(units, figures):
            pil = Image.fromarray(fig)
            if max(pil.size) > MAX_DIM:
                scale = MAX_DIM / max(pil.size)
                pil = pil.resize(
                    (round(pil.width * scale), round(pil.height * scale)),
                    Image.LANCZOS)
            dest = UNIT_DIR / f"{card_id}.png"
            pil.save(dest, optimize=True)
            rows.append({
                "cardId": card_id, "name": name, "status": "provisional",
                "sheet": sheet_no, "sourceFile": upload_name,
                "reference": f"assets/cards/reference/{ref.name}",
                "referenceSha256": sha256(ref),
                "sourceSize": [raw.width, raw.height], "method": method,
                "cropBox": crop,
                "file": f"assets/units/{card_id}.png",
                "size": [pil.width, pil.height], "sha256": sha256(dest),
            })
            print(card_id, name, pil.size,
                  f"aspect={pil.width / pil.height:.3f}", crop)

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["phase20_magic_standees_20261224"] = {
        "date": "2026-12-24", "status": "provisional",
        "notes": ("Phase 20 魔法の国フォロワー立ち絵20種（N4・R5・SR6・UR2・"
                  "生成専用3）。盤面表示を仮アイコンから立ち絵へ差し替えた。"
                  "シート1・2・4は透過PNGでbeta022方式の縁整形、シート3は"
                  "白背景JPGで境界連結近白領域のみ透過化し縁をunmultiplyした。"
                  "個体抽出は連結成分の重心xによる5枠割り当てで、枠をまたぐ"
                  "エフェクトや分離した小物も元の個体へ含めた。絵柄・色は"
                  "改変していない。原本シートは assets/cards/reference/"
                  "phase20_sheet*_standees_source_20261224.* に無加工保持。"
                  "カード絵は分離管理のまま。加工スクリプト: "
                  "scripts/process-phase20-standees.py"),
        "units": rows,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print(f"done: {len(rows)} units")


if __name__ == "__main__":
    main()
