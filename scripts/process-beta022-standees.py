#!/usr/bin/env python3
"""Closed Beta 0.2.2 立ち絵14種の切り出し・透過整形。

ユーザー提供シート3点（既に透過PNG。表示上は白背景）は
assets/cards/reference/beta022_* へ原本保持したうえで、各キャラクターの
連結成分だけを抽出する。隣のキャラクターや分離した小物（インクのしずく、
記憶の結晶等）の混入・欠落を避けるため、矩形クロップではなく
アルファ>12 の連結成分を重心位置で割り当ててマスク抽出する。
縁の低アルファ残り（matting residue）は alpha<=12 を0とし、
12..254 を 0..255 へ線形リマップする。絵柄・色は改変しない。
割り当て・切り出し範囲・SHA-256 を assets/asset_manifest.json の
beta022_standees_20261221 へ登録する。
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
MIN_AREA = 100

# (sheet file in reference, source upload, grid cols, grid rows, assignments)
# assignment: (cardId, name, position label, col, row)
SHEETS = [
    ("beta022_sheet1_toy_low_20261221.png", "image-8ca216ac.png", 3, 2, [
        ("toy_u09", "いたずら人形", "左上", 0, 0),
        ("toy_u10", "修理見習い", "中央上", 1, 0),
        ("toy_u11", "人形工房の見習い", "右上", 2, 0),
        ("toy_u12", "糸操りの人形師", "左下", 0, 1),
        ("toy_u13", "小さな行進隊長", "中央下", 1, 1),
    ]),
    ("beta022_sheet2_toy_high_20261221.png", "image-f4d7631d.png", 3, 2, [
        ("toy_u14", "人形の回収屋", "左上", 0, 0),
        ("toy_u17", "人形遣いの魔女", "中央上", 1, 0),
        ("toy_u15", "人形劇の演出家", "右上", 2, 0),
        ("toy_u16", "人形劇の支配者", "左下", 0, 1),
        ("toy_t04", "防壁人形", "中央下", 1, 1),
    ]),
    ("beta022_sheet3_neutral_20261221.png", "image-dd99d1b0.png", 2, 2, [
        ("neu_u10", "インクの精霊", "左上", 0, 0),
        ("neu_u11", "小さな配達人", "右上", 1, 0),
        ("neu_u12", "記憶の収集者", "左下", 0, 1),
        ("neu_u13", "星詠みの魔女", "右下", 1, 1),
    ]),
]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    REF_DIR.mkdir(parents=True, exist_ok=True)
    UNIT_DIR.mkdir(parents=True, exist_ok=True)
    sheet_rows, unit_rows = [], []
    for ref_name, upload_name, cols, rows, assigns in SHEETS:
        src = UPLOAD / upload_name
        ref = REF_DIR / ref_name
        if not ref.exists() or sha256(ref) != sha256(src):
            shutil.copyfile(src, ref)
        img = np.array(Image.open(ref).convert("RGBA"))
        h, w = img.shape[:2]
        alpha = img[:, :, 3].astype(np.float32)
        mask = alpha > ALPHA_FLOOR
        lab, n = ndimage.label(mask, structure=np.ones((3, 3), int))
        # 連結成分を重心のグリッド位置で割り当てる
        cell_of = {(c, r): (cid, name, pos) for cid, name, pos, c, r in assigns}
        comp_owner = {}
        for i in range(1, n + 1):
            ys, xs = np.nonzero(lab == i)
            if len(xs) < MIN_AREA:
                continue
            col = min(cols - 1, int(xs.mean() / w * cols))
            row = min(rows - 1, int(ys.mean() / h * rows))
            owner = cell_of.get((col, row))
            assert owner, f"{ref_name}: 未割り当て成分 area={len(xs)} at ({xs.mean():.0f},{ys.mean():.0f})"
            comp_owner[i] = owner[0]
        # アルファ整形: 低アルファ残りを除去し 0..255 へリマップ
        clean_alpha = np.clip((alpha - ALPHA_FLOOR) / (254 - ALPHA_FLOOR) * 255, 0, 255)
        for card_id, name, pos, _c, _r in assigns:
            own = np.isin(lab, [i for i, o in comp_owner.items() if o == card_id])
            assert own.any(), card_id
            ys, xs = np.nonzero(own)
            x0 = max(0, xs.min() - PAD); x1 = min(w, xs.max() + 1 + PAD)
            y0 = max(0, ys.min() - PAD); y1 = min(h, ys.max() + 1 + PAD)
            out = img[y0:y1, x0:x1].copy()
            a = clean_alpha[y0:y1, x0:x1].copy()
            a[~own[y0:y1, x0:x1]] = 0
            out[:, :, 3] = a.astype(np.uint8)
            out[a == 0, :3] = 0
            dest = UNIT_DIR / f"{card_id}.png"
            Image.fromarray(out).save(dest, optimize=True)
            unit_rows.append({
                "cardId": card_id, "name": name,
                "sheet": f"assets/cards/reference/{ref_name}", "position": pos,
                "crop": [int(x0), int(y0), int(x1), int(y1)],
                "file": f"assets/units/{card_id}.png",
                "size": [int(x1 - x0), int(y1 - y0)],
                "sha256": sha256(dest),
            })
            print(card_id, name, pos, unit_rows[-1]["size"],
                  f"aspect={(x1-x0)/(y1-y0):.3f}")
        sheet_rows.append({
            "file": f"assets/cards/reference/{ref_name}",
            "source_upload": upload_name,
            "size": [int(w), int(h)], "sha256": sha256(ref),
        })

    manifest_path = ROOT / "assets/asset_manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["beta022_standees_20261221"] = {
        "date": "2026-12-21", "status": "provisional",
        "notes": ("Closed Beta 0.2新規ユニット13種＋防壁人形トークンの盤面立ち絵14種。"
                  "ユーザー提供シート3点（既に透過PNG）から連結成分マスクで抽出し、"
                  "縁の低アルファ残り（alpha<=12）を除去して0..255へリマップした。"
                  "絵柄・色は改変していない。正式採否未明示のためprovisional。"
                  "いたずら人形・修理見習い・人形工房の見習い・糸操りの人形師の4種は"
                  "カード絵未送付のため、立ち絵をカード絵へ流用せず仮素材のまま。"),
        "sheets": sheet_rows, "units": unit_rows,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"done: {len(unit_rows)} units")


if __name__ == "__main__":
    main()
