#!/usr/bin/env python3
"""Phase 44 天才魔法少女（魔法リーダー）着せ替え8種の切り出し。

ユーザー提供シート3枚（各3体）から、シート2左（黒紫魔法衣装・実装済み）
を除外した8体を分割し、alphaトリミングのみ行う。素材は透過済みのため
白背景除去は行わない。絵柄・色は改変しない。原本は
assets/characters/source/ に無加工保持し、マニフェストへ記録する。
入手方法は後日決定（当面入手不可）。
"""
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MEDIA = Path('/home/hatch/workspace/user/media_library/image')

# (outfitId, assetId, 出力ファイル名, シート, 位置index, 仮名)
ITEMS = [
    ('magic-girl-alchemist', 'char.magic-girl-alchemist',
     'magic_girl_alchemist_v1.png', 'image-50e02257.png', 0,
     '白衣の錬金術師（仮）'),
    ('magic-girl-green-dress', 'char.magic-girl-green-dress',
     'magic_girl_green_dress_v1.png', 'image-50e02257.png', 1,
     '翠のドレス（仮）'),
    ('magic-girl-witch', 'char.magic-girl-witch',
     'magic_girl_witch_v1.png', 'image-50e02257.png', 2,
     '紫の魔女衣装（仮）'),
    # シート2左（黒紫魔法衣装）は実装済みのため除外
    ('magic-girl-beret', 'char.magic-girl-beret',
     'magic_girl_beret_v1.png', 'image-6bc0039b.png', 1,
     'ベレー帽の私服（仮）'),
    ('magic-girl-white-gold', 'char.magic-girl-white-gold',
     'magic_girl_white_gold_v1.png', 'image-6bc0039b.png', 2,
     '白金の衣装（仮）'),
    ('magic-girl-swimsuit', 'char.magic-girl-swimsuit',
     'magic_girl_swimsuit_v1.png', 'image-262fe5ad.png', 0,
     '水着（仮）'),
    ('magic-girl-bunny-tailcoat', 'char.magic-girl-bunny-tailcoat',
     'magic_girl_bunny_tailcoat_v1.png', 'image-262fe5ad.png', 1,
     'バニー帽子の燕尾服（仮）'),
    ('magic-girl-apron', 'char.magic-girl-apron',
     'magic_girl_apron_v1.png', 'image-262fe5ad.png', 2,
     '料理エプロン（仮）'),
]
REF_NAMES = {
    'image-50e02257.png': 'phase44_magic_outfits_sheet1_source_20261226.png',
    'image-6bc0039b.png': 'phase44_magic_outfits_sheet2_source_20261226.png',
    'image-262fe5ad.png': 'phase44_magic_outfits_sheet3_source_20261226.png',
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
    for outfit_id, asset_id, file_name, sheet_name, index, label in ITEMS:
        ref, im = sheets[sheet_name]
        w, h = im.size
        # 分割位置は3体の間の余白（alphaなし列）の中央にする。
        # 単純な3等分では隣の衣装の断片が入り込むシートがあるため。
        alpha = im.getchannel('A')
        cols = [alpha.crop((x, 0, x + 1, h)).getextrema()[1] > 10
                for x in range(w)]
        runs, start = [], None
        for x, occupied in enumerate(cols):
            if occupied and start is None:
                start = x
            if not occupied and start is not None:
                runs.append((start, x - 1)); start = None
        if start is not None:
            runs.append((start, w - 1))
        runs = [r for r in runs if r[1] - r[0] > 5]
        assert len(runs) == 3, (sheet_name, runs)
        bounds = [0,
                  (runs[0][1] + runs[1][0]) // 2,
                  (runs[1][1] + runs[2][0]) // 2, w]
        box = (bounds[index], 0, bounds[index + 1], h)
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
            'position': ['左', '中央', '右'][index],
            'reference': str(ref.relative_to(ROOT)),
            'referenceSha256': sha256(ref),
            'sourceSize': [w, h],
            'method': '余白中央で3分割＋alphaトリミングのみ。透過済み素材のため'
                      '白背景除去なし。絵柄・色改変なし',
            'cropBox': [box[0] + (bbox[0] if bbox else 0),
                        box[1] + (bbox[1] if bbox else 0),
                        box[0] + (bbox[2] if bbox else w),
                        box[1] + (bbox[3] if bbox else h)],
            'file': str(out.relative_to(ROOT)),
            'size': list(trimmed.size),
            'sha256': sha256(out),
            'unlock': '入手方法は未決定（後日決定・当面入手不可）',
        }
        entries.append(entry)
        print(outfit_id, trimmed.size, entry['sha256'])

    manifest_path = ROOT / 'assets/asset_manifest.json'
    manifest = json.loads(manifest_path.read_text())
    manifest['phase44_magic_outfits_20261226'] = {
        'date': '2026-12-26',
        'status': 'provisional（衣装名は仮名・正式名と正式採否は確認待ち）',
        'notes': 'Phase 44 天才魔法少女着せ替え8種。ユーザー提供シート3枚'
                 '（各3体）からシート2左（黒紫魔法衣装・実装済み）を除外し'
                 '余白中央で分割＋alphaトリミングのみ。入手方法は後日決定'
                 '（当面入手不可）。加工スクリプト: '
                 'scripts/process-phase44-magic-outfits.py',
        'assets': entries,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print('manifest updated')


if __name__ == '__main__':
    main()
