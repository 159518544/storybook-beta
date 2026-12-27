#!/usr/bin/env python3
# Phase 31 魔法の国新規カード6種のカード絵。ユーザー提供シート1点
# （3列2行）を象限分割し、境界から4px内側を基準にカード絵窓546x600へ
# 中心クロップ＋リサイズのみ。絵柄・色改変なし。原本保持・マニフェスト登録。
import hashlib, json, shutil
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path.home() / "workspace/user/media_library/image"
ART_DIR = ROOT / "assets/cards/art"; REF_DIR = ROOT / "assets/cards/reference"
MANIFEST = ROOT / "assets/asset_manifest.json"
TARGET_W, TARGET_H, INSET = 546, 600, 4
SRC = "image-7f7b915a.png"
CELLS = [(0,0,"mgc_ur06","永劫の断罪"),(1,0,"mgc_sr11","繰り返す災禍"),
 (2,0,"mgc_sr12","魔力の奔流"),(0,1,"mgc_r12","魔導の刻印"),
 (1,1,"mgc_ur07","世界終焉の大魔法"),(2,1,"mgc_t07","魔導弾")]
def sha256(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def crop_box(box):
    x0,y0,x1,y1 = box; w,h = x1-x0, y1-y0; ratio = TARGET_W/TARGET_H
    if w/h > ratio:
        cw = int(h*ratio); cx = x0+(w-cw)//2; return (cx,y0,cx+cw,y1)
    ch = int(w/ratio); cy = y0+(h-ch)//2; return (x0,cy,x1,cy+ch)
def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    src = MEDIA/SRC
    if not src.exists(): raise SystemExit(f"missing {src}")
    ref_name = f"phase31_sheet_{Path(SRC).stem}_source_20261225{src.suffix.lower()}"
    ref_path = REF_DIR/ref_name
    if ref_path.exists() and sha256(ref_path) != sha256(src):
        raise SystemExit("reference exists with different content")
    shutil.copyfile(src, ref_path)
    cards = {}
    with Image.open(src) as im:
        im = im.convert("RGB"); W,H = im.size
        for col,row,card_id,name in CELLS:
            cell = (round(col*W/3)+INSET, round(row*H/2)+INSET,
                    round((col+1)*W/3)-INSET, round((row+1)*H/2)-INSET)
            box = crop_box(cell); out = ART_DIR/f"{card_id}.png"
            im.crop(box).resize((TARGET_W,TARGET_H), Image.LANCZOS).save(out,"PNG",optimize=True)
            cards[card_id] = {"name":name,"status":"provisional","sourceFile":SRC,
              "reference":f"assets/cards/reference/{ref_name}",
              "referenceSha256":sha256(ref_path),"cell":[col,row],
              "cellBoxInset4":list(cell),"cropBox":list(box),
              "file":f"assets/cards/art/{card_id}.png","size":[TARGET_W,TARGET_H],
              "sha256":sha256(out),"standee":"スペル（盤面に出ない）"}
            print(card_id,name,cell,box)
    assert len(cards)==6
    manifest["phase31_magic_card_art_20261225"] = {
      "date":"2026-12-25","status":"provisional",
      "notes":("Phase 31 魔法の国新規カード6種（収集5種＋生成専用1種）のカード絵。"
        "ユーザー提供シート1点（3列2行）を象限分割し、境界4px内側基準で"
        "546x600中心クロップ＋リサイズのみ。絵柄・色改変なし。原本保持。"
        "加工スクリプト: scripts/process-phase31-card-art.py"),
      "sheets":{SRC:{"reference":f"assets/cards/reference/{ref_name}",
        "referenceSha256":sha256(ref_path),"size":[W,H],"grid":[3,2]}},
      "cards":cards}
    MANIFEST.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("manifest updated", len(cards))
if __name__=="__main__": main()
