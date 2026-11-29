"""Normalize generated RGBA poses without color-keying the silver armor."""
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / 'assets/monsters/world-11/convoy-guard'
source = Image.open(ROOT / 'source/poses-generated.png')
assert source.mode == 'RGBA' and source.getchannel('A').getextrema() == (0, 255)
poses, boxes = [], []
for row in range(2):
    for col in range(4):
        box = (round(col*source.width/4), round(row*source.height/2),
               round((col+1)*source.width/4), round((row+1)*source.height/2))
        cell = source.crop(box)
        bounds = cell.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
        assert bounds and bounds[0] > 1 and bounds[1] > 1 and bounds[2] < cell.width-1 and bounds[3] < cell.height-1, (row, col, bounds)
        # Keep original alpha; only trim transparent margins.
        tight = (bounds[0]-2, bounds[1]-2, min(cell.width,bounds[2]+2), min(cell.height,bounds[3]+2))
        poses.append(cell.crop(tight))
        boxes.append({'cell': box, 'alphaBounds': tight})

# One shared scale for every state preserves body/head proportions.
scale = min(296/max(p.width for p in poses), 292/max(p.height for p in poses))
actions = {
    'idle': ([0, 1], ['ready', 'breathe'], [600, 600]),
    'attack': ([0, 2, 3], ['ready', 'anticipation', 'spear-contact'], [120, 120, 260]),
    'hit': ([5, 6, 7], ['notice', 'strongest-recoil', 'complete-down'], [100, 100, 300]),
}
review = ROOT / 'review'
review.mkdir(exist_ok=True)
validation = {'sourceSize': source.size, 'sourceBoxes': boxes, 'scale': scale, 'actions': {}}
for action, (indices, names, durations) in actions.items():
    frames = []
    for index in indices:
        raw = poses[index]
        pose = raw.resize((round(raw.width*scale), round(raw.height*scale)), Image.Resampling.LANCZOS)
        frame = Image.new('RGBA', (320, 320))
        frame.alpha_composite(pose, ((320-pose.width)//2, 312-pose.height))
        bounds = frame.getchannel('A').getbbox()
        assert bounds[0] >= 8 and bounds[1] >= 8 and bounds[2] <= 312 and bounds[3] <= 312, bounds
        frames.append(frame)
        for folder, image in [('source-frames/'+action, raw), (action, frame)]:
            (ROOT / folder).mkdir(parents=True, exist_ok=True)
            image.save(ROOT / folder / f'{len(frames):02}.png', optimize=True)
    strip = Image.new('RGBA', (320*len(frames), 320))
    spaced = Image.new('RGBA', (370*len(frames)-50, 320))
    composite = Image.new('RGB', (160*len(frames), 320))
    mobile = Image.new('RGB', (102*len(frames), 204))
    for i, frame in enumerate(frames):
        strip.alpha_composite(frame, (320*i, 0))
        spaced.alpha_composite(frame, (370*i, 0))
        for target, size in [(composite,160), (mobile,102)]:
            for row, color in enumerate(['#F7F7FF', '#5751D8']):
                bg = Image.new('RGBA', (size,size), color)
                bg.alpha_composite(frame.resize((size,size), Image.Resampling.LANCZOS))
                target.paste(bg.convert('RGB'), (size*i,size*row))
                draw = ImageDraw.Draw(target)
                draw.line((size*i, size*row+round(size*.975), size*(i+1)-1, size*row+round(size*.975)), fill='#60D9CF')
    filename = f'convoy-guard-sd-{action}-strip.png'
    strip.save(ROOT / filename, optimize=True)
    spaced.save(review / f'{action}-spaced-50px.png', optimize=True)
    composite.save(review / f'{action}-light-violet.png')
    mobile.save(review / f'{action}-mobile-102.png')
    frames[0].save(review / f'{action}-preview.webp', save_all=True, append_images=frames[1:], duration=durations, loop=0, lossless=True)
    manifest = {'image': filename, 'frameWidth':320, 'frameHeight':320,
                'frameCount':len(frames), 'layout':'horizontal', 'facing':'left',
                'anchor':{'x':.5,'y':.975}, 'sourceFrameGapPx':50,
                'source':'source/poses-generated.png', 'scale':scale, 'frameNames':names,
                'durationsMs':durations, 'loop':action=='idle', 'holdLastFrame':action!='idle',
                'contactMs':240 if action=='attack' else None,
                'frames':[{'name':name, 'durationMs':duration,
                           **({'hit':True} if action=='attack' and i==2 else {}),
                           **({'hold':True} if action=='hit' and i==2 else {})}
                          for i,(name,duration) in enumerate(zip(names,durations))]}
    (ROOT / filename.replace('.png','.json')).write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf-8')
    validation['actions'][action] = {'runtimeSize':strip.size,'bounds':[f.getchannel('A').getbbox() for f in frames]}
validation['sourceNote'] = 'Generated grid uses approximate gutters; normalized review strips have exact 50px transparent gaps. Runtime strips are contiguous.'
(review / 'validation.json').write_text(json.dumps(validation,indent=2)+'\n',encoding='utf-8')
print(json.dumps(validation,indent=2))
