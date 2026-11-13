"""Master final + mux: out/audio/mix.wav -> master.wav (-14 LUFS estéreo, pico < -2 dBTP)
e junta com out/video_raw.mp4 em <nome>_master.mp4 (40 Mbps, AAC 320k) e <nome>_upload.mp4
(libx264 8 Mbps, AAC 192k, faststart).

Uso: python3 tools/master.py nome
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gen_voice import limit  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "out"
name = sys.argv[1] if len(sys.argv) > 1 else "short"

x, sr = sf.read(OUT / "audio" / "mix.wav")
if x.ndim > 1:
    x = x.mean(1)
m = pyln.Meter(sr)
st = lambda y: np.stack([y, y], 1)  # mede ESTÉREO: é o que o YouTube mede (mono dá ~3 LU a menos)
y = x.copy()
for it in range(12):
    g = -14 - m.integrated_loudness(st(y))
    if abs(g) < 0.03:
        break
    y = limit(y * 10 ** (g / 20), sr, ceiling_db=-2.6).astype(np.float64)
tp = 20 * np.log10(np.abs(signal.resample_poly(y, 4, 1)).max())
print(f"estéreo {m.integrated_loudness(st(y)):.2f} LUFS  true peak {tp:.2f} dBTP  ({it} iterações)")
sf.write(OUT / "audio" / "master.wav", st(y).astype(np.float32), sr, subtype="PCM_24")

raw, mw = str(OUT / "video_raw.mp4"), str(OUT / "audio" / "master.wav")
run = lambda *a: subprocess.run(["ffmpeg", "-v", "error", "-y", *a], check=True)
run("-i", raw, "-i", mw, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k",
    "-shortest", str(OUT / f"{name}_master.mp4"))
run("-i", raw, "-i", mw, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-b:v", "8M",
    "-maxrate", "10M", "-bufsize", "16M", "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart",
    "-c:a", "aac", "-b:a", "192k", "-shortest", str(OUT / f"{name}_upload.mp4"))
# confere depois do AAC (o encoder pode subir o pico)
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(OUT / f"{name}_upload.mp4"), "-af", "ebur128=peak=true",
                    "-f", "null", "-"], capture_output=True, text=True).stderr
print("\n".join(l for l in r.split("Summary:")[-1].splitlines() if " I:" in l or "Peak:" in l))
