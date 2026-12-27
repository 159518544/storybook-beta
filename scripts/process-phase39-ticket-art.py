#!/usr/bin/env python3
"""Phase 39 Expert/Lunatic 切符素材の切り出し。

ユーザー提供シート（上段=Expert青、下段=Lunatic紫）を上下分割し、
alphaトリミングのみ行う。絵柄・色は改変しない。原本は
assets/cards/reference/ に無加工保持し、マニフェストへ記録する。
難易度名・鍵・クリア回数・NEWは画像に焼き込まずUI側で表示する。
"""
import hashlib
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Path('/home/hatch/workspace/user/media_library/image/image-fe942b8b.png')
REF = ROOT / 'assets/cards/reference/phase39_ticket_sheet_source_20261225.png'


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def main():
    REF.parent.mkdir(parents=True, exist_ok=True)
    if not REF.exists():
        shutil.copyfile(SRC, REF)
    im = Image.open(REF).convert('RGBA')
    w, h = im.size
    halves = {'expert': (0, 0, w, h // 2), 'lunatic': (0, h // 2, w, h)}
    entries = []
    for diff_id, box in halves.items():
        crop = im.crop(box)
        bbox = crop.getbbox()
        trimmed = crop.crop(bbox) if bbox else crop
        # 既存切符（474x237 ≒ 2:1）と表示サイズを統一するため、
        # 絵柄を改変せず透明余白で2:1へ揃える（見切れ防止）。
        target_h = trimmed.width // 2
        if trimmed.height < target_h:
            canvas = Image.new('RGBA', (trimmed.width, target_h), (0, 0, 0, 0))
            canvas.paste(trimmed, (0, (target_h - trimmed.height) // 2))
            trimmed = canvas
        out = ROOT / f'assets/world-select/ticket_{diff_id}.png'
        trimmed.save(out)
        entries.append({
            'assetId': f'ticket.{diff_id}',
            'difficultyId': diff_id,
            'status': 'provisional',
            'sourceFile': 'image-fe942b8b.png',
            'reference': str(REF.relative_to(ROOT)),
            'referenceSha256': sha256(REF),
            'sourceSize': [w, h],
            'method': '上下分割（上段Expert/下段Lunatic）＋alphaトリミング＋既存切符2:1へ透明余白。絵柄・色改変なし',
            'cropBox': [box[0] + (bbox[0] if bbox else 0),
                        box[1] + (bbox[1] if bbox else 0),
                        box[0] + (bbox[2] if bbox else w),
                        box[1] + (bbox[3] if bbox else h)],
            'file': str(out.relative_to(ROOT)),
            'size': list(trimmed.size),
            'sha256': sha256(out),
        })
        print(diff_id, trimmed.size, entries[-1]['sha256'])
    manifest_path = ROOT / 'assets/asset_manifest.json'
    manifest = json.loads(manifest_path.read_text())
    manifest['phase39_difficulty_tickets_20261225'] = {
        'date': '2026-12-25',
        'status': 'provisional',
        'notes': 'Phase 39 難易度切符 Expert（青）/ Lunatic（紫）。'
                 'ユーザー提供シート上下分割＋alphaトリミングのみ。'
                 '難易度名・鍵・クリア回数・NEWはUI表示（焼き込みなし）。'
                 '加工スクリプト: scripts/process-phase39-ticket-art.py',
        'assets': entries,
    }
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print('manifest updated')


if __name__ == '__main__':
    main()
