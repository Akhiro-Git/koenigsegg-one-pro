"""Draws the Studio Akhiro signature as real pen strokes: a moving nib that presses on the way down and lifts on the way up.
Every letter is our own skeleton, not a font. python sign.py <out dir>"""
import sys
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

# skeletons: x-height 1, baseline 0. A point given twice is a sharp turn. "+" after a letter's points: how far on the next one starts
L = dict(
    t=([(0, .12), (.30, .75), (.52, 1.75), (.52, 1.75), (.46, 1.0), (.42, .32), (.55, .02), (.80, .16)], .80),
    u=([(0, .12), (.22, .92), (.22, .92), (.17, .35), (.36, .02), (.64, .30), (.82, .95), (.82, .95), (.77, .32), (.92, .02), (1.16, .18)], 1.16),
    d=([(0, .12), (.40, .72), (.74, .92), (.74, .92), (.40, .98), (.10, .55), (.20, .06), (.50, .12), (.80, .85), (1.02, 2.05), (1.02, 2.05), (.90, 1.1), (.86, .30), (1.00, .02), (1.24, .18)], 1.24),
    i=([(0, .12), (.24, .92), (.24, .92), (.18, .32), (.33, .02), (.58, .18)], .58),
    o=([(0, .12), (.34, .70), (.60, .96), (.30, .90), (.12, .45), (.32, .02), (.68, .30), (.70, .82), (.48, .94), (.56, .74), (.95, .80), (1.35, .92)], 1.1),
    k=([(0, .12), (.36, 1.05), (.62, 2.05), (.50, 2.38), (.34, 1.75), (.20, .02), (.20, .02), (.36, .62), (.72, .98), (.74, .68), (.38, .50), (.38, .50), (.62, .14), (.84, .02), (1.06, .18)], 1.06),
    h=([(0, .12), (.36, 1.05), (.62, 2.05), (.50, 2.38), (.34, 1.75), (.20, .02), (.20, .02), (.36, .60), (.66, .95), (.80, .66), (.74, .22), (.90, .02), (1.14, .18)], 1.14),
    r=([(0, .12), (.20, .98), (.28, 1.06), (.36, .88), (.62, .92), (.62, .92), (.56, .40), (.68, .04), (.94, .18)], .94),
)
S_ = [(1.66, 2.22), (1.58, 2.62), (1.22, 2.80), (.80, 2.62), (.60, 2.20), (.72, 1.78), (1.02, 1.40), (1.24, .98), (1.22, .48), (.92, .08), (.44, -.06), (.02, .08), (-.16, .40), (.02, .70)]
A_ = [(-.55, .20), (-.30, -.08), (.12, .45), (.74, 1.75), (1.22, 2.86), (1.22, 2.86), (1.20, 1.60), (1.26, .50), (1.36, .02), (1.62, .10)]


def spline(p, step=.012, soft=.30):
    """Centripetal Catmull-Rom, broken at doubled points."""
    runs, cur = [], [p[0]]
    for a in p[1:]:
        if a == cur[-1]: runs.append(cur); cur = [a]
        else: cur.append(a)
    runs.append(cur); out = []
    for q in runs:
        q = np.array(q, float)
        if len(q) < 2: continue
        q = np.vstack([2 * q[0] - q[1], q, 2 * q[-1] - q[-2]])
        for i in range(1, len(q) - 2):
            P = q[i - 1:i + 3]; t = np.r_[0, np.cumsum(np.sqrt(np.linalg.norm(np.diff(P, axis=0), axis=1)) + 1e-6)]
            u = np.linspace(t[1], t[2], max(3, int(np.linalg.norm(P[2] - P[1]) / step)))[:, None]
            f = lambda a, b, A, B: (b - u) / (b - a) * A + (u - a) / (b - a) * B
            A1, A2, A3 = f(t[0], t[1], P[0], P[1]), f(t[1], t[2], P[1], P[2]), f(t[2], t[3], P[2], P[3])
            out.append(f(t[1], t[2], f(t[0], t[2], A1, A2), f(t[1], t[3], A2, A3)))
        # a hand never turns abruptly in the middle of a curve: even out the bends of this run, keeping its two ends
        r = np.vstack(out[-(len(q) - 3):]); a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))]
        m = max(8, int(a[-1] / step)); r = np.stack([np.interp(np.linspace(0, a[-1], m), a, r[:, i]) for i in (0, 1)], 1)
        k = min(int(soft / step), m // 3)
        if k > 1:
            w = np.hanning(2 * k + 1); w /= w.sum()
            ext = np.vstack([2 * r[0] - r[k:0:-1], r, 2 * r[-1] - r[-2:-k - 2:-1]])
            r = np.stack([np.convolve(ext[:, i], w, "valid") for i in (0, 1)], 1)
        del out[-(len(q) - 3):]; out.append(r)
    return np.vstack(out)


def word(w, x=0, sx=1., sy=1., tight=1., squash=None, drift=None):
    """Joins letters into one unbroken stroke. squash: flattens the later letters, as a quick hand does."""
    pts, n = [], len(w)
    for j, ch in enumerate(w):
        p, adv = L[ch]; k = squash[j] if squash else 1; dy = drift[j] if drift else 0
        q = [(x + a * sx * (1 if a == 0 else 1), b * sy * (k if b <= 1.1 else (k + 1) / 2) + dy) for a, b in p]
        pts += q[(1 if pts else 0):]; x += adv * sx * tight
    return pts, x


def ink(points, w, thin=.32, taper=(.5, .9), angle=62):
    """The stroke's outline. w: widest line; thin: how fine the upstrokes get; angle: slope of the hand."""
    c = spline(points); d = np.gradient(c, axis=0); s = np.linalg.norm(d, axis=1) + 1e-9; dirn = d / s[:, None]
    down = np.clip(-(dirn @ np.array([np.cos(np.radians(angle)), np.sin(np.radians(angle))])), -1, 1)
    p = thin + (1 - thin) * np.clip(down * .75 + .25, 0, 1) ** 1.2
    k = 25; ker = np.hanning(k * 2 + 1); ker /= ker.sum(); p = np.convolve(np.pad(p, k, "edge"), ker, "valid")
    a = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; T = a[-1]
    p *= np.clip(.35 + .65 * a / max(taper[0], 1e-3), 0, 1) * np.clip(.10 + .90 * (T - a) / max(taper[1], 1e-3), 0, 1) ** .8
    r = np.maximum(w * p / 2, w * .04)
    shapes = []
    for i in range(0, len(c) - 2, 2):
        j = min(i + 2, len(c) - 1)
        shapes.append(unary_union([Point(c[i]).buffer(r[i], 6), Point(c[j]).buffer(r[j], 6)]).convex_hull)
    return unary_union(shapes)


def finish(strokes, slant, rise=0):
    from shapely import affinity
    g = unary_union(strokes)
    g = affinity.affine_transform(g, [1, slant, 0, 1, 0, 0])
    g = affinity.rotate(g, rise, origin=(0, 0))
    return g.simplify(.004)


def style_one():
    """Full name, flowing, with the bar of the A drawn out into a line under nothing: fast and level."""
    out = [ink(S_, .20)]
    p, x = word("tudio", 1.30, .92, .92); out.append(ink(p, .15, taper=(.3, 1.0)))
    out.append(ink([(1.15, 1.52), (1.75, 1.60), (2.55, 1.74)], .13, taper=(.2, 1.0)))
    out.append(Point(1.30 + (.80 + 1.16 + 1.24 + .34) * .92, 1.52).buffer(.085))
    ax = x + 1.35; out.append(ink([(a + ax, b) for a, b in A_], .21, taper=(.8, .4)))
    p, x2 = word("khiro", ax + 1.55, .92, .95); out.append(ink(p, .15, taper=(.3, 1.6)))
    out.append(ink([(ax - .35, .98), (ax + .5, .86), (ax + 1.62, .98)], .13, taper=(.4, .8)))
    out.append(Point(ax + 1.55 + (1.06 + 1.14 + .34) * .92, 1.55).buffer(.085))
    return finish(out, .30, 3)


def style_two(b=0):
    """b: how much bolder, for small sizes. Big initials, the rest written at speed, closed with a long underline."""
    big = lambda P, k, dx, dy=0: [(a * k + dx, b * k + dy) for a, b in P]
    out = [ink(big(S_, 1.35, 0, -.25), .28 + b)]
    p, x = word("tudio", 1.62, .90, .84, squash=[1, .85, .9, .7, .6]); out.append(ink(p, .18 + b, thin=.42, taper=(.3, 1.4)))
    out.append(ink([(1.45, 1.10), (2.2, 1.22), (3.5, 1.62)], .13 + b, taper=(.2, 1.6)))
    ax = x + 1.30; A = big(A_[:-2], 1.45, ax, -.35) + [(ax + 1.95, -.36), (ax + 2.25, -.05)]
    out.append(ink(A, .30 + b, taper=(1.0, .4)))
    p, x2 = word("khiro", ax + 2.05, .98, .92, squash=[1, .95, .8, .7, .55]); out.append(ink(p + [(x2 + .9, .50), (x2 + 1.7, .72)], .19 + b, thin=.42, taper=(.3, 2.2)))
    out.append(ink([(x2 + 1.2, -.62), (x2 - 1.6, -.70), (ax - .2, -.92), (ax - 3.4, -1.22), (ax - 3.7, -1.10), (ax - 2.6, -1.02), (x2 + .6, -.98)], .15 + b, thin=.55, taper=(1.2, 3.0), angle=10))
    out.append(ink([(ax - .1, .95), (ax + .9, .82), (ax + 2.05, .98)], .14 + b, taper=(.4, .9)))
    out.append(ink([(ax + 4.55, 1.45), (ax + 4.75, 1.52)], .15 + b, thin=.8, taper=(.02, .2)))
    return finish(out, .36, 4)


def style_three():
    """A soft brush pen, leaning hard: thick and thin, and the last letter sweeps back to underline the name in one move."""
    out = [ink([(a * 1.1, b * 1.05 - .05) for a, b in S_], .36, thin=.16)]
    p, x = word("tudio", 1.42, .84, .86, squash=[1, 1, .95, .92, .85]); out.append(ink(p, .27, thin=.18, taper=(.3, 1.0)))
    out.append(ink([(1.35, 1.34), (1.95, 1.44), (3.0, 1.66)], .22, thin=.5, taper=(.15, 1.4), angle=200))
    out.append(ink([(1.42 + 3.62 * .84, 1.38), (1.42 + 3.82 * .84, 1.50)], .22, thin=.9, taper=(.02, .15)))
    ax = x + 1.05; out.append(ink([(a * 1.12 + ax, b * 1.12 - .08) for a, b in A_], .40, thin=.14, taper=(1.0, .3)))
    p, x2 = word("khiro", ax + 1.80, .84, .90, squash=[1, 1, .95, .92, .85])
    p = p[:-2] + [(x2 + .52, .74), (x2 + .98, .66), (x2 + 1.24, .34), (x2 + 1.12, -.10), (x2 + .60, -.42), (x2 - .30, -.60), (x2 - 1.8, -.70), (ax - .6, -.78), (ax - 3.0, -.80)]
    out.append(ink(p, .27, thin=.20, taper=(.3, 4.2)))
    out.append(ink([(ax - .15, 1.02), (ax + .8, .88), (ax + 1.95, 1.04)], .20, thin=.5, taper=(.3, .8), angle=200))
    out.append(ink([(ax + 1.80 + 2.40 * .84, 1.42), (ax + 1.80 + 2.62 * .84, 1.54)], .22, thin=.9, taper=(.02, .15)))
    return finish(out, .42, 2)


def path(g):
    x0, y0, x1, y1 = g.bounds; k = 100
    ring = lambda r: "M" + "L".join(f"{(a - x0) * k:.1f} {(y1 - b) * k:.1f}" for a, b in r.coords[:-1]) + "Z"
    polys = g.geoms if hasattr(g, "geoms") else [g]
    return "".join(ring(p.exterior) + "".join(ring(h) for h in p.interiors) for p in polys), (x1 - x0) * k, (y1 - y0) * k


if __name__ == "__main__":
    if len(sys.argv) > 2:  # the bolder cut
        d, w, h = path(style_two(float(sys.argv[2]))); print(round(w), round(h)); open(f"{sys.argv[1]}/small.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}"><path fill="currentColor" fill-rule="evenodd" d="{d}"/></svg>'); sys.exit()
    for n, f in enumerate((style_one, style_two, style_three), 1):
        d, w, h = path(f())
        open(f"{sys.argv[1]}/{n}.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}"><path fill="currentColor" fill-rule="evenodd" d="{d}"/></svg>')
        print(n, round(w), round(h), len(d))
