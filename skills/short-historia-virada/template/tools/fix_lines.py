"""Regera só as linhas indicadas, testando variações, e fica com a melhor.

Variações: pontuação final (vírgula / ponto / exclamação) x velocidade (±0.05).
Nota de cada uma (menor é melhor):
  10 por palavra do roteiro que o whisper não ouviu
   3 por palavra "sussurrada" (tom em < 20% dos frames, palavra >= 0.15 s)
   + distância da velocidade original (desempate)
Depois remonta voice/voice.wav.

Uso: python3 tools/fix_lines.py 2 5 8 10
"""
import difflib
import json
import re
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gen_voice as gv  # noqa: E402

HOP = 256


def norm(w):
    return re.sub(r"[^a-z0-9']", "", w.lower())


def score(y, sr, text, model):
    segs, _ = model.transcribe(y, word_timestamps=True, beam_size=5,
                               condition_on_previous_text=False, language="en")
    heard = [(norm(p), w.start, w.end) for s in segs for w in s.words
             for p in re.findall(r"[A-Za-z0-9']+", w.word)]
    want = [norm(w) for w in re.findall(r"[A-Za-z0-9']+", text)]
    sm = difflib.SequenceMatcher(a=want, b=[h[0] for h in heard], autojunk=False)
    missing = len(want) - sum(b.size for b in sm.get_matching_blocks())
    y16 = librosa.resample(y, orig_sr=sr, target_sr=16000) if sr != 16000 else y
    f0, vf, _ = librosa.pyin(y16, fmin=40, fmax=400, sr=16000, hop_length=HOP)
    ft = librosa.frames_to_time(np.arange(len(vf)), sr=16000, hop_length=HOP)
    whisp = [w for w, s, e in heard if e - s >= 0.15 and vf[(ft >= s) & (ft < e)].mean() < 0.20]
    return missing, whisp


def variants(text):
    text = text.replace('"', "")
    stem = text.rstrip(',.!')
    ends = [text[-1] if text[-1] in ',.!' else '', '.', '!']
    return list(dict.fromkeys(stem + e for e in ends))


def main(nums):
    meta = json.loads((gv.OUT / "lines.json").read_text())
    voice = meta["voice"]
    kokoro = gv.kokoro_model()
    model = WhisperModel("small.en", device="cpu", compute_type="int8")
    for n in nums:
        row = meta["lines"][n - 1]
        base = row.get("speed_orig", row["speed"])
        best = None
        for txt in variants(row["text"]):
            for sp in (base, round(base - 0.05, 2), round(base + 0.05, 2)):
                y, sr = gv.synth(kokoro, txt, voice, sp)
                y16 = librosa.resample(y, orig_sr=sr, target_sr=16000)
                miss, whisp = score(y16, 16000, row["text"], model)
                s = 10 * miss + 3 * len(whisp) + abs(sp - base)
                print(f"  linha {n:2} vel {sp:.2f} fim '{txt[-1]}'  faltam {miss}  sussurro {whisp}  nota {s:.2f}", flush=True)
                if best is None or s < best[0]:
                    best = (s, y, sr, sp, txt[-1])
        s, y, sr, sp, end = best
        sf.write(gv.LINES / f"{n:02d}.wav", y, sr)
        row["speed_orig"], row["speed"], row["tts_end"] = base, sp, end
        print(f"=> linha {n}: vel {sp:.2f}, fim '{end}', nota {s:.2f}\n", flush=True)
    (gv.OUT / "lines.json").write_text(json.dumps(meta, indent=1))
    gv.assemble()


if __name__ == "__main__":
    main([int(a) for a in sys.argv[1:]])
