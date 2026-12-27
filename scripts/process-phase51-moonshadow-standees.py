#!/usr/bin/env python3
"""Phase 51 月影フォロワー盤面用立ち絵27種の登録。

ユーザー提供シート（2026-12-26 18:58 JST、3列x2段・白/透過背景）を
assets/units/ へ登録し、盤面表示を仮アイコンから立ち絵へ差し替える。
- シート1 image-e16bcf32.png（1536x1024 透過PNG）: R01昼・R02・R03 /
  R04・R05昼・R06
- シート2 image-2b81c7c9.png（1086x1448 透過PNG）: N01・N02・N03 /
  N04・N05昼・N06
- シート4 image-05910666.png（1536x1024 透過PNG、追加指示）:
  GSR03・GUR01・GUR02 / GUR03・T01・空欄
- シート5 image-5db5f199.png（1536x1024 透過PNG、追加指示）:
  SR01昼・SR02・SR03 / UR01・UR02・UR03
- シート6 image-b5ceb29a.png（1199x1312 透過PNG、2列x2段、追加指示）:
  N05夜・R01夜 / R05夜・SR01夜（二重形態の夜形態立ち絵4点）
- シート3 image-76e4c8e6.jpg（1536x1024 白背景JPG）はシート1と同一
  割り当ての重複提供。同解像度だがJPGは白背景・非可逆圧縮のため、
  透過済み無劣化PNGのシート1を採用し、シート3は原本のみ保持して
  抽出には使わない（判断は報告書・マニフェストに記録）。
透過PNGは beta022/Phase20 方式の縁整形。シート1は背景の白いグローで
個体同士が連結するため alpha 下限を128とし、シート2は12とする。
個体抽出は連結成分の重心が属する3x2セルへ割り当て、分離した小物も
元の個体へ含める。絵柄・色は改変しない。二重形態 N05/R01/R05/SR01 は昼夜両形態の立ち絵を個別登録し、
戦闘中の昼夜で切り替える。
原本シートは assets/cards/reference/ へ無加工保持し、割り当て・処理・
SHA-256 を asset_manifest.json の phase51_moonshadow_standees_20261226
へ登録する（provisional）。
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
COLS, ROWS = 3, 2

# (sheet file, 採用するか, alpha下限, 列数, 段数, [(出力名, cardId, name, form)])
SHEETS = [
    ("image-e16bcf32.png", True, 128, 3, 2, [
        ("moon_r01_day", "moon_r01", "薔薇園の令嬢", "day"),
        ("moon_r02", "moon_r02", "白銀の聖騎士", None),
        ("moon_r03", "moon_r03", "紅月の狩人", None),
        ("moon_r04", "moon_r04", "血晶の管理人", None),
        ("moon_r05_day", "moon_r05", "仮面の伯爵", "day"),
        ("moon_r06", "moon_r06", "追放された混血児", None)]),
    ("image-2b81c7c9.png", True, 12, 3, 2, [
        ("moon_n01", "moon_n01", "夜に怯える街の少女", None),
        ("moon_n02", "moon_n02", "白銀の見習い騎士", None),
        ("moon_n03", "moon_n03", "紅月のコウモリ", None),
        ("moon_n04", "moon_n04", "血に飢えた眷属", None),
        ("moon_n05_day", "moon_n05", "王都の使用人", "day"),
        ("moon_n06", "moon_n06", "薔薇園の庭師", None)]),
    ("image-76e4c8e6.jpg", False, None, 3, 2, [
        ("moon_r01_day", "moon_r01", "薔薇園の令嬢", "day"),
        ("moon_r02", "moon_r02", "白銀の聖騎士", None),
        ("moon_r03", "moon_r03", "紅月の狩人", None),
        ("moon_r04", "moon_r04", "血晶の管理人", None),
        ("moon_r05_day", "moon_r05", "仮面の伯爵", "day"),
        ("moon_r06", "moon_r06", "追放された混血児", None)]),
    ("image-05910666.png", True, 12, 3, 2, [
        ("moon_gsr03", "moon_gsr03", "偽りの聖女・ヴェルリア", None),
        ("moon_gur01", "moon_gur01", "白夜と紅月の守護姫", None),
        ("moon_gur02", "moon_gur02", "血禍の支配者", None),
        ("moon_gur03", "moon_gur03", "終夜の執行者・ノクティス", None),
        ("moon_t01", "moon_t01", "白銀騎士", None),
        None]),
    ("image-5db5f199.png", True, 12, 3, 2, [
        ("moon_sr01_day", "moon_sr01", "仮面舞踏会の女主人", "day"),
        ("moon_sr02", "moon_sr02", "血狂いの処刑人", None),
        ("moon_sr03", "moon_sr03", "月影を操る魔女", None),
        ("moon_ur01", "moon_ur01", "紅月の吸血姫", None),
        ("moon_ur02", "moon_ur02", "白銀の聖女", None),
        ("moon_ur03", "moon_ur03", "原初の吸血鬼", None)]),
    ("image-b5ceb29a.png", True, 12, 2, 2, [
        ("moon_n05_night", "moon_n05", "王都の使用人", "night"),
        ("moon_r01_night", "moon_r01", "薔薇園の令嬢", "night"),
        ("moon_r05_night", "moon_r05", "仮面の伯爵", "night"),
        ("moon_sr01_night", "moon_sr01", "仮面舞踏会の女主人", "night")]),
]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def clean_transparent(img: np.ndarray, floor: int) -> np.ndarray:
    alpha = img[:, :, 3].astype(np.float32)
    clean = np.clip((alpha - floor) / (254 - floor) * 255, 0, 255)
    out = img.copy()
    out[:, :, 3] = clean.astype(np.uint8)
    out[clean == 0, :3] = 0
    return out


def extract_figures(img: np.ndarray, floor: int, cols: int, rows: int):
    """連結成分を重心の属するセルへ割り当て、個体RGBAと範囲を返す。"""
    mask = img[:, :, 3] > 0  # clean後のalpha
    lab, n = ndimage.label(mask, structure=np.ones((3, 3), int))
    h, w = mask.shape
    cell_of = np.full(n + 1, -1, dtype=int)
    for label_id in range(1, n + 1):
        ys, xs = np.nonzero(lab == label_id)
        if len(xs) == 0:
            continue
        col = min(cols - 1, int(xs.mean() / w * cols))
        row = min(rows - 1, int(ys.mean() / h * rows))
        cell_of[label_id] = row * cols + col
    figures = []
    for cell in range(cols * rows):
        keep = np.isin(lab, np.nonzero(cell_of == cell)[0])
        sub_lab, sub_n = ndimage.label(keep, structure=np.ones((3, 3), int))
        sizes = np.bincount(sub_lab.ravel())
        keep = np.isin(sub_lab, [i for i in range(1, sub_n + 1)
                                 if sizes[i] >= 20])
        if not keep.any():
            figures.append((None, None)); continue
        out = np.where(keep[:, :, None], img, 0).astype(np.uint8)
        ys, xs = np.nonzero(keep)
        x0 = max(0, xs.min() - PAD); x1 = min(w, xs.max() + 1 + PAD)
        y0 = max(0, ys.min() - PAD); y1 = min(h, ys.max() + 1 + PAD)
        figures.append((out[y0:y1, x0:x1],
                        [int(x0), int(y0), int(x1), int(y1)]))
    return figures


def main() -> None:
    REF_DIR.mkdir(parents=True, exist_ok=True)
    UNIT_DIR.mkdir(parents=True, exist_ok=True)
    rows = {}
    sheets_meta = {}
    for sheet_no, (upload_name, adopted, floor, cols, rows_n, units) in enumerate(SHEETS, start=1):
        src = UPLOAD / upload_name
        ref = REF_DIR / (f"phase51_sheet{sheet_no}_standees_source_"
                         f"20261226{src.suffix}")
        if not ref.exists() or sha256(ref) != sha256(src):
            shutil.copyfile(src, ref)
        raw = Image.open(ref)
        sheets_meta[upload_name] = {
            "sheet": sheet_no, "adopted": adopted,
            "reference": f"assets/cards/reference/{ref.name}",
            "referenceSha256": sha256(ref),
            "sourceSize": [raw.width, raw.height], "sourceMode": raw.mode,
            "alphaFloor": floor, "grid": [cols, rows_n],
            "cells": [[u[1], u[3]] if u else None for u in units],
        }
        if not adopted:
            print(f"sheet{sheet_no} {upload_name}: 重複提供のため不採用"
                  "（原本のみ保持）")
            continue
        img = clean_transparent(np.array(raw.convert("RGBA")), floor)
        method = (f"透過PNGシートの縁整形（alpha<={floor}除去・0..255リマップ、"
                  "beta022/Phase20方式）＋連結成分の重心セル（3x2）"
                  "割り当てで個体抽出")
        figures = extract_figures(img, floor, cols, rows_n)
        for unit, (fig, crop) in zip(units, figures):
            if unit is None:
                print(f"sheet{sheet_no}: 空欄セルは未使用")
                continue
            out_name, card_id, name, form = unit
            pil = Image.fromarray(fig)
            if max(pil.size) > MAX_DIM:
                scale = MAX_DIM / max(pil.size)
                pil = pil.resize(
                    (round(pil.width * scale), round(pil.height * scale)),
                    Image.LANCZOS)
            dest = UNIT_DIR / f"{out_name}.png"
            pil.save(dest, optimize=True)
            rows[out_name] = {
                "cardId": card_id, "name": name, "form": form,
                "status": "provisional", "sheet": sheet_no,
                "sourceFile": upload_name,
                "reference": f"assets/cards/reference/{ref.name}",
                "referenceSha256": sha256(ref),
                "sourceSize": [raw.width, raw.height], "method": method,
                "cropBox": crop, "file": f"assets/units/{out_name}.png",
                "size": [pil.width, pil.height], "sha256": sha256(dest),
            }
            print(out_name, name, pil.size,
                  f"aspect={pil.width / pil.height:.3f}", crop)

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["phase51_moonshadow_standees_20261226"] = {
        "date": "2026-12-26", "status": "provisional",
        "notes": ("Phase 51 月影フォロワー盤面用立ち絵27点（N01〜N06・"
                  "R01〜R06・SR01〜SR03・UR01〜UR03・限定GSR03/GUR01〜"
                  "GUR03・生成専用T01・二重形態N05/R01/R05/SR01の夜形態4点、"
                  "二重形態は昼夜両形態を個別登録し戦闘中の昼夜で切替、"
                  "）。盤面表示を仮アイコンから立ち絵へ差し替えた。"
                  "シート1・2・4・5・6は透過PNGでbeta022/Phase20方式の縁整形（シート1は"
                  "背景グロー連結回避のためalpha下限128、他は12）＋"
                  "連結成分の重心セル割り当てで個体抽出。シート3は"
                  "シート1と同一割り当ての重複提供（同解像度1536x1024の"
                  "白背景JPG）で、透過済み無劣化PNGのシート1を採用し"
                  "シート3は原本保持のみで抽出に使っていない。絵柄・色は"
                  "改変していない。原本シートは assets/cards/reference/"
                  "phase51_sheet*_standees_source_20261226.* に無加工保持。"
                  "カード絵は分離管理のまま。加工スクリプト: "
                  "scripts/process-phase51-moonshadow-standees.py"),
        "sheets": sheets_meta,
        "units": rows,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8")
    print(f"done: {len(rows)} units")


if __name__ == "__main__":
    main()
