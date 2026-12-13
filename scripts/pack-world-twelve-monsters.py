"""Pack generated World 12 poses without repainting or removing backgrounds."""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
CELL = (384, 320)
SPECS = {
    'depot-sentry': ([0, 480, 880, 1448], [0, 360, 715, 1086]),
    'pulley-automaton': ([0, 400, 810, 1225], [0, 400, 820, 1284]),
    'resonance-wisp': ([0, 410, 840, 1312], [0, 380, 770, 1199]),
}
BEATS = {
    'idle': ['ready', 'breathe', 'ready'],
    'attack': ['anticipation', 'contact', 'follow-through'],
    'hit': ['notice', 'recoil', 'knockdown'],
}

for monster, (xs, ys) in SPECS.items():
    folder = ROOT / 'assets/monsters/world-12' / monster
    source = Image.open(folder / 'source/poses-generated.png').convert('RGBA')
    poses = []
    for row in range(3):
        for col in range(3):
            pose = source.crop((xs[col], ys[row], xs[col+1], ys[row+1]))
            bbox = pose.getchannel('A').getbbox()
            assert bbox, (monster, row, col)
            poses.append(pose.crop(bbox))
    if monster == 'pulley-automaton':
        # The first crowded master failed seam review. Use isolated replacement rows.
        for row, action in [(1, 'attack'), (2, 'hit')]:
            replacement = Image.open(folder / f'source/{action}-generated.png').convert('RGBA')
            # The separated figures are larger source drawings of the same body.
            cuts = [0, 690, 1410, replacement.width] if action == 'attack' else [0, 680, 1380, replacement.width]
            for col in range(3):
                if action == 'hit' and col == 1:
                    # Recoil reel and down-pose mallet overlap only in bounding boxes.
                    # Extract their disjoint source regions without cutting either prop.
                    pose = Image.new('RGBA', (770, replacement.height))
                    pose.alpha_composite(replacement.crop((680, 0, 1450, 500)), (0, 0))
                    pose.alpha_composite(replacement.crop((680, 500, 1300, replacement.height)), (0, 500))
                elif action == 'hit' and col == 2:
                    pose = Image.new('RGBA', (replacement.width-1380, replacement.height))
                    pose.alpha_composite(replacement.crop((1480, 0, replacement.width, 500)), (100, 0))
                    pose.alpha_composite(replacement.crop((1380, 500, replacement.width, replacement.height)), (0, 500))
                else:
                    pose = replacement.crop((cuts[col], 0, cuts[col+1], replacement.height))
                pose = pose.crop(pose.getchannel('A').getbbox())
                relative_scale = .66 if action == 'attack' else .55
                poses[row*3+col] = pose.resize((round(pose.width*relative_scale), round(pose.height*relative_scale)), Image.Resampling.LANCZOS)
    # One scale for every frame and action. Never scale up a generated master.
    scale = min(1, 344/max(p.width for p in poses), 276/max(p.height for p in poses))
    review = Image.new('RGB', (3*CELL[0], 6*CELL[1]), '#F7F7FF')
    for row, (action, beats) in enumerate(BEATS.items()):
        strip = Image.new('RGBA', (CELL[0]*3, CELL[1]))
        spaced = Image.new('RGBA', (CELL[0]*3+100, CELL[1]))
        for col, beat in enumerate(beats):
            pose = poses[row*3+col]
            raw_dir = folder / 'source-frames' / action
            raw_dir.mkdir(parents=True, exist_ok=True)
            pose.save(raw_dir / f'{col+1:02}.png')
            pose = pose.resize((round(pose.width*scale), round(pose.height*scale)), Image.Resampling.LANCZOS)
            frame = Image.new('RGBA', CELL)
            # All states share the same bottom ground line, including the held down pose.
            frame.alpha_composite(pose, ((CELL[0]-pose.width)//2, 312-pose.height))
            out_dir = folder / action
            out_dir.mkdir(exist_ok=True)
            frame.save(out_dir / f'{col+1:02}.png')
            strip.alpha_composite(frame, (col*CELL[0], 0))
            spaced.alpha_composite(frame, (col*(CELL[0]+50), 0))
            for bg_index, color in enumerate(['#F7F7FF', '#5751D8']):
                tile = Image.new('RGBA', CELL, color)
                tile.alpha_composite(frame)
                review.paste(tile.convert('RGB'), (col*CELL[0], (row*2+bg_index)*CELL[1]))
            assert frame.getchannel('A').getbbox()[0] >= 12
            assert frame.getchannel('A').getbbox()[2] <= CELL[0]-12
        name = f'{monster}-sd-{action}-strip'
        strip.save(folder / f'{name}.png', optimize=True)
        review_dir = folder / 'review'
        review_dir.mkdir(exist_ok=True)
        spaced.save(review_dir / f'{action}-spaced.png')
        manifest = {
            'image': name+'.png', 'frameWidth': CELL[0], 'frameHeight': CELL[1],
            'frameCount': 3, 'layout': 'horizontal', 'facing': 'left',
            'anchor': {'x': 0.5, 'y': 0.975}, 'sourceFrameGapPx': 50,
            'source': 'source/poses-generated.png', 'scale': scale,
            'loop': action == 'idle', 'holdLastFrame': action == 'hit',
            'frames': [{'name': beat, 'durationMs': 260 if action == 'idle' else 180,
                        **({'hit': True} if action == 'attack' and col == 1 else {})}
                       for col, beat in enumerate(beats)],
        }
        (folder / f'{name}.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    review.save(folder / 'review/all-states-light-violet.jpg', quality=92)
    print(monster, 'packed 9 frames', 'scale', round(scale, 3))

background = ROOT / 'assets/environments/world-12'
Image.open(background / 'source/white-dust-depot-battle.png').convert('RGB').save(
    background / 'white-dust-depot-battle.webp', quality=88, method=6)
