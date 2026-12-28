"""Cuts the engine's moments out of real recordings: played as they were made, with the bass lifted, the volume
evened out, and an Audi R8's real exhaust pops laid over the moments where the driver lifts off.
python clips.py <folder with the originals> <out dir>. Originals: 73748, 755998, 723700, 583205, 697217, 564373 and 457733 .mp3 from freesound.org."""
import os, re, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import maximum_filter1d, minimum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfiltfilt

src, out = sys.argv[1:3]
SR, T = 48000, os.path.join(tempfile.mkdtemp(), "t.wav")
EQ = "highpass=f=38,bass=g={}:f=95:w=0.7,equalizer=f=350:t=q:w=1:g=-1.5"
# runs of pops in the Audi's recording: start, length
POPS = [(66.28, .5), (77.18, .62), (69.72, .7), (59.64, .72), (75.48, .45)]
# name: recording, start, length, loudness, bass, fade in, fade out, [(second in the recording, run of pops, strength)]
CLIPS = {
    "start": ("564373", .25, 5.4, -15.5, 7, .02, 1.6, []),
    "rev-1": ("73748", 1.25, 1.9, -14.5, 6, .06, .35, [(2.02, 0, 1.1)]),
    "rev-2": ("73748", 3.0, 2.8, -14.5, 6, .06, .7, [(3.78, 1, 1.1)]),
    "rev-3": ("73748", 6.2, 3.4, -14.5, 6, .06, .8, [(6.9, 4, 1), (7.98, 2, 1.15)]),
    "launch": ("73748", 18.2, 9.2, -14.5, 8, .15, 1.4, [(21.55, 3, .6), (25.3, 0, .45)]),
}


def ff(*a): subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, a)], check=True)


def loudness(f):
    log = subprocess.run(["ffmpeg", "-hide_banner", "-i", f, "-af", "apad=pad_dur=1,ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", log)[-1])


def cut(rec, a, d, bass):
    ff("-ss", a, "-t", d, "-i", f"{src}/{rec}.mp3", "-ac", 2, "-ar", SR, "-af", EQ.format(bass), "-c:a", "pcm_f32le", T)
    return wavfile.read(T)[1].astype("f8")


def pops(a, d):
    """Keeps only what jumps out above the engine underneath it."""
    x = cut("457733", a - .3, d + .6, 5)
    h = sosfiltfilt(butter(2, 900, "high", fs=SR, output="sos"), x.mean(1)) ** 2
    rms = lambda s: np.sqrt(np.maximum(uniform_filter1d(h, int(s * SR)), 0))
    floor = uniform_filter1d(minimum_filter1d(rms(.02), int(.16 * SR)), int(.08 * SR))
    on = (rms(.004) > 3.2 * floor) & (rms(.004) > .012)
    gate = uniform_filter1d(np.roll(maximum_filter1d(on.astype("f8"), int(.03 * SR)), int(.008 * SR)), int(.006 * SR))
    y = (sosfiltfilt(butter(2, 45, "high", fs=SR, output="sos"), x, axis=0) * gate[:, None])[int(.3 * SR):int((.3 + d) * SR)]
    fade = int(.02 * SR)
    y[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return y / abs(y).max()


def save(name, chain):
    ff("-i", T, "-filter_complex", chain, "-map_metadata", -1, "-b:a", "160k", f"{out}/{name}.mp3")
    print(name, round(os.path.getsize(f"{out}/{name}.mp3") / 1000), "kB", round(loudness(f"{out}/{name}.mp3"), 1), "LUFS")


def drive(name, start, length, weight, distance, side, loud, fade):
    """A car really driving slowly, over the deep idle of the Aston, placed where the car is in the picture. Distance is a list of
    (second, dB, how far away from 0 to 1) and side of (second, left -1 to right 1). Nothing is changed in pitch."""
    level = lambda v: v / np.sqrt((v ** 2).mean())
    t = np.arange(int(length * SR)) / SR
    along = lambda i: uniform_filter1d(np.interp(t, [d[0] for d in distance], [d[i] for d in distance]), int(.2 * SR))
    y = level(cut("755998", start, length + .2, 3)[:len(t)]) + weight * level(cut("73748", 10.6, length + .2, 4)[:len(t)])
    far = sosfiltfilt(butter(1, 520, "low", fs=SR, output="sos"), y, axis=0)                # distance takes the bright part away first
    k = along(2)[:, None]
    y = (y * (1 - k) + far * k) * 10 ** (along(1) / 20)[:, None]
    pan = np.interp(t, *zip(*side)) * .8
    y = (y + y.mean(1)[:, None]) * .5 * np.stack([np.sqrt(1 - pan), np.sqrt(1 + pan)], 1)
    wavfile.write(T, SR, (y / abs(y).max() * .5).astype("f4"))
    save(name, f"volume={loud - loudness(T):.2f}dB,alimiter=limit=.7:level=0,afade=t=out:st={length - fade}:d={fade}")


def air():
    """The wind tunnel: air really being blown out of a large vent, made soft. Slow puffs of it pass over the car from nose to tail,
    left to right in the picture, and open up a little as they go by. It goes round every 24 seconds."""
    puffs = [5.4, 6.6, 5.2, 6.8]
    turn, x, more = 24, 2, .3
    ff("-ss", 1, "-t", 30, "-i", f"{src}/723700.mp3", "-ac", 1, "-ar", SR, "-af", "highpass=f=120,highpass=f=120", "-c:a", "pcm_f32le", T)
    whole = wavfile.read(T)[1].astype("f8")
    n, c = turn * SR, x * SR
    side = lambda s: whole[int(s * SR):int(s * SR) + n + c]
    y = np.stack([side(0), side(3.7)], 1)                                                    # two moments of it, so that it sounds wide
    k = np.sin(np.linspace(0, np.pi / 2, c))[:, None]
    y[:c] = y[:c] * k + y[n:] * k[::-1]
    y = y[:n]
    t, puff, at = np.arange(n) / SR, np.zeros(n), np.zeros(n)
    for i, d in enumerate(puffs):
        u = (t - sum(puffs[:i])) / d
        m = (u >= 0) & (u < 1)
        puff[m], at[m] = np.sin(np.pi * u[m] ** .8) ** 2, u[m]
    low = lambda f: sosfiltfilt(butter(1, f, "low", fs=SR, output="sos"), y, axis=0, padtype=None)
    y = low(420) * (1 - puff)[:, None] + low(2200) * puff[:, None]
    pan = (at * 2 - 1) * .55 * puff
    y *= (10 ** ((puff - 1) * 6 / 20))[:, None] * np.stack([np.sqrt(1 - pan), np.sqrt(1 + pan)], 1)
    wavfile.write(T, SR, np.concatenate([y, y[:int(more * SR)]]).astype("f4"))
    save("air", f"volume={-24 - loudness(T):.2f}dB")


def around(y, turn, x, more=.3):
    """Lays the end of a sound over its beginning, so that it can go round without a join."""
    n, c = int(turn * SR), int(x * SR)
    k = np.sin(np.linspace(0, np.pi / 2, c))[:, None]
    y = y[:n + c].copy()
    y[:c] = y[:c] * k + y[n:] * k[::-1]
    wavfile.write(T, SR, np.concatenate([y[:n], y[:int(more * SR)]]).astype("f4"))


def shore():
    """The day's surroundings: the sea washing at the foot of a Greek cliff and a light wind, soft and even. It goes round every 24 seconds."""
    def bed(rec, start, eq):
        ff("-ss", start, "-t", 27, "-i", f"{src}/{rec}.mp3", "-ac", 2, "-ar", SR, "-af", eq, "-c:a", "pcm_f32le", T)
        y = wavfile.read(T)[1].astype("f8")
        e = np.sqrt(uniform_filter1d((y ** 2).mean(1), SR))
        return y / np.sqrt((y ** 2).mean()) * ((e.mean() / e) ** .5)[:, None]                 # the waves stay, without the sudden ones
    around(bed("583205", 8, "highpass=f=90,lowpass=f=1100:p=1,lowpass=f=4000") + .5 * bed("697217", 1, "highpass=f=90,lowpass=f=900:p=1"), 24, 3)
    save("shore", f"volume={-26 - loudness(T):.2f}dB,alimiter=limit=.5:level=0")


# by day the car comes round the bend and up to the camera, and is gone; at night it turns past slowly and drives away
drive("approach", 1.9, 5.2, .5, [(0, -26, 1), (.6, -21, 1), (1.7, -14, .8), (2.7, -8, .45), (3.4, -2, .1), (3.75, 0, 0), (4.05, -3, .1), (4.5, -13, .7), (5.2, -30, 1)],
      [(0, .1), (.8, -.1), (1.7, .3), (2.7, .4), (3.4, 0), (3.9, -.5), (5.2, -.6)], -16.5, .7)
drive("leave", 1.5, 7, .55, [(0, -9, .1), (.35, 0, .1), (.9, 0, .1), (1.6, -3, .23), (2.8, -7, .49), (4, -11, .75), (5.2, -20, .85), (7, -50, 1)],
      [(0, -.4), (.75, -.25), (1.6, .08), (2.4, .18), (3.1, -.05), (4, -.28), (7, -.35)], -21, 1.4)
air()
shore()
for name, (rec, a, d, level, bass, i, o, cracks) in CLIPS.items():
    x = cut(rec, a, d, bass)
    x *= 10 ** ((level - loudness(T)) / 20)
    for at, run, strength in cracks:
        p, s = pops(*POPS[run]), int((at - a) * SR)
        n = min(len(p), len(x) - s)
        x[s:s + n] += p[:n] * strength
    wavfile.write(T, SR, x.astype("f4"))
    save(name, f"alimiter=limit=0.89:attack=2:release=60:level=false,afade=t=in:d={i},afade=t=out:st={d - o}:d={o}")

# the idle, long enough to go round without being noticed: its end is laid over its beginning
TURN, X = 3.6, .9
cut("73748", 13.2, TURN + X, 8)
save("idle", f"volume={-25 - loudness(T):.2f}dB,asplit=2[a][b];[a]atrim=0:{TURN},afade=t=in:d={X}:curve=qsin[a1];"
     f"[b]atrim={TURN}:{TURN + X},asetpts=PTS-STARTPTS,afade=t=out:d={X}:curve=qsin,apad=whole_dur={TURN}[b1];"
     "[a1][b1]amix=inputs=2:normalize=0,asplit=2[m][n];[n]atrim=0:0.3[n1];[m][n1]concat=n=2:v=0:a=1")
