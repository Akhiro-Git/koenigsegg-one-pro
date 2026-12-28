"""Cuts the night drive's song into a loop without a seam: python3 night.py song.mp3 out.mp3

Takes 16 bars of "Overlook", from the 13th on. The page loops from 0.1 seconds in, so the file starts a little early and
carries on a little into its next turn, and the last of the loop melts into what came before its start.
"""
import subprocess, sys
import numpy as np

SR, BAR, FIRST, BARS, MELT = 44100, 2.4, 12, 16, 0.35                   # 100 beats a minute, four to a bar
at = lambda s: round(s * SR)
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, 'f4').reshape(-1, 2)
a, b, m = at(FIRST * BAR), at((FIRST + BARS) * BAR), at(MELT)
turn = x[a:b].copy(); w = np.linspace(0, np.pi / 2, m)[:, None]
turn[-m:] = turn[-m:] * np.cos(w) + x[a - m:a] * np.sin(w)
y = np.concatenate([turn[-at(.1):], turn, turn[:at(.25)]])
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'loudnorm=I=-17:TP=-2:LRA=20', '-ar', str(SR), '-b:a', '128k', '-map_metadata', '-1', sys.argv[2]], input=y.astype('f4').tobytes(), check=True)
print('one turn', BAR * BARS, 'seconds')
