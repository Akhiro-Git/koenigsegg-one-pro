"""Splits the photograph into what the night scene needs: evenly lit colours, and a mask of sky and sea.
python plate.py <photo> <out dir>"""
import sys
import cv2, numpy as np
src, out = sys.argv[1:3]
im = cv2.imread(src); H, W = im.shape[:2]
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype("f4")
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
p = lin(im.astype("f4") / 255)
s = 3.0  # points below were read off a 1824-wide copy
poly = lambda P: cv2.fillPoly(np.zeros((H, W), "u1"), [np.int32(np.array(P) * s)], 255).astype("f4") / 255
# sky and sea: bluish, bright, and above the parapet and wall
b, g, r = (cv2.GaussianBlur(p[..., i], (0, 0), 1.2) for i in range(3))
blue = np.clip((b / np.maximum(r, 1e-3) - 1.02) / .08, 0, 1) * np.clip((b - .22) / .12, 0, 1)
area = poly([(560, 0), (1760, 0), (1600, 90), (1500, 330), (1375, 395), (925, 398), (860, 480), (600, 480), (560, 300)])
sky = blue * area
sky = cv2.dilate(sky, np.ones((5, 5), "u1"))
cv2.imwrite(f"{out}/sky.png", (sky * 255).astype("u1"))
# take the cliff's day shadow off the road, so that new lamps can light it evenly
road = poly([(600, 515), (1060, 520), (1000, 545), (900, 570), (800, 588), (690, 622), (610, 606), (600, 560)])
ratio = cv2.GaussianBlur(p[..., 0], (0, 0), 3) / np.maximum(cv2.GaussianBlur(p[..., 2], (0, 0), 3), 1e-3)
shade = np.clip((ratio - .95) / .45, 0, 1); shade = shade * shade * (3 - 2 * shade) * cv2.GaussianBlur(road, (0, 0), 2)
box = lambda x0, y0, x1, y1: np.median(p[int(y0 * s):int(y1 * s), int(x0 * s):int(x1 * s)].reshape(-1, 3), 0)
lit, dark = box(1000, 600, 1100, 640), box(740, 540, 800, 565); print("lit", lit[::-1], "shade", dark[::-1])
p = p * (1 + shade[..., None] * (lit / dark - 1))
# and off the bank and the white wall behind it (outline traced from the photo at 1.4545 times its size)
q = lambda P, soft: cv2.GaussianBlur(cv2.fillPoly(np.zeros((H, W), "u1"), [np.int32(np.array(P) / 1.4545 + (2500, 1150))], 255).astype("f4") / 255, (0, 0), soft)
edge = q([(-900, -40), (880, -40), (915, 50), (960, 95), (1005, 160), (1035, 215), (975, 250), (885, 300), (850, 370), (830, 420), (822, 520), (785, 606), (-900, 606)], 11)
whit = q([(205, 455), (150, 400), (392, 40), (1290, 30), (1290, 212), (1040, 214), (850, 212), (640, 250), (400, 320)], 1.5)
med = lambda x0, y0, x1, y1: np.median(p[1150 + int(y0 / 1.4545):1150 + int(y1 / 1.4545), 2500 + int(x0 / 1.4545):2500 + int(x1 / 1.4545)].reshape(-1, 3), 0)
gw, gr = med(1060, 60, 1130, 200) / med(500, 90, 800, 200), med(850, 420, 1050, 520) / med(450, 380, 780, 480)
print("wall gain", gw[::-1], "rock gain", gr[::-1])
full = whit[..., None] * gw * .75 + (1 - whit[..., None]) * gr / gr.max() * 13
gain = 1 / (1 - edge[..., None] * (1 - 1 / full))      # half shade needs far less help than full shade
off = (1 - .75 * q([(-900, 380), (158, 380), (150, 610), (-900, 610)], 6)[..., None])   # less on the parapet
p *= 1 + (gain - 1) * off * (1 - cv2.GaussianBlur(road, (0, 0), 2)[..., None])
# soften the sun and shade on the rocks in the same way
L = p.mean(2, keepdims=True); land = 1 - cv2.GaussianBlur(poly([(0, 818), (420, 705), (720, 590), (690, 560), (600, 555), (600, 516), (1030, 521), (1250, 529), (1430, 543), (1600, 574), (1720, 611), (1824, 660), (1824, 1216), (0, 1216)]), (0, 0), 3)[..., None]
p *= 1 + land * (np.clip((np.maximum(L, 1e-4) / .22) ** -.5, .5, 7) - 1)
p *= 1 - .45 * q([(150, 400), (392, 36), (2600, 20), (2600, 225), (1040, 218), (850, 216), (640, 254), (400, 324), (205, 459)], 1.5)[..., None]   # a white wall would outshine the car
p[..., :] *= 1 - (sky[..., None] > .5)
cv2.imwrite(f"{out}/flat.png", np.clip(enc(p) * 255 + .5, 0, 255).astype("u1"))
v = np.hstack([cv2.resize(cv2.imread(f"{out}/flat.png"), (912, 608)), cv2.cvtColor(cv2.resize((sky * 255).astype("u1"), (912, 608)), cv2.COLOR_GRAY2BGR)])
cv2.imwrite(f"{out}/check.jpg", v)
