"""Repaint the title paintings with the Kodok heroes in place of the archer, the guard and the lamplighter.

python -I tools/kodok/title/title.py   (run render.mjs first; reads the originals from tools/kodok/orig/)
1. the three people are masked out and the hole is filled (push-pull fill + brush texture borrowed from the sky),
2. the frogs are graded to the painting (moonlight, warm rim from the castle, lantern glow, brush grain),
3. the stone parapet is laid back over their feet, with one extra block where the old lamplighter's legs were.
"""
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
ORIG = os.path.join(ROOT, 'tools', 'kodok', 'orig')
UI = os.path.join(ROOT, 'public', 'assets', 'ui')
OUT = os.path.join(HERE, 'out')

CFG = {
    'wide': {
        'people': [
            # the archer, cape to boots
            [(0, 630), (40, 585), (95, 530), (125, 500), (160, 488), (215, 486), (248, 510), (255, 560), (250, 588), (300, 592),
             (400, 588), (430, 575), (475, 572), (495, 598), (470, 625), (420, 630), (330, 645), (292, 655), (272, 700), (302, 800),
             (305, 880), (322, 960), (345, 990), (385, 1050), (385, 1078), (230, 1078), (120, 1005), (60, 1000), (0, 995)],
            # the guard
            [(452, 636), (490, 622), (535, 642), (536, 715), (590, 742), (596, 800), (645, 812), (696, 858), (706, 950), (696, 1050),
             (640, 1056), (560, 1052), (472, 1104), (395, 1104), (350, 1032), (340, 950), (350, 868), (405, 815), (436, 798), (440, 740), (452, 715)],
            # the lamplighter
            [(770, 762), (796, 698), (850, 686), (888, 706), (902, 735), (928, 698), (958, 655), (992, 640), (1014, 660), (1066, 698),
             (1066, 845), (1010, 856), (962, 836), (952, 862), (948, 950), (955, 1020), (965, 1062), (945, 1152), (755, 1152), (755, 1050),
             (728, 962), (716, 900), (726, 858), (765, 830), (776, 800)],
            # the pitchfork's head
            [(676, 655), (765, 655), (765, 775), (740, 790), (700, 790), (676, 770)],
        ],
        'strokes': [  # (points, width): the bow, its string, the arrow, the pitchfork shaft
            ([(308, 408), (345, 440), (386, 500), (412, 580), (418, 660), (402, 742), (372, 792), (322, 824)], 36),
            ([(310, 414), (245, 565)], 14),
            ([(238, 640), (332, 812)], 14),
            ([(225, 606), (475, 600)], 18),
            ([(718, 700), (722, 780), (737, 880), (752, 1152)], 34),
        ],
        'blobs': [((470, 585), 50), ((492, 612), 26), ((500, 520), 40), ((305, 420), 30), ((318, 458), 30), ((340, 478), 22)],  # the arrow's flame
        'wall': [(0, 990), (205, 995), (212, 1060), (470, 1065), (490, 1048), (620, 1045), (625, 1062), (742, 1068), (748, 1152),
                 (0, 1152)],
        'wall2': [(938, 1152), (940, 1008), (1170, 1005), (1178, 1152)],
        'fixwall': [(380, 1055), (470, 1055), (475, 1100), (380, 1100)],  # the old sword's tip lay over the wall
        'block': {'src': (945, 1004, 1105, 1080), 'dst': (742, 1078)},
        'donor': (480, 380, 800, 540),
    },
    'tall': {
        'people': [
            [(0, 1600), (12, 1560), (28, 1482), (70, 1478), (100, 1478), (118, 1400), (168, 1372), (262, 1378), (298, 1420), (290, 1470),
             (265, 1490), (350, 1500), (440, 1490), (476, 1502), (470, 1545), (440, 1550), (350, 1534), (302, 1544), (292, 1600), (288, 1700),
             (302, 1760), (294, 1830), (312, 1860), (334, 1935), (370, 1955), (230, 1958), (160, 1905), (80, 1885), (0, 1855)],
            [(482, 1526), (522, 1526), (528, 1588), (602, 1606), (628, 1640), (614, 1700), (662, 1706), (708, 1758), (716, 1860), (704, 1948),
             (600, 1958), (430, 1920), (342, 1934), (332, 1850), (346, 1778), (388, 1728), (420, 1698), (426, 1650), (468, 1600), (482, 1588)],
            [(732, 1762), (758, 1698), (798, 1636), (860, 1612), (882, 1628), (906, 1676), (938, 1618), (962, 1576), (1000, 1564), (1028, 1586),
             (1064, 1648), (1064, 1756), (1000, 1760), (962, 1724), (942, 1762), (912, 1782), (932, 1850), (942, 1950), (952, 2048), (698, 2048),
             (702, 1962), (666, 1962), (666, 1936), (718, 1928), (738, 1860), (744, 1822), (728, 1792)],
        ],
        'strokes': [
            ([(348, 1276), (395, 1330), (450, 1400), (472, 1460), (462, 1550), (430, 1630), (395, 1690), (352, 1732)], 36),
            ([(350, 1282), (200, 1502)], 14),
            ([(204, 1518), (356, 1728)], 14),
            ([(190, 1502), (505, 1494)], 18),
        ],
        'blobs': [((520, 1470), 54), ((508, 1500), 30), ((540, 1430), 34), ((350, 1282), 30), ((835, 1612), 26)],
        'wall': [(0, 1850), (98, 1852), (102, 1900), (195, 1900), (200, 1945), (420, 1952), (428, 1915), (590, 1915), (595, 1948),
                 (720, 1950), (722, 2048), (0, 2048)],
        'wall2': [(922, 2048), (925, 1898), (1152, 1895), (1152, 2048)],
        'fixwall': [(915, 1935), (962, 1935), (962, 2048), (915, 2048)],
        'fixwall2': [(688, 1945), (726, 1945), (726, 2048), (688, 2048)],
        'block': {'src': (925, 1896, 1130, 1994), 'dst': (718, 1952)},
        'donor': (500, 1250, 800, 1420),
    },
}


def poly_mask(size, polys, strokes=(), blobs=()):
    m = Image.new('L', size, 0)
    d = ImageDraw.Draw(m)
    for p in polys:
        if p:
            d.polygon(p, fill=255)
    for pts, w in strokes:
        d.line(pts, fill=255, width=w, joint='curve')
        for x, y in (pts[0], pts[-1]):
            d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255)
    for (x, y), r in blobs:
        d.ellipse((x - r, y - r, x + r, y + r), fill=255)
    return m


def down(a):
    h, w = a.shape[:2]
    a = a[: h - h % 2, : w - w % 2]
    return 0.25 * (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2])


def up(a, shape):
    h, w = shape[:2]
    chans = [Image.fromarray(a[..., k].astype(np.float32), 'F').resize((w, h), Image.BILINEAR) for k in range(a.shape[2])]
    return np.stack([np.asarray(c) for c in chans], -1)


def pushpull(img, known):
    """Fill the unknown pixels smoothly from their surroundings (premultiplied image pyramid)."""
    I = img * known[..., None]
    W = known.copy()
    pyr = [(I, W)]
    while min(I.shape[:2]) > 4:
        I = down(I)
        W = down(W)
        pyr.append((I, W))
    I, W = pyr[-1]
    cur = I / np.maximum(W, 1e-6)[..., None]
    for I, W in reversed(pyr[:-1]):
        u = up(cur, I.shape)
        cur = I + (1 - np.clip(W, 0, 1))[..., None] * u
        cur = np.where(W[..., None] > 1e-6, cur, u)
    return cur


def highpass(im, r):
    a = np.asarray(im, np.float32)
    b = np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32)
    return a - b


def tile_to(patch, h, w):
    """Mirror-tile a patch to cover h x w, so the borrowed brushwork never shows a seam."""
    p = np.concatenate([patch, patch[:, ::-1]], 1)
    p = np.concatenate([p, p[::-1]], 0)
    ry = -(-h // p.shape[0])
    rx = -(-w // p.shape[1])
    return np.tile(p, (ry, rx, 1))[:h, :w]


def shifted(a, dx, dy):
    out = np.zeros_like(a)
    h, w = a.shape
    xs0, xs1 = max(0, dx), w + min(0, dx)
    ys0, ys1 = max(0, dy), h + min(0, dy)
    out[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx] = a[ys0:ys1, xs0:xs1]
    return out


def box(a, r):
    """Mean over a (2r+1) square, via an integral image (edges clamped)."""
    p = np.pad(a, ((r + 1, r), (r + 1, r)) + ((0, 0),) * (a.ndim - 2), mode='edge')
    c = p.cumsum(0).cumsum(1)
    n = 2 * r + 1
    return (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)


def kuwahara(rgb, r):
    """Oil-paint look: each pixel takes the mean of whichever of its four quadrants is flattest."""
    lum = rgb.mean(-1)
    h, w = lum.shape
    q = r // 2
    best = None
    bestv = None
    for dy in (-q, q):
        for dx in (-q, q):
            m = np.roll(np.roll(box(rgb, q), dy, 0), dx, 1)
            v = np.roll(np.roll(box(lum * lum, q) - box(lum, q) ** 2, dy, 0), dx, 1)
            if best is None:
                best, bestv = m, v
            else:
                sel = v < bestv
                best = np.where(sel[..., None], m, best)
                bestv = np.where(sel, v, bestv)
    return best


def grade(layer, tex, lamp, k):
    """Light a hero like the painting: moonlit, warm rim from the castle at the upper right, the lantern's glow."""
    a = layer[..., 3] / 255.0
    rgb = layer[..., :3].astype(np.float32)
    lum = rgb.mean(-1, keepdims=True) / 255
    rgb = rgb * np.array([0.7, 0.7, 0.86]) * (1 - 0.22 * lum) + np.array([10, 10, 34]) * (1 - lum)
    ys = np.where(a.max(1) > 0.05)[0]
    if len(ys):
        t = np.clip((np.arange(a.shape[0]) - ys[0]) / max(1, ys[-1] - ys[0]), 0, 1)
        rgb *= (1 - 0.32 * t * t)[:, None, None]
    # rim: edges whose outside lies up and to the right
    edge = np.clip(a - shifted(a, 9 * k, -7 * k), 0, 1)
    edge = np.asarray(Image.fromarray((edge * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2 * k)), np.float32) / 255
    rgb += edge[..., None] * np.array([255, 170, 90]) * 0.65
    # lantern glow
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    lx, ly, lr = lamp
    g = np.exp(-(((xx - lx) ** 2 + (yy - ly) ** 2) / (lr * lr)))
    rgb += g[..., None] * np.array([235, 140, 60]) * 0.3 * (rgb.mean(-1, keepdims=True) / 255 + 0.25)
    # brush grain from the painting itself
    rgb += tex * 1.5
    out = np.concatenate([np.clip(rgb, 0, 255), (a * 255)[..., None]], -1)
    return out


def comp(dst, src_rgba):
    a = src_rgba[..., 3:4] / 255.0
    return dst * (1 - a) + src_rgba[..., :3] * a


def build(name):
    cfg = CFG[name]
    src = Image.open(os.path.join(ORIG, f'title_{name}.webp')).convert('RGB')
    W, H = src.size
    img = np.asarray(src, np.float32)
    info = json.load(open(os.path.join(OUT, 'heroes.json')))
    ss = info['ss']
    heroes = info[name]

    # 1. mask the people (but never the parapet in front of them) and fill the hole
    people = poly_mask((W, H), cfg['people'], cfg['strokes'], cfg['blobs'])
    wall = poly_mask((W, H), [cfg['wall'], cfg['wall2']])
    fix = poly_mask((W, H), [cfg['fixwall'], cfg.get('fixwall2', [])])
    m = np.asarray(people, np.float32) / 255 * (1 - np.asarray(wall, np.float32) / 255)
    m = np.maximum(m, np.asarray(fix, np.float32) / 255)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7)), np.float32) / 255
    # fill only from the sky and hills, not from the lit stones of the wall or the pillar's edge
    wallk = np.asarray(wall, np.float32) / 255
    filled = pushpull(img, (1 - m) * (1 - wallk))
    x0, y0, x1, y1 = cfg['donor']
    tex = highpass(src.crop((x0, y0, x1, y1)), 5)
    filled += tile_to(tex, H, W) * 1.15
    soft = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)), np.float32)[..., None] / 255
    base = img * (1 - soft) + filled * soft

    # 2. the heroes, back to front
    texfull = tile_to(highpass(src.crop((x0, y0, x1, y1)), 2.5), H, W)
    difda = next(h for h in heroes if h['who'] == 'difda')
    lamp = (difda['lamp'][0], difda['lamp'][1], 420)
    # the lantern also warms the night around it
    yy, xx = np.mgrid[0:H, 0:W]
    glow = np.exp(-(((xx - lamp[0]) ** 2 + (yy - lamp[1]) ** 2) / (230.0 ** 2)))[..., None]
    base = base + (255 - base) * glow * np.array([0.34, 0.2, 0.06])
    out = base
    for k in range(len(heroes)):
        lay = Image.open(os.path.join(OUT, f'{name}_{k}.png')).convert('RGBA').resize((W, H), Image.LANCZOS)
        g = grade(np.asarray(lay, np.float32), texfull, lamp, 1)
        out = comp(out, g)

    # 3. the parapet back in front of their feet, plus a block where the old legs stood in the gap
    wm = np.asarray(wall.filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255
    out = out * (1 - wm) + base * wm
    bx0, by0, bx1, by1 = cfg['block']['src']
    dx, dy = cfg['block']['dst']
    blk = img[by0:by1, bx0:bx1]
    bh, bw = blk.shape[:2]
    bh = min(bh, H - dy)
    bm = np.ones((bh, bw), np.float32)
    ramp = np.linspace(0, 1, 10)
    bm[:, :10] *= ramp
    bm[:, -10:] *= ramp[::-1]
    region = out[dy:dy + bh, dx:dx + bw]
    region[:] = region * (1 - bm[..., None]) + blk[:bh] * bm[..., None]

    res = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))
    res.save(os.path.join(UI, f'title_{name}.webp'), 'WEBP', quality=90, method=6)
    res.save(os.path.join(OUT, f'title_{name}_preview.jpg'), quality=88)
    Image.fromarray((m * 255).astype(np.uint8)).save(os.path.join(OUT, f'mask_{name}.png'))
    print(name, 'done')


if __name__ == '__main__':
    for n in ['wide', 'tall']:
        build(n)
