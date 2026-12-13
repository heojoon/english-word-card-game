"""Normalize generated World 12 boss poses; preserve alpha and source masters."""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CELL = (448, 384)
# Measured transparent separators of the archived generated sheets.
SPECS = {
    'bran': ([0, 475, 950, 1536], [0, 335, 684, 1024]),
    'selka': ([0, 500, 1000, 1536], [0, 340, 680, 1024]),
}
BEATS = {
    'idle': ['ready', 'breathe', 'ready'],
    'attack': ['anticipation', 'contact', 'follow-through'],
    'hit': ['notice', 'strongest-recoil', 'complete-knockdown'],
}


def pack(boss, xs, ys):
    folder = ROOT / 'assets/monsters/world-12' / boss
    original = Image.open(folder / 'source/poses-generated.png').convert('RGBA')
    # Generator leaves near-invisible alpha dust across otherwise empty RGB.
    # Remove only alpha <= 8/255; retain costume white and colored magic.
    # The untouched original is archived independently above.
    original.putalpha(original.getchannel('A').point(lambda a: 0 if a <= 8 else a))
    poses = []
    for row in range(3):
        for col in range(3):
            pose = original.crop((xs[col], ys[row], xs[col+1], ys[row+1]))
            bbox = pose.getchannel('A').getbbox()
            assert bbox, (boss, row, col)
            poses.append(pose.crop(bbox))
    if boss == 'selka':
        replacement = Image.open(folder / 'source/attack-generated.png').convert('RGBA')
        replacement.putalpha(replacement.getchannel('A').point(lambda a: 0 if a <= 8 else a))
        cuts = [0, 680, 1330, replacement.width]
        for col in range(3):
            pose = replacement.crop((cuts[col], 0, cuts[col+1], replacement.height))
            pose = pose.crop(pose.getchannel('A').getbbox())
            # Replacement drawings have twice the source body size; bring all
            # three back to the original row's 314 px standing body height.
            pose = pose.resize((round(pose.width*.495), round(pose.height*.495)), Image.Resampling.LANCZOS)
            poses[3+col] = pose
    scale = min(1, 404/max(p.width for p in poses), 340/max(p.height for p in poses))
    review = Image.new('RGB', (CELL[0]*3, CELL[1]*6), '#FFFFFF')
    bounds = {}
    for row, (action, beats) in enumerate(BEATS.items()):
        strip = Image.new('RGBA', (CELL[0]*3, CELL[1]))
        spaced = Image.new('RGBA', (CELL[0]*3+100, CELL[1]))
        for col, beat in enumerate(beats):
            source = poses[row*3+col]
            raw_dir = folder / 'source-frames' / action
            raw_dir.mkdir(parents=True, exist_ok=True)
            source.save(raw_dir / f'{col+1:02}.png')
            pose = source.resize((round(source.width*scale), round(source.height*scale)), Image.Resampling.LANCZOS)
            frame = Image.new('RGBA', CELL)
            frame.alpha_composite(pose, ((CELL[0]-pose.width)//2, 374-pose.height))
            out_dir = folder / action
            out_dir.mkdir(exist_ok=True)
            frame.save(out_dir / f'{col+1:02}.png')
            bbox = frame.getchannel('A').getbbox()
            assert bbox[0] >= 20 and bbox[2] <= CELL[0]-20, (boss, action, col, bbox)
            assert bbox[1] >= 20 and bbox[3] == 374, (boss, action, col, bbox)
            bounds[f'{action}-{col+1}'] = bbox
            strip.alpha_composite(frame, (col*CELL[0], 0))
            spaced.alpha_composite(frame, (col*(CELL[0]+50), 0))
            for bg_index, color in enumerate(['#FFFFFF', '#5751D8']):
                tile = Image.new('RGBA', CELL, color)
                tile.alpha_composite(frame)
                review.paste(tile.convert('RGB'), (col*CELL[0], (row*2+bg_index)*CELL[1]))
        name = f'{boss}-sd-{action}-strip'
        strip.save(folder / f'{name}.png', optimize=True)
        review_dir = folder / 'review'
        review_dir.mkdir(exist_ok=True)
        spaced.save(review_dir / f'{action}-spaced.png')
        # Archive source-resolution frames with a deterministic exact 50 px gap.
        source_cell = (max(p.width for p in poses), max(p.height for p in poses))
        source_spaced = Image.new('RGBA', (3*source_cell[0]+100, source_cell[1]))
        for col in range(3):
            p = poses[row*3+col]
            source_spaced.alpha_composite(p, (col*(source_cell[0]+50)+(source_cell[0]-p.width)//2, source_cell[1]-p.height))
        source_spaced.save(folder / 'source' / f'{action}-spaced-master.png')
        for gap in range(2):
            left = CELL[0] + gap*(CELL[0]+50)
            assert spaced.crop((left, 0, left+50, CELL[1])).getchannel('A').getbbox() is None
        manifest = {
            'image': name+'.png', 'frameWidth': CELL[0], 'frameHeight': CELL[1],
            'frameCount': 3, 'layout': 'horizontal', 'facing': 'left',
            'anchor': {'x': .5, 'y': .975}, 'sourceFrameGapPx': 50,
            'source': 'source/attack-generated.png' if boss == 'selka' and action == 'attack' else 'source/poses-generated.png',
            'sourceMaster': f'source/{action}-spaced-master.png',
            'spacedMaster': f'review/{action}-spaced.png',
            'normalizationScale': scale, 'groundLinePx': 374,
            'loop': action == 'idle', 'holdLastFrame': action == 'hit',
            'frames': [{'name': beat, 'durationMs': 300 if action == 'idle' else 180,
                        **({'hit': True} if action == 'attack' and col == 1 else {}),
                        **({'finalHold': True} if action == 'hit' and col == 2 else {})}
                       for col, beat in enumerate(beats)],
        }
        (folder / f'{name}.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf-8')
    review.save(folder / 'review/all-states-light-violet.jpg', quality=94)
    mobile = review.resize((448, 768), Image.Resampling.LANCZOS)
    mobile.save(folder / 'review/mobile-light-violet.jpg', quality=94)
    report = {'runtimeCell': CELL, 'runtimeStripSize': [1344,384], 'spacedMasterSize': [1444,384],
              'sourceFrameGapPx': 50, 'frameAlphaBounds': bounds, 'normalizationScale': scale,
              'alphaDustCleanup': 'alpha <= 8/255 only; no RGB/color key',
              'browserReview': 'not run; user did not request browser checks',
              'userApproval': False}
    (folder / 'review/asset-integrity.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')
    print(boss, '9 frames packed, scale', round(scale, 4))


if __name__ == '__main__':
    for name, cuts in SPECS.items():
        pack(name, *cuts)
