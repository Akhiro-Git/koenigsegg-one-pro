"""Works out how the air flows around the car, from the car's real shape. smoke.py turns the result into the page's smoke map.

Smooth flow around the solid car (a potential-flow solution on a 2.5 cm grid), with the slow air
behind the tail treated as part of the body so the lines leave the car the way they do in a tunnel.
It is an illustration, not a measurement.  Usage: python3 airflow.py car.npz out.ts [picture.png]
car.npz holds P (points in metres, x across, y up, z towards the nose, centred, on the floor) and T (triangles).
"""
import sys
import numpy as np
from scipy import ndimage as nd

H = .025
O = np.array([0, 0, -5.0])
N = (104, 128, 440)  # half the car: 2.6 m across, 3.2 m up, 11 m along


def solid(P, T):
    P = P.copy(); P[:, 0] = np.abs(P[:, 0])
    a, b, c = (P[T[:, i]] for i in range(3))
    size = np.max([np.linalg.norm(b - a, axis=1), np.linalg.norm(c - a, axis=1), np.linalg.norm(c - b, axis=1)], 0)
    S = np.zeros(N, bool)
    steps = np.maximum(1, np.ceil(size / (H * .6)).astype(int))
    for n in np.unique(steps):
        m = steps == n
        for i in range(n + 1):
            for j in range(n + 1 - i):
                u, v = i / n, j / n
                q = ((a[m] * (1 - u - v) + b[m] * u + c[m] * v - O) / H).astype(int)
                q = q[((q >= 0) & (q < N)).all(1)]
                S[tuple(q.T)] = True
    # close small gaps; whatever the outside air cannot reach then counts as car
    r, w = 1.5, 3
    p = np.pad(S, w); p[:w] = p[w:2 * w][::-1]
    lab, _ = nd.label(nd.distance_transform_edt(~p) > r)
    out = nd.distance_transform_edt(lab != lab[-1, -1, -1]) <= r
    return ~out[w:-w, w:-w, w:-w] | S


def with_wake(S, tail=-1.95, length=3.0, lift=.42):
    """The slow air behind the car: its tail section, shrinking and rising the way the wing throws it."""
    k0 = int((tail - O[2]) / H)
    sec = nd.binary_closing(S[:, :, k0], iterations=3) | S[:, :, k0]
    inside = nd.distance_transform_edt(np.pad(np.vstack([sec[::-1], sec]), ((0, 0), (1, 0))))[N[0]:, 1:]
    W = S.copy()
    for k in range(k0):
        t = (k0 - k) * H / length
        up = int(round(lift * t / H))
        W[:, up:, k] |= inside[:, :N[1] - up] > t ** 1.3 * inside.max()
    return W


def flow(W):
    F = ~W
    open_ = [(F[1:] & F[:-1]), (F[:, 1:] & F[:, :-1]), (F[:, :, 1:] & F[:, :, :-1])]
    A = [a.astype('f4') for a in open_]
    diag = np.zeros(N, 'f4')
    diag[1:] += A[0]; diag[:-1] += A[0]; diag[:, 1:] += A[1]; diag[:, :-1] += A[1]; diag[:, :, 1:] += A[2]; diag[:, :, :-1] += A[2]
    free = F & (diag > 0); free[:, :, 0] = free[:, :, -1] = False
    free = free.astype('f4'); inv = free / np.maximum(diag, 1)

    def lap(p):
        r = diag * p
        r[1:] -= A[0] * p[:-1]; r[:-1] -= A[0] * p[1:]
        r[:, 1:] -= A[1] * p[:, :-1]; r[:, :-1] -= A[1] * p[:, 1:]
        r[:, :, 1:] -= A[2] * p[:, :, :-1]; r[:, :, :-1] -= A[2] * p[:, :, 1:]
        return r * free
    x = np.broadcast_to(-np.arange(N[2], dtype='f4'), N).copy()  # wind blows from the nose (+z) to the tail
    r = -lap(x); z = r * inv; d = z.copy(); rz = np.vdot(r, z); first = rz
    for i in range(3000):
        q = lap(d); al = rz / np.vdot(d, q)
        x += al * d; r -= al * q
        z = r * inv; new = np.vdot(r, z)
        if new < first * 1e-7: break
        d = z + (new / rz) * d; rz = new
    print('solver steps', i)
    # speed at the middle of each cell, from its two faces
    V = np.zeros((3, *N), 'f4')
    for ax in range(3):
        g = np.diff(x, axis=ax) * A[ax]
        lo = [slice(None)] * 3; hi = lo.copy(); lo[ax] = slice(0, -1); hi[ax] = slice(1, None)
        V[ax][tuple(lo)] += g / 2; V[ax][tuple(hi)] += g / 2
    return V


class Tunnel:
    def __init__(s, S, W):
        s.V = flow(W)
        s.D = (nd.distance_transform_edt(~S) - nd.distance_transform_edt(S)).astype('f4') * H  # distance to the car itself

    def at(s, f, p):
        q = ((p - O) / H - .5).T.copy(); q[0] = np.abs(q[0])
        return nd.map_coordinates(f, q, order=1, mode='nearest')

    def trace(s, p, sign, step=.02):
        out = [p.copy()]
        for _ in range(900):
            def v(p):
                g = np.stack([s.at(c, p) for c in s.V], 1); g[:, 0] *= np.where(p[:, 0] < 0, -1, 1)
                return sign * g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-4)
            k = v(p + v(p) * step / 2)
            p = p + k * step
            out.append(p.copy())
        return np.array(out)

    def clear(s, line, gap):
        """Smooths a line and keeps it a set distance off the paint."""
        for _ in range(60):
            line[1:-1] += .5 * (line[:-2] + line[2:] - 2 * line[1:-1])
            d = s.at(s.D, line); e = .01
            g = np.stack([s.at(s.D, line + e * np.eye(3)[a]) - s.at(s.D, line - e * np.eye(3)[a]) for a in range(3)], 1)
            g /= np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6)
            line += g * np.maximum(0, gap - d)[:, None]
        return line


def rake(S):
    """Start points above the roof line and beside the doors: (metres across, gaps above the car), then the sides."""
    k = int(-O[2] / H); out = []
    for x, gaps in ((0, (.035, .10, .18, .28, .40, .55, .72)), (.28, (.035, .10, .18, .28, .42)), (.56, (.035, .11, .2, .32)), (.84, (.04, .13, .25))):
        top = (np.nonzero(S[int(x / H), :, k])[0].max() + 1) * H
        out += [(x, top + g, 0) for g in gaps]
    for y in (.32, .55, .75):
        out.append(((np.nonzero(S[:, int(y / H), k])[0].max() + 1) * H + .05, y, 0))
    return np.array(out, float)


# where along the car each line is stored: close together over the body, wider apart in open air
Z = np.r_[np.linspace(5.4, 2.8, 6), np.linspace(2.5, -2.45, 34), np.linspace(-2.75, -4.7, 6)]


def spline(y, per=8):
    """The same curve the page draws through the stored points."""
    p = np.r_[[2 * y[0] - y[1]], y, [2 * y[-1] - y[-2]]]; t = np.arange(per)[:, None] / per
    a, b, c, d = p[:-3], p[1:-2], p[2:-1], p[3:]
    v = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3)
    return np.r_[v.T.ravel(), y[-1]]


if __name__ == '__main__':
    d = np.load(sys.argv[1]); S = solid(d['P'], d['T']); W = with_wake(S)
    t = Tunnel(S, W); seeds = rake(S)
    up, down = t.trace(seeds, -1), t.trace(seeds, 1)
    rows, worst = [], 9
    for i in range(len(seeds)):
        l = t.clear(np.concatenate([up[:0:-1, i], down[:, i]]), .035)
        if seeds[i, 0] == 0: l[:, 0] = 0
        at = [np.interp(-Z, -l[:, 2], l[:, a]) for a in (0, 1)]
        rows.append(np.round(np.array(at) * 1000).astype(int))
        dense = np.stack([spline(rows[-1][0] / 1000), spline(rows[-1][1] / 1000), spline(Z)], 1)
        worst = min(worst, t.at(t.D, dense).min())
    print(len(rows), 'lines, closest to the paint', round(float(worst) * 100, 1), 'cm')
    pack = lambda r: ' '.join(map(str, r))
    with open(sys.argv[2], 'w') as f:
        f.write('/** Smoke lines for the wind tunnel, worked out from the car\'s shape by renders/airflow.py. In millimetres, nose first. */\n')
        f.write(f"export const ALONG = '{pack(np.round(Z * 1000).astype(int))}'\n")
        f.write('/** One line each: distance across, then height, at every point of ALONG. Lines off the centre are mirrored. */\nexport const LINES = [\n')
        f.writelines(f"  ['{pack(x)}', '{pack(y)}'],\n" for x, y in rows)
        f.write('] as const\n')
