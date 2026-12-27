#!/usr/bin/env python3
"""Phase 44 人形の少女着せ替え7種の切り出し。

ユーザー提供シート2枚（各3体）＋単体1枚を分割し、alphaトリミングのみ
行う。素材は透過済みのため白背景除去は行わない。絵柄・色は改変しない。
原本は assets/characters/source/ に無加工保持し、マニフェストへ記録する。

割り当て（2026-12-26 ユーザー指定）:
  シート1 左=水色マリン / 中央=黒赤ローズ（Hard報酬）/ 右=ピンクうさ耳
  シート2 左=桜着物（Expert報酬）/ 中央=薔薇メイド / 右=紫パジャマ
  単体=紺白マリン
"""
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path('/home/hatch/workspace/user/media_library/image')

# (outfitId, assetId, 出力ファイル名, シート, 位置index or None=単体, 仮名, 解放)
ITEMS = [
    ('doll-girl-marine-light', 'char.doll-girl-marine-light',
     'doll_girl_marine_light_v1.png', 'image-02ea7759.png', 0,
     '潮風のマリンドレス（仮）', '入手方法は未決定（後日決定）'),
    ('doll-girl-hard', 'char.doll-girl-hard',
     'doll_girl_hard_v1.png', 'image-02ea7759.png', 1,
     '黒薔薇のドレス（仮）', 'おもちゃの国Hard初回完全手動クリア報酬'),
    ('doll-girl-bunny', 'char.doll-girl-bunny',
     'doll_girl_bunny_v1.png', 'image-02ea7759.png', 2,
     'うさ耳ピンクドレス（仮）', '入手方法は未決定（後日決定）'),
    ('doll-girl-expert', 'char.doll-girl-expert',
     'doll_girl_expert_v1.png', 'image-85b8896e.png', 0,
     '桜の振袖（仮）', 'おもちゃの国Expert初回完全手動クリア報酬（Expert未実装）'),
    ('doll-girl-maid-rose', 'char.doll-girl-maid-rose',
     'doll_girl_maid_rose_v1.png', 'image-85b8896e.png', 1,
     '薔薇メイド衣装（仮）', '入手方法は未決定（後日決定）'),
    ('doll-girl-pajama', 'char.doll-girl-pajama',
     'doll_girl_pajama_v1.png', 'image-85b8896e.png', 2,
     '星月パジャマ（仮）', '入手方法は未決定（後日決定）'),
    ('doll-girl-marine-navy', 'char.doll-girl-marine-navy',
     'doll_girl_marine_navy_v1.png', 'image-17877179.png', None,
     '紺碧マリンドレス（仮）', '入手方法は未決定（後日決定）'),
]
REF_NAMES = {
    'image-02ea7759.png': 'phase44_doll_outfits_sheet1_source_20261226.png',
    'image-85b8896e.png': 'phase44_doll_outfits_sheet2_source_20261226.png',
    'image-17877179.png': 'phase44_doll_outfits_single_source_20261226.png',
}


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def main():
    src_dir = ROOT / 'assets/characters/source'
    src_dir.mkdir(parents=True, exist_ok=True)
    sheets = {}
    for name, ref_name in REF_NAMES.items():
        ref = src_dir / ref_name
        if not ref.exists():
            shutil.copyfile(MEDIA / name, ref)
        sheets[name] = (ref, Image.open(ref).convert('RGBA'))

    entries = []
    for outfit_id, asset_id, file_name, sheet_name, index, label, unlock in ITEMS:
        ref, im = sheets[sheet_name]
        w, h = im.size
        if index is None:
            box = (0, 0, w, h)
            position = '単体'
        else:
            box = (w * index // 3, 0, w * (index + 1) // 3, h)
            position = ['左', '中央', '右'][index]
        crop = im.crop(box)
        bbox = crop.getbbox()
        trimmed = crop.crop(bbox) if bbox else crop
        out = ROOT / 'assets/characters' / file_name
        trimmed.save(out)
        entry = {
            'id': asset_id,
            'outfitId': outfit_id,
            'name': label,
            'status': 'provisional',
            'sourceFile': sheet_name,
            'position': position,
            'reference': str(ref.relative_to(ROOT)),
            'referenceSha256': sha256(ref),
            'sourceSize': [w, h],
            'method': '3分割（単体はそのまま）＋alphaトリミングのみ。'
                      '透過済み素材のため白背景除去なし。絵柄・色改変なし',
            'cropBox': [box[0] + (bbox[0] if bbox else 0),
                        box[1] + (bbox[1] if bbox else 0),
                        box[0] + (bbox[2] if bbox else w),
                        box[1] + (bbox[3] if bbox else h)],
            'file': str(out.relative_to(ROOT)),
            'size': list(trimmed.size),
            'sha256': sha256(out),
            'unlock': unlock,
        }
        entries.append(entry)
        print(outfit_id, trimmed.size, entry['sha256'])

    manifest_path = ROOT / 'assets/asset_manifest.json'
    manifest = json.loads(manifest_path.read_text())
    manifest['phase44_doll_outfits_20261226'] = {
        'date': '2026-12-26',
        'status': 'provisional（衣装名は仮名・正式名と正式採否は確認待ち）',
        'notes': 'Phase 44 人形の少女着せ替え7種。ユーザー提供シート2枚'
                 '（各3体）＋単体1枚を分割＋alphaトリミングのみ。'
                 'シート1中央（黒赤ローズ）=Hard報酬、シート2左（桜着物）'
                 '=Expert報酬、他5種の入手方法は後日決定（当面入手不可）。'
                 '加工スクリプト: scripts/process-phase44-outfits.py',
        'assets': entries,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print('manifest updated')


if __name__ == '__main__':
    main()
