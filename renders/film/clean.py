"""Removes the road sign and the camera post from the photograph. python clean.py <photo> <out.png>"""
import sys
import cv2, numpy as np
im = cv2.imread(sys.argv[1]).astype("f4"); H, W = im.shape[:2]; rng = np.random.default_rng(4)
at = lambda P: np.int32(np.array(P) / 1.4545 + (2500, 1150))            # outlines read off a 1.4545x crop

def across(img, x0, x1, y0, y1, tex=None, blend=14):
    """Bridges a gap row by row from what is on either side, then lays real texture from 'tex' pixels away over it."""
    n = x1 - x0; t = np.linspace(0, 1, n)[None, :, None]; t = t * t * (3 - 2 * t)
    a, b = img[y0:y1, x0 - blend:x0].mean(1, keepdims=True), img[y0:y1, x1:x1 + blend].mean(1, keepdims=True)
    a, b = (cv2.GaussianBlur(v.reshape(-1, 1, 3), (1, 5), 1).reshape(-1, 1, 3) for v in (a, b))
    fill = a * (1 - t) + b * t
    if tex is None: fine = img[y0:y1, x0 - n - 30:x0 - 30]
    else: fine = img[y0:y1, x0 + tex:x1 + tex]
    fill = fill + fine - cv2.GaussianBlur(fine, (0, 0), 9)
    img[y0:y1, x0:x1] = fill

# sign: disc and post against the sky and sea, then the foot of the post by repairing the stone around it
across(im, 2570, 2712, 1030, 1172, tex=190)
across(im, 2600, 2656, 1172, 1392, tex=-110)
# lamp, mast, then its box and shadow on the white wall
across(im, 3225, 3345, 690, 800, tex=260); across(im, 3268, 3345, 800, 1172, tex=160)
across(im, 3276, 3388, 1160, 1300, tex=130)
t = np.linspace(0, 1, 112)                                              # the wall's top edge is not quite level
yy = np.arange(1160, 1200); L_, R_ = im[1150:1210, 3262].copy(), im[1150:1210, 3402].copy(); g = np.arange(1150, 1210)
e0, e1 = (int(1150 + np.argmax(np.abs(np.diff(c[:, 2] - c[:, 0])))) for c in (L_, R_))
for i, x in enumerate(range(3276, 3388)):
    e = e0 + (e1 - e0) * t[i]
    a, b = (np.stack([np.interp(yy - e + q, g, c[:, k]) for k in range(3)], 1) for c, q in ((L_, e0), (R_, e1)))
    im[1160:1200, x] = a * (1 - t[i]) + b * t[i]
def paste(x0, x1, y0, y1, dx, dy, soft=5):
    src = im[y0 + dy:y1 + dy, x0 + dx:x1 + dx].copy(); a = np.zeros((y1 - y0, x1 - x0), "f4"); a[soft:-soft, soft:-soft] = 1
    a = cv2.GaussianBlur(a, (0, 0), soft / 2)[..., None]; im[y0:y1, x0:x1] = src * a + im[y0:y1, x0:x1] * (1 - a)
paste(3262, 3404, 1286, 1334, 136, 2)
paste(2590, 2668, 1380, 1545, -84, 0)                                   # stone from beside the post
paste(2592, 2672, 1290, 1424, 54, -81, 4)                               # the wall's slanted edge, carried on down its own line
for y in range(1284, 1424):                                             # sea right up to that edge
    x = int(2764 - (y - 1182) * 158 / 238) - 4
    if x > 2586: im[y, 2586:x] = im[y, 2560:2586].mean(0) + (im[y, 2586 - (x - 2586):2586] - im[y, 2560:2586].mean(0)) * .6
out = np.clip(im, 0, 255).astype("u1")
cv2.imwrite(sys.argv[2], out)
