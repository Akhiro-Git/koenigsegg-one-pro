"""Splits the car's colour maps into a neutral base plus a mask, and removes the badges.
Mask: red = body paint, green = accent. Usage: python textures.py <extracted dir> <out dir>"""
import glob, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out = sys.argv[1], sys.argv[2]
load = lambda n: np.asarray(Image.open(glob.glob(f"{src}/i{n:02d}.*")[0]).convert("RGB")).astype(np.float32)
# name: (colour, metal-rough, normal)
MAPS = dict(body=(0, 1, 2), seats=(6, 7, 8), rims=(9, 10, 11), carbon_in=(12, 13, 14), carbon_out=(15, 16, 17), brakes=(18, 19, 20), cockpit=(21, 22, 23), steel=(33, 34, 36))
# lettering, as x0 y0 x1 y1 in 2048 space
TEXT = dict(
    body=[(315, 250, 528, 300), (1514, 1104, 1610, 1284), (1682, 1176, 1764, 1362)],
    seats=[(20, 14, 80, 205), (1445, 85, 1512, 275)],
    brakes=[(660, 740, 820, 970)],
    cockpit=[(215, 230, 325, 280), (1100, 1914, 1310, 1970), (1392, 1914, 1600, 1970)],
)


def badge_mask(name, a):
    m = np.zeros(a.shape[:2], bool)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    blue = nd.binary_opening((b - r > 30) & (b > 60), iterations=1)
    pure = abs((g - b) / np.maximum(r - b, 1) - 0.42) < 0.07
    lab, _ = nd.label((a.max(2) - a.min(2) > 22) & ~pure)
    hit = np.unique(lab[nd.binary_dilation(blue, iterations=4)])
    m |= nd.binary_fill_holes(nd.binary_closing(np.isin(lab, hit[hit > 0]), iterations=6)) & nd.binary_dilation(blue, iterations=110)
    for x0, y0, x1, y1 in TEXT.get(name, []):
        s = a[y0:y1, x0:x1]
        flat = np.median(s.reshape(-1, 3), 0)
        lab, n = nd.label(np.abs(s - flat).max(2) > 50, np.ones((3, 3)))
        edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
        keep = [k for k in range(1, n + 1) if k not in edge]
        m[y0:y1, x0:x1] |= np.isin(lab, keep)
    return nd.binary_dilation(m, iterations=3)


def heal(maps, mask):
    """Clone from the best-matching nearby shift, so woven patterns carry on through the gap."""
    lab, n = nd.label(nd.binary_dilation(mask, iterations=12))
    for k, sl in enumerate(nd.find_objects(lab), 1):
        ys, xs = (slice(max(0, s.start - 60), min(2048, s.stop + 60)) for s in sl)
        hole = mask[ys, xs] & (lab[ys, xs] == k)
        if not hole.any():
            continue
        ring = nd.binary_dilation(hole, iterations=9) & ~mask[ys, xs]
        ref, bad = maps[0][ys, xs], mask[ys, xs]
        shifts = []
        for dy in range(-54, 55, 2):
            for dx in range(-54, 55, 2):
                if abs(dx) + abs(dy) < 6:
                    continue
                r2 = np.roll(ref, (dy, dx), (0, 1)); ok = ring & ~np.roll(bad, (dy, dx), (0, 1))
                if ok.sum() > ring.sum() * 0.35:
                    shifts.append((np.abs(r2[ok] - ref[ok]).mean(), dy, dx))
        shifts.sort()
        left = hole.copy()
        for _, dy, dx in shifts[:60]:
            use = left & ~np.roll(bad, (dy, dx), (0, 1))
            for t in maps:
                t[ys, xs][use] = np.roll(t[ys, xs], (dy, dx), (0, 1))[use]
            left &= ~use
        if left.any():
            i = nd.distance_transform_edt(bad, return_indices=True)[1]
            for t in maps:
                q = t[ys, xs]; q[left] = q[i[0], i[1]][left]



def run(name):
    c, mr, nm = MAPS[name]
    maps = [load(c), load(mr), load(nm)]
    m = badge_mask(name, maps[0])
    heal(maps, m)
    a = maps[0]
    hue = (a[..., 1] - a[..., 2]) / np.maximum(a[..., 0] - a[..., 2], 1)
    acc = np.clip(((a[..., 0] - a[..., 2]) / np.maximum(a[..., 0], 1) - 0.12) / 0.72, 0, 1) * (hue > 0.3) * (a[..., 0] > 40)
    pnt = np.clip((a[..., 1] - 78 - 30 * acc) / 120, 0, 1) * (1 - acc) if name == "body" else np.zeros_like(acc)
    rest = np.clip(1 - acc - pnt, 0, 1)
    base = (a - pnt[..., None] * 200 - acc[..., None] * np.array([255, 107, 0])) / np.maximum(rest, 0.2)[..., None]
    grey = 74 if name != "cockpit" else 50
    k = np.clip((rest - 0.2) / 0.4, 0, 1)[..., None]
    base = np.clip(base, 0, 255) * k + grey * (1 - k)
    # whatever orange or blue tint is left becomes plain grey; the tail lamps stay red
    lamp = (base[..., 0] > 110) & (base[..., 1] < 25)
    lum = base.min(2, keepdims=True).repeat(3, 2)
    base = np.where(lamp[..., None], base, lum)
    if name == "seats":  # the large crest on the headrest
        box = np.zeros_like(lamp); box[1590:, :360] = True
        box &= nd.binary_dilation((a[..., 2] > a[..., 0] + 12), iterations=60)
        base[box] = 38; acc = np.where(box, 0, acc)
    mask = np.stack([pnt, acc, np.zeros_like(acc)], 2) * 255
    for tag, img in (("base", base), ("mask", mask), ("mr", maps[1]), ("normal", maps[2])):
        Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f"{out}/{name}_{tag}.png")
    print(name, "badge px", int(m.sum()), "accent", round(float(acc.mean()), 3), "paint", round(float(pnt.mean()), 3))


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as p:
        p.map(run, sys.argv[3:] or MAPS, 1)
