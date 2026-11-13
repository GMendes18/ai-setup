"""Gera a narração inteira com Kokoro, uma linha por chamada.

Cada linha tem sua própria velocidade (line_speed). As linhas são unidas com
0.18 s de silêncio, ou 0.30 s antes de uma virada (MOCKER, YOUSEE, PAYOFF).
Salva cada linha em voice/lines/ (para regerar só uma depois) e o take
inteiro, nivelado a -16 LUFS, em voice/voice.wav.

Uso: python3 tools/gen_voice.py am_fenrir
"""
import json
import re
import sys
from pathlib import Path

import librosa
import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "voice"
LINES = OUT / "lines"

GAP = 0.18
GAP_TURN = 0.30
TURN_BEATS = {"MOCKER", "YOUSEE", "PAYOFF"}  # a virada vem quando a linha ENTRA num desses
TARGET_LUFS = -16.0


def load_script():
    rows = (ROOT / "script.txt").read_text().strip().split("\n")
    return [tuple(r.split("|", 1)) for r in rows]


def line_speed(beat: str, text: str) -> float:
    """Velocidade do Kokoro para uma linha do roteiro.

    beat: HOOK, SETUP, MOCKER, HERO, ESC, YOUSEE ou PAYOFF
    text: o texto da linha (dá para olhar aspas, '!' etc.)
    """
    # Base por beat: calmos com peso (herói, explicação, desfecho) mais lentos,
    # energia (setup, zombador, escalada) mais rápida. Média ~1.25 cabe em 75 s.
    base = {"HOOK": 1.25, "SETUP": 1.30, "MOCKER": 1.30, "HERO": 1.15,
            "ESC": 1.30, "YOUSEE": 1.20, "PAYOFF": 1.20}.get(beat, 1.25)
    if "!" in text:
        base += 0.05  # linha exclamada ganha energia
    if len(re.findall(r"[A-Za-z']+", text)) > 22:
        base += 0.03  # linha longa corre um pouco para não arrastar
    return min(base, 1.35)  # acima disso o tom do fenrir começa a achatar


def kokoro_model():
    return Kokoro(str(ROOT / "models/kokoro-v1.0.onnx"), str(ROOT / "models/voices-v1.0.bin"))


def synth(kokoro, text, voice, speed):
    """Uma linha. Aspas saem do texto falado (o Kokoro às vezes engole a palavra
    logo depois de uma aspa); as legendas continuam usando script.txt."""
    spoken = text.replace('"', "")
    y, sr = kokoro.create(spoken, voice=voice, speed=speed, lang="en-us")
    y, _ = librosa.effects.trim(y, top_db=45)
    return y, sr


CONT = ", and then"  # continuação falsa: a última palavra não soa "fim de frase"


def _norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())


def synth_cont(kokoro, whisper, text, voice, speed, lead=""):
    """Gera a linha seguida de CONT e corta logo depois da última palavra real.

    Sem isso o Kokoro solta o ar na última palavra de cada linha (periodicidade
    0.05-0.28); com a continuação ela sobe para 0.19-0.62. O ponto de corte vem
    do whisper (fim da última ocorrência da última palavra do roteiro).
    """
    stem = text.replace('"', "").rstrip(",.!")
    y, sr = synth(kokoro, lead + stem + CONT, voice, speed)
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000)
    words = [w for s in whisper.transcribe(y16, word_timestamps=True, language="en")[0] for w in s.words]
    last = _norm(stem.split()[-1])
    hits = [w for w in words if _norm(w.word) == last]
    if not hits:  # whisper não achou: volta para a geração simples
        print(f"   (aviso: '{last}' não encontrada, sem continuação)")
        return synth(kokoro, lead + text, voice, speed)
    # Corta no ponto mais silencioso entre o fim da palavra e o início do "and".
    # Cortar em end+0.04 comia o "s" final ("laughs" -> "laughed"): o whisper
    # marca o fim de fricativas cedo demais.
    k = words.index(hits[-1])
    a = hits[-1].end
    b = words[k + 1].start + 0.03 if k + 1 < len(words) else a + 0.15
    if b <= a + 0.02:
        b = a + 0.12
    hop = int(0.005 * sr)
    seg = y[int(a * sr): int(b * sr)]
    env = np.convolve(seg ** 2, np.ones(hop) / hop, mode="same") if len(seg) > hop else seg ** 2
    t_cut = a + (int(np.argmin(env)) / sr if len(env) else 0.06)
    cut = y[: int(t_cut * sr)].copy()
    fade = int(0.03 * sr)
    cut[-fade:] *= np.linspace(1, 0, fade, dtype=cut.dtype)
    return cut, sr


def main(voice: str):
    from faster_whisper import WhisperModel

    LINES.mkdir(parents=True, exist_ok=True)
    kokoro = kokoro_model()
    whisper = WhisperModel("small.en", device="cpu", compute_type="int8")
    old = {}
    if (OUT / "lines.json").exists():  # mantém ajustes por linha (vel, lead) de rodadas anteriores
        old = {r["line"]: r for r in json.loads((OUT / "lines.json").read_text())["lines"]}
    script = load_script()
    log = []
    for i, (beat, text) in enumerate(script, 1):
        prev = old.get(i, {})
        speed = prev.get("speed", line_speed(beat, text))
        lead = prev.get("tts_lead", "")
        if i < len(script):
            y, sr = synth_cont(kokoro, whisper, text, voice, speed, lead)
        else:  # a última linha é a revelação: deixa cair como fim de frase
            y, sr = synth(kokoro, lead + text, voice, speed)
        sf.write(LINES / f"{i:02d}.wav", y, sr)
        n = len(re.findall(r"[A-Za-z']+", text))
        row = {"line": i, "beat": beat, "speed": speed, "words": n, "text": text}
        if lead:
            row["tts_lead"] = lead
        log.append(row)
        print(f"{i:2} {beat:7} vel {speed:.2f}  {n:2}w  {len(y)/sr:4.1f}s", flush=True)
    (OUT / "lines.json").write_text(json.dumps({"voice": voice, "lines": log}, indent=1))
    assemble()


def limit(y, sr, ceiling_db=-1.5, look=0.005, release=0.08):
    """Limitador com antecipação: em vez de cortar as pontas (np.clip estala),
    baixa o ganho um pouco antes de cada pico e solta devagar."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d

    ceil = 10 ** (ceiling_db / 20)
    need = np.minimum(1.0, ceil / np.maximum(np.abs(y), 1e-9))
    g = minimum_filter1d(need, size=int(2 * look * sr) + 1)        # antecipa o pico
    g = minimum_filter1d(g, size=int(release * sr))                 # segura
    g = uniform_filter1d(g, size=int(look * sr) + 1)                # suaviza a curva
    return (y * np.minimum(g, need)).astype(np.float32)


def assemble():
    """Junta voice/lines/NN.wav com as pausas, nivela e grava t0/t1 de cada linha."""
    meta = json.loads((OUT / "lines.json").read_text())
    parts, prev_beat, sr = [], None, 24000
    for row in meta["lines"]:
        y, sr = sf.read(LINES / f"{row['line']:02d}.wav", dtype="float32")
        if parts:
            gap = GAP_TURN if (row["beat"] in TURN_BEATS and row["beat"] != prev_beat) else GAP
            parts.append(np.zeros(int(gap * sr), dtype=np.float32))
        t0 = sum(len(p) for p in parts) / sr
        parts.append(y)
        row["t0"], row["t1"] = round(t0, 3), round(t0 + len(y) / sr, 3)
        prev_beat = row["beat"]

    y = np.concatenate(parts).astype(np.float32)
    meter = pyln.Meter(sr)
    raw, target = y, TARGET_LUFS
    for _ in range(4):  # o limitador baixa o loudness; compensa e repete
        y = limit(raw * 10 ** ((target - meter.integrated_loudness(raw)) / 20), sr)
        target += TARGET_LUFS - meter.integrated_loudness(y)
    sf.write(OUT / "voice.wav", y, sr)
    (OUT / "lines.json").write_text(json.dumps(meta, indent=1))
    print(f"total {len(y)/sr:.1f} s -> {OUT/'voice.wav'}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "am_fenrir")
