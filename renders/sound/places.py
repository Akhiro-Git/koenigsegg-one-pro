"""The sea and the crickets, from two CC0 recordings on freesound.org, joined so that they repeat without a seam.
python -I places.py <sea 621786> <crickets 521843> <out dir>"""
import os, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
sea, crickets, out = sys.argv[1:4]; SR, T = 48000, os.path.join(tempfile.mkdtemp(), "p.wav")
def make(src, name, a, seconds, cross, channels, cut, rate):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(a), "-t", str(seconds + cross), "-i", src, "-ac", str(channels), "-ar", str(SR), "-af", f"highpass=f={cut}", "-c:a", "pcm_f32le", T], check=True)
    x = wavfile.read(T)[1].astype("f8").reshape(-1, channels); c = int(cross * SR); n = len(x) - c; k = np.linspace(0, 1, c)[:, None]
    y = x[:n].copy(); y[:c] = x[:c] * np.sqrt(k) + x[n:n + c] * np.sqrt(1 - k); y = np.concatenate([y, y[:int(.3 * SR)]]); y *= .8 / abs(y).max()
    wavfile.write(T, SR, (y * 32767).astype("i2")); subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", T, "-map_metadata", "-1", "-b:a", rate, f"{out}/{name}.mp3"], check=True)
    print(name, "loop", round(n / SR, 5), "loudness", round(20 * np.log10(np.sqrt((y ** 2).mean())), 1))
make(sea, "sea", 1, 17, 2.5, 2, 45, "112k")
make(crickets, "crickets", 0, 9.1, .6, 1, 300, "64k")
