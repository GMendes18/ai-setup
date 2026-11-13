"""Gate de voz: mede um take antes de construir em cima dele.

1. faster-whisper SEM prompt -> tempos de cada palavra (voice/words.json)
2. compara com o roteiro (palavras faltando / trocadas por linha)
3. métricas: palavras/s falando, pausas, tom, ênfase, ar morto, sussurro

Uso: python3 tools/gate.py [voice/voice.wav]
"""
import difflib
import json
import re
import sys
from pathlib import Path

import librosa
import numpy as np
from faster_whisper import WhisperModel

sys.path.insert(0, str(Path(__file__).resolve().parent))
import periodicity as pz  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
HOP = 256


def norm(w):
    return re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'"))


def script_words():
    out = []
    for i, row in enumerate((ROOT / "script.txt").read_text().strip().split("\n"), 1):
        for w in re.findall(r"[A-Za-z0-9']+", row.split("|", 1)[1]):
            out.append((i, norm(w)))
    return out


def transcribe(path):
    model = WhisperModel("small.en", device="cpu", compute_type="int8")
    segs, _ = model.transcribe(str(path), word_timestamps=True, beam_size=5,
                               condition_on_previous_text=False, vad_filter=False)
    words = []
    for s in segs:
        for w in s.words:
            for piece in re.findall(r"[A-Za-z0-9']+", w.word.replace("’", "'")):
                words.append({"w": norm(piece), "raw": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3)})
    return words


def align(script, heard):
    """Liga cada palavra ouvida a uma palavra do roteiro (SequenceMatcher)."""
    a = [w for _, w in script]
    b = [h["w"] for h in heard]
    sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    issues = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                heard[j1 + k]["line"] = script[i1 + k][0]
                heard[j1 + k]["script"] = a[i1 + k]
        else:
            line = script[i1][0] if i1 < len(script) else script[-1][0]
            issues.append((line, tag, " ".join(a[i1:i2]), " ".join(b[j1:j2])))
    return issues


def main(path):
    path = Path(path)
    y, sr = librosa.load(path, sr=None, mono=True)
    dur = len(y) / sr
    print(f"take: {path}  {dur:.1f} s")

    heard = transcribe(path)
    script = script_words()
    issues = align(script, heard)
    (ROOT / "voice/words.json").write_text(json.dumps(heard, indent=0))
    print(f"\nroteiro {len(script)} palavras | whisper ouviu {len(heard)}")
    for line, tag, want, got in issues:
        print(f"  linha {line:2}: {tag:7} roteiro='{want}'  ouvido='{got}'")

    # --- pausas (silêncio a 40 dB abaixo do pico) ---
    iv = librosa.effects.split(y, top_db=40, hop_length=HOP)
    talk = sum(e - s for s, e in iv) / sr
    gaps = np.array([(iv[k + 1][0] - iv[k][1]) / sr for k in range(len(iv) - 1)])
    gaps = gaps[gaps > 0.08]
    wps = len(heard) / talk

    # --- tom (pyin) ---
    f0, voiced, _ = librosa.pyin(y, fmin=40, fmax=400, sr=sr, hop_length=HOP)  # 40: o fenrir range grave no fim das frases
    st = 12 * np.log2(np.where(voiced, f0, np.nan) / 100.0)
    v = np.isfinite(st)
    rng = np.percentile(st[v], 95) - np.percentile(st[v], 5)
    both = v[1:] & v[:-1]
    move = np.mean(np.abs(np.diff(st))[both]) * sr / HOP

    # --- ar morto: frames 50 dB abaixo do pico dentro de pausas > 0.3 s ---
    rms = librosa.feature.rms(y=y, hop_length=HOP)[0]
    db = 20 * np.log10(rms + 1e-9)
    db -= db.max()
    ft = librosa.frames_to_time(np.arange(len(db)), sr=sr, hop_length=HOP)
    dead = 0.0
    for k in range(len(iv) - 1):
        s, e = iv[k][1] / sr, iv[k + 1][0] / sr
        if e - s > 0.3:
            dead += np.sum((ft >= s) & (ft < e) & (db < -50)) * HOP / sr
    dead_pm = dead / dur * 60

    # --- ênfase: % das palavras altas no primeiro terço de cada linha ---
    stress_bad = []
    lines = sorted({h["line"] for h in heard if "line" in h})
    for ln in lines:
        ws = [h for h in heard if h.get("line") == ln]
        if len(ws) < 6:
            continue
        loud = []
        for h in ws:
            m = (ft >= h["s"]) & (ft < h["e"])
            loud.append(db[m].mean() if m.any() else -99)
        cut = np.percentile(loud, 67)
        top = [i for i, l in enumerate(loud) if l >= cut]
        first = sum(1 for i in top if ws[i]["s"] < ws[0]["s"] + (ws[-1]["e"] - ws[0]["s"]) / 3)
        frac = first / len(top)
        if frac >= 0.55:
            stress_bad.append((ln, frac))

    # --- sussurro: palavra com tom em < 20% dos frames ---
    # Periodicidade (autocorrelação) em vez do voicing do pyin: o pyin muda de
    # opinião com o tamanho da janela e do arquivo no áudio do Kokoro.
    per, pdb, pft = pz.frames(y, sr, hop=HOP)
    whisper = []
    for h in heard:
        if h["e"] - h["s"] < 0.15:
            continue
        fv = pz.word_voicing(per, pdb, pft, h["s"], h["e"])
        if fv < 0.20:
            whisper.append((h.get("line"), h["raw"], round(fv, 2)))

    def chk(ok):
        return "OK " if ok else "FALHA"

    print("\n=== GATE ===")
    print(f"{chk(3.5 <= wps <= 4.5)} palavras/s falando   {wps:.2f}   (3.5-4.5)")
    print(f"{chk(0.12 <= np.median(gaps) <= 0.25)} pausa mediana         {np.median(gaps):.2f} s (0.12-0.25)")
    print(f"{chk(gaps.max() <= 0.35)} pausa maior           {gaps.max():.2f} s (<=0.35, nenhuma >0.5: {int((gaps > 0.5).sum())})")
    print(f"{chk((dur - talk) / dur < 0.13)} pausas / duração      {100 * (dur - talk) / dur:.1f}% (<13%)")
    print(f"{chk(rng >= 12.5)} extensão de tom       {rng:.1f} st (>=12.5)")
    print(f"{chk(move >= 11)} movimento de tom      {move:.1f} st/s (>=11)")
    print(f"{chk(not stress_bad)} ênfase espalhada      linhas com >=55% no 1º terço: {[(l, round(f, 2)) for l, f in stress_bad]}")
    print(f"{chk(dead_pm <= 4)} ar morto              {dead_pm:.1f} s/min (natural 1-4, robô 9-13)")
    print(f"{chk(not whisper)} palavras sussurradas  {whisper}")
    print(f"{chk(55 <= dur <= 75)} duração               {dur:.1f} s (55-75)")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ROOT / "voice/voice.wav")
