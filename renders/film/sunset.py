"""The sun goes down over the empty road: joins the last picture of the sunny drive to the first of the night drive.
python sunset.py <plate dir> <empty night road .exr> <night_sky.npz> <first night picture> <out dir> [pictures] [width]
Both films share one photograph, so the camera can glide from one view to the other while the light changes."""
import os, sys
import cv2, numpy as np, OpenEXR
plate, nightf, skyf, first, out = sys.argv[1:6]; COUNT = int((sys.argv + [36])[6]) if len(sys.argv) > 6 else 36; OW = int(sys.argv[7]) if len(sys.argv) > 7 else 1920; OH = OW * 9 // 16
os.makedirs(out, exist_ok=True)
X0, Y0, X1 = 760, 700, 5472; W, F, P = 5472, 8026.0, np.radians(4.467)
c = {k.split(".")[-1]: v.pixels for k, v in OpenEXR.File(nightf).channels().items()}["RGBA"][..., [2, 1, 0, 3]].astype("f4")
c = cv2.resize(c, (3200, 3200 * c.shape[0] // c.shape[1]), interpolation=cv2.INTER_CUBIC)      # the photo itself is sharper than the render
h, w = c.shape[:2]; k = (X1 - X0) / w
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype("f4")
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055).astype("f4")
st = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
get = lambda n, f=1: cv2.resize(cv2.imread(f"{plate}/{n}.png", f)[Y0:Y0 + round(h * k), X0:X1], (w, h), interpolation=cv2.INTER_AREA).astype("f4") / 255
yy, xx = np.mgrid[:h, :w].astype("f4"); X, Y = X0 + xx * k, Y0 + yy * k
sky = get("sky", 0)[..., None]; flat = lin(get("flat"))
el = np.degrees(np.arctan2(-np.sin(P) - (Y - 1824) / F * np.cos(P), np.cos(P) - (Y - 1824) / F * np.sin(P)))[..., None]      # height above the horizon

# day, as the sunny film shows it
v = get("clean"); y_ = ((Y - 680) / 1856)[..., None]; sea = np.clip((y_ - .273) / .012, 0, 1)
v = v * (1 + (np.array([.99, .90, .76]) * (1 - .16 * (1 - np.clip(y_ / .27, 0, 1))) * (1 - sea) + np.array([.95, .82, .63]) * sea - 1) * sky)
v = np.clip(v, 0, 1); v = v + (.5 - np.abs(v - .5)) * (v - .46) * .22; day = lin(v.astype("f4"))
# night, as the night film shows it, without the car
sx, sy = (X - 760) * 1600 / 3700, (Y - 700) * 1600 / 3700; far = (st(sx, 790, 900) * (1 - st(sy, 372, 450)))[..., None]
al = np.clip(c[..., 3:], 0, 1); n = (c[..., :3] + flat * np.array([.284, .229, .152], "f4") * (1 - al)) * (1 - far * (1 - .28 * .62 - .72 * np.array([.17, .135, .11], "f4")))
z = np.load(skyf)["back"].astype("f4")[..., ::-1]; q = round(3700 / k); back = np.zeros((h, w, 3), "f4"); b = cv2.resize(z, (q, round(q * 9 / 16)), interpolation=cv2.INTER_AREA)
back[:b.shape[0], :q] = b[:h]; back[:b.shape[0], q:] = b[:h, -1:]
night = (n * (1 - sky) + back * sky) * 1.3; t = .5; night = np.where(night < t, night, t + (1 - t) * (1 - np.exp(-(night - t) / (1 - t))))
# the last light: deep orange low over the sea, violet above it
up = np.clip(el / 9, 0, 1); dusk = (np.array([.10, .30, .95]) * (1 - up) ** 2.2 + np.array([.23, .13, .20]) * (1 - np.abs(2 * up - 1)) + np.array([.16, .07, .06]) * up).astype("f4")
wave = lin(v).mean(2, keepdims=True); soft = lambda q: cv2.GaussianBlur(q, (0, 0), 25)[..., None]; wave = wave * soft(sky) / np.maximum(soft(wave * sky), 1e-4)      # the ripples in the photo
dusk = (dusk * .8 + dusk.mean(2, keepdims=True) * .2)
dusk = np.where(el > 0, dusk, np.array([.105, .15, .30], "f4") * np.clip(1 + (wave - 1) * 2.2, .5, 2) * (1 + .5 * np.exp(np.minimum(el, 0) / .5)))

yo, xo = np.mgrid[:OH, :OW].astype("f4"); vig = 1 - .28 * ((xo / OW - .5) ** 2 + ((yo / OH - .5) * .8) ** 2)[..., None]
end = cv2.resize(cv2.imread(first), (OW, OH), interpolation=cv2.INTER_AREA).astype("f4") / 255
A, B = np.array([2060, 1240, 3240.]), np.array([760, 700, 3700.])
for i in range(COUNT):
    t = (i + 1) / (COUNT + 1); m = float(st(t, 0, .8)); a, b_, wd = A + (B - A) * m
    low = float(st(t, 0, .55)); warm = np.array([1 - .62 * low, 1 - .42 * low, 1 - .12 * low], "f4")
    D = (1 - t) ** 1.7 * (1 - float(st(t, .7, 1))); N = float(st(t, .3, .95)); g = float(st(t, .12, .45) * (1 - st(t, .55, .95)))
    grey = day.mean(2, keepdims=True); land = (day * (1 - .25 * low) + grey * .25 * low) * warm * D
    im = land * (1 - sky) + sky * (day * D * (1 - g) + dusk * g * (1 - .55 * float(st(t, .4, .9)))) + night * N
    M = np.array([[OW / wd * k, 0, (X0 - a) * OW / wd], [0, OW / wd * k, (Y0 - b_) * OW / wd]])
    o = cv2.warpAffine(enc(np.clip(im, 0, 1)), M, (OW, OH), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE) * (vig * (1 - m) + m)
    f = float(st(t, .78, 1)); o = o * (1 - f) + end * f
    o += np.random.default_rng(i).standard_normal((OH, OW, 1)).astype("f4") * .004
    cv2.imwrite(f"{out}/s_{i:03d}.png", (np.clip(o, 0, 1) * 255 + .5).astype("u1"), [cv2.IMWRITE_PNG_COMPRESSION, 1])
