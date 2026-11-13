"""Alinha o roteiro limpo às palavras do whisper -> film/data/timeline.json.

Cada palavra do roteiro recebe início/fim. Onde o whisper escreveu diferente
("ten thousand" -> "10 000"), os tempos são distribuídos dentro do trecho
trocado; o que sobrar é interpolado entre vizinhos.

Uso: python3 tools/align.py
"""
import difflib
import json
import re
from pathlib import Path

import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent


def norm(w):
    return re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'"))


def main():
    rows = [r.split("|", 1) for r in (ROOT / "script.txt").read_text().strip().split("\n")]
    script = []
    for ln, (beat, text) in enumerate(rows, 1):
        for tok in re.findall(r"[A-Za-z0-9'’]+[!?]?", text):
            script.append({"line": ln, "beat": beat, "text": tok, "w": norm(tok)})
    heard = json.loads((ROOT / "voice/words.json").read_text())
    sm = difflib.SequenceMatcher(a=[s["w"] for s in script], b=[h["w"] for h in heard], autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                script[i1 + k]["s"], script[i1 + k]["e"] = heard[j1 + k]["s"], heard[j1 + k]["e"]
        elif tag == "replace":  # espalha o trecho ouvido sobre as palavras do roteiro
            s0, e0 = heard[j1]["s"], heard[j2 - 1]["e"]
            n = i2 - i1
            for k in range(n):
                script[i1 + k]["s"] = round(s0 + (e0 - s0) * k / n, 3)
                script[i1 + k]["e"] = round(s0 + (e0 - s0) * (k + 1) / n, 3)
    # interpola o que ficou sem tempo
    for i, s in enumerate(script):
        if "s" not in s:
            prev = next((script[j]["e"] for j in range(i - 1, -1, -1) if "e" in script[j]), 0.0)
            nxt = next((script[j]["s"] for j in range(i + 1, len(script)) if "s" in script[j]), prev + 0.3)
            s["s"], s["e"] = prev, max(prev + 0.05, nxt)
    y, sr = sf.read(ROOT / "voice/voice.wav")
    meta = json.loads((ROOT / "voice/lines.json").read_text())
    out = {
        "duration": round(len(y) / sr, 3),
        "words": script,
        "lines": [{k: r[k] for k in ("line", "beat", "t0", "t1")} for r in meta["lines"]],
    }
    dst = ROOT / "film/data/timeline.json"
    dst.write_text(json.dumps(out, indent=0))
    missing = sum(1 for s in script if s.get("s") is None)
    print(f"{len(script)} palavras, {out['duration']} s, sem tempo: {missing} -> {dst}")


if __name__ == "__main__":
    main()
