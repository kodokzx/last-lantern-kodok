"""Pack the rendered Kodok drawings into the game's sheets and point atlas.json at them.

python -I tools/kodok/pack.py            -> writes public/assets/atlas/<sheet>.webp + @half, updates src/data/atlas.json
python -I tools/kodok/pack.py --preview  -> also writes tools/kodok/preview_<sheet>.png contact sheets
Run from the repo root. Originals are kept in tools/kodok/orig/ (restore.py puts them back).
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HERE = os.path.join(ROOT, 'tools', 'kodok')
FR = os.path.join(HERE, 'frames')
ATLAS = os.path.join(ROOT, 'src', 'data', 'atlas.json')
OUT = os.path.join(ROOT, 'public', 'assets', 'atlas')
PAD = 6
MAXW = 2048


def trim(im):
    a = im.getchannel('A')
    box = a.point(lambda v: 255 if v > 3 else 0).getbbox()
    x0, y0, x1, y1 = box
    x0, y0 = max(0, x0 - 2), max(0, y0 - 2)
    x1, y1 = min(im.width, x1 + 2), min(im.height, y1 + 2)
    return im.crop((x0, y0, x1, y1)), x0, y0


def pack(items):
    """Shelf packing, tallest first. items: list of (key, img). Returns {key: (x, y)}, w, h."""
    order = sorted(items, key=lambda it: -it[1].height)
    pos = {}
    x = y = PAD
    shelf = 0
    used_w = 0
    for key, im in order:
        if x + im.width + PAD > MAXW:
            x = PAD
            y += shelf + PAD
            shelf = 0
        pos[key] = (x, y)
        x += im.width + PAD
        used_w = max(used_w, x)
        shelf = max(shelf, im.height)
    h = y + shelf + PAD
    w = used_w
    # even sizes so the half sheet lines up exactly
    return pos, w + (w % 2), h + (h % 2)


def main():
    meta = json.load(open(os.path.join(FR, 'meta.json')))
    ss = meta['ss']
    ox, oy = meta['origin']
    atlas = json.load(open(ATLAS))
    preview = '--preview' in sys.argv
    for sheet, anims in meta['sheets'].items():
        items = []
        anchors = {}
        for anim in anims:
            for i in range(8):
                im = Image.open(os.path.join(FR, sheet, f'{anim}_{i}.png')).convert('RGBA')
                im = im.resize((im.width // ss, im.height // ss), Image.LANCZOS)
                t, x0, y0 = trim(im)
                key = (anim, i)
                items.append((key, t))
                anchors[key] = (ox / ss - x0, oy / ss - y0)
        pos, W, H = pack(items)
        out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        for key, im in items:
            out.paste(im, pos[key])
        out.save(os.path.join(OUT, sheet + '.webp'), 'WEBP', quality=92, method=6)
        out.resize((W // 2, H // 2), Image.LANCZOS).save(os.path.join(OUT, sheet + '@half.webp'), 'WEBP', quality=90, method=6)
        atlas['sheets'][sheet] = {'w': W, 'h': H}
        dims = {key: im.size for key, im in items}
        for anim in anims:
            name = f'{sheet}.{anim}'
            old = atlas['anims'].get(name, {})
            frames = []
            for i in range(8):
                x, y = pos[(anim, i)]
                w, h = dims[(anim, i)]
                ax, ay = anchors[(anim, i)]
                frames.append([x, y, w, h, round(ax, 1), round(ay, 1)])
            atlas['anims'][name] = {'sheet': sheet, 'ppm': old.get('ppm', 128.0), 'dur': old.get('dur', 0.09), 'frames': frames}
        print(sheet, W, 'x', H, len(items), 'drawings')
        if preview:
            cols = 8
            cw = max(im.width for _, im in items) + 10
            ch = max(im.height for _, im in items) + 10
            rows = len(anims)
            pv = Image.new('RGBA', (cols * cw, rows * ch), (119, 120, 140, 255))
            for r, anim in enumerate(anims):
                for i in range(8):
                    im = dict(items)[(anim, i)]
                    ax, ay = anchors[(anim, i)]
                    px = int(i * cw + cw / 2 - ax)
                    py = int(r * ch + ch - 6 - ay)
                    pv.alpha_composite(im, (max(0, px), max(0, py)))
            pv.convert('RGB').save(os.path.join(HERE, f'preview_{sheet}.png'))
    with open(ATLAS, 'w') as f:
        json.dump(atlas, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
