"""Bakes the air around the car into a small 3D map, so the page can fill it with moving smoke.

For every point beside, above and behind the car it stores where that air came from: how far it was pushed
sideways and upwards since it entered the tunnel, how much it was held up on the way, and how stirred up it is.
The page reads its smoke pattern at the place the air came from, so the smoke bends, stretches and tumbles with it.
Usage: python3 smoke.py car.npz out.bin   (the flow itself comes from airflow.py)
"""
import gzip, sys
from multiprocessing import Pool
import numpy as np
from scipy import ndimage as nd
from airflow import H, N, O, flow, solid, with_wake

STEP = .05                                                      # size of a cell in the baked map, in metres
SIZE = (48, 44, 208)                                            # half the car across, height, length
LOW = np.array([0, 0, -5.0]); START = 5.4                       # the map's corner nearest the floor and tail; where the smoke comes in
RANGE = np.array([[-1.2, 1.2], [-1.2, 1.2], [-1.0, 4.0]])       # of the first three values


def field(car):
    try: d = np.load('/tmp/air/field.npz'); return d['V'].astype('f4'), d['S'], d['W']
    except (FileNotFoundError, KeyError): pass
    d = np.load(car); S = solid(d['P'], d['T']); W = with_wake(S); return flow(W), S, W


def back(p):
    """Follows the air at p upstream to where it came in. Returns that place and the time taken, with the open wind at 1 m/s."""
    p = p.astype('f4').copy(); t = np.zeros(len(p), 'f4'); live = np.arange(len(p))
    def v(q):
        c = ((q - O) / H - .5).T.copy(); s = np.sign(c[0] + .5); c[0] = np.abs(c[0])
        g = np.stack([nd.map_coordinates(f, c, order=1, mode='nearest') for f in V], 1); g[:, 0] *= np.where(s < 0, -1, 1); return g
    for _ in range(900):
        q = p[live]; g = v(q); n = np.maximum(np.linalg.norm(g, axis=1), .06); dt = np.minimum(.035 / n, .3)[:, None]
        g = v(q - g * dt / 2); n = np.maximum(np.linalg.norm(g, axis=1, keepdims=True), .06); g = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-4) * n
        p[live] = q - g * dt; t[live] += dt[:, 0]
        live = live[(p[live, 2] < START) & (t[live] < 16)]
        if not len(live): break
    return np.c_[p, t]


if __name__ == '__main__':
    V, S, W = field(sys.argv[1])
    ix = np.indices(SIZE).reshape(3, -1).T; at = (LOW + (ix + .5) * STEP).astype('f4')
    c = np.clip(((at - O) / H - .5).round().astype(int), 0, np.array(N) - 1); inside = W[tuple(c.T)]
    out = np.zeros((len(at), 4), 'f4'); todo = np.nonzero(~inside)[0]
    with Pool(4) as pool: r = np.concatenate(pool.map(back, np.array_split(at[todo], 64)))
    held = np.clip(r[:, 3] - (START - at[todo, 2]), *RANGE[2])
    out[todo, :3] = np.c_[r[:, :2] - at[todo, :2], held]
    g = out.reshape(*SIZE, 4); hole = inside.reshape(SIZE)
    near = nd.distance_transform_edt(hole, return_distances=False, return_indices=True); g[..., :3] = g[tuple(near)][..., :3]
    # behind the car nothing flows straight: the air rolls, and the rolling spreads as it leaves
    body = S[tuple(c.T)].reshape(SIZE); wake = (hole & ~body).astype('f4')
    z = at[:, 2].reshape(SIZE); stir = np.zeros(SIZE, 'f4'); carry = np.zeros(SIZE[:2], 'f4')
    for k in range(SIZE[2] - 1, -1, -1):
        m = np.pad(np.maximum(carry, wake[..., k]), ((4, 4), (4, 4)), 'symmetric'); carry = nd.gaussian_filter(m, .55)[4:-4, 4:-4] * .995; stir[..., k] = carry
    stir = np.where(z < -1.2, stir, stir * .5); soft = lambda a, s: nd.gaussian_filter(a, s, mode='nearest')
    for i in range(3): g[..., i] = np.where(wake > 0, soft(g[..., i], 2.2), soft(g[..., i], .5))
    g[..., 3] = np.clip(soft(stir, 1), 0, 1)
    lo, hi = RANGE.T; g[..., :3] = (g[..., :3] - lo) / (hi - lo)
    raw = (np.clip(g, 0, 1) * 255 + .5).astype('u1').transpose(2, 1, 0, 3)          # z, y, x: the order the graphics card reads
    # neighbours are alike, so storing the difference along the car packs far better
    d = np.diff(raw, axis=0, prepend=np.zeros_like(raw[:1])).transpose(3, 0, 1, 2)
    open(sys.argv[2], 'wb').write(gzip.compress(d.tobytes(), 9, mtime=0)); np.save('/tmp/smk/raw.npy', raw)
    import os; print(raw.shape, os.path.getsize(sys.argv[2]) // 1000, 'kB', 'used range', [(round(float(a), 2), round(float(b), 2)) for a, b in zip(g.reshape(-1, 4).min(0), g.reshape(-1, 4).max(0))])
