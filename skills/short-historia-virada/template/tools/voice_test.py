"""Teste de vozes Kokoro nos primeiros ~12 s do roteiro + métricas do gate.

Uso: python3 tools/voice_test.py
Saída: voice_test/<voz>_<vel>.wav e uma tabela com as métricas.
"""
import re
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "voice_test"
OUT.mkdir(exist_ok=True)

VOICES = ["am_puck", "am_michael", "am_fenrir", "am_echo", "am_adam"]
SPEEDS = [1.0, 1.1]
GAP = 0.18  # silêncio entre linhas (s)


def script_lines(n):
    rows = (ROOT / "script.txt").read_text().strip().split("\n")
    return [r.split("|", 1)[1] for r in rows[:n]]


def words(text):
    return re.findall(r"[A-Za-z']+", text)


def pitch_metrics(y, sr):
    """Extensão de tom (p5-p95, semitons) e movimento (st/s) sobre frames vozeados."""
    hop = 256
    f0, voiced, _ = librosa.pyin(y, fmin=60, fmax=400, sr=sr, hop_length=hop)
    st = 12 * np.log2(f0 / 100.0)
    v = voiced & np.isfinite(st)
    rng = float(np.percentile(st[v], 95) - np.percentile(st[v], 5))
    # movimento: só entre frames vozeados consecutivos (sem pular silêncios)
    both = v[1:] & v[:-1]
    d = np.abs(np.diff(st))[both]
    move = float(np.mean(d) * sr / hop) if d.size else 0.0
    return rng, move


def talking_seconds(y, sr, top_db=40):
    iv = librosa.effects.split(y, top_db=top_db)
    return sum(e - s for s, e in iv) / sr


def main():
    kokoro = Kokoro(str(ROOT / "models/kokoro-v1.0.onnx"), str(ROOT / "models/voices-v1.0.bin"))
    lines = script_lines(3)
    n_words = sum(len(words(l)) for l in lines)
    print(f"{'voz':11} {'vel':>4} {'dur':>5} {'w/s fala':>8} {'ext st':>7} {'mov st/s':>8}")
    for voice in VOICES:
        for speed in SPEEDS:
            parts = []
            for line in lines:
                y, sr = kokoro.create(line, voice=voice, speed=speed, lang="en-us")
                y, _ = librosa.effects.trim(y, top_db=45)
                parts += [y, np.zeros(int(GAP * sr), dtype=y.dtype)]
            y = np.concatenate(parts[:-1])
            sf.write(OUT / f"{voice}_{speed:.1f}.wav", y, sr)
            rng, move = pitch_metrics(y.astype(np.float32), sr)
            wps = n_words / talking_seconds(y, sr)
            print(f"{voice:11} {speed:4.1f} {len(y)/sr:5.1f} {wps:8.2f} {rng:7.1f} {move:8.1f}", flush=True)


if __name__ == "__main__":
    sys.exit(main())
