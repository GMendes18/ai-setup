"""Periodicidade por frame (autocorrelação normalizada, 60-400 Hz).
Voz com tom repete a onda (~0.6-0.9); ar soprado/sussurro fica < 0.3.
Mais estável que o voicing do pyin no áudio do Kokoro."""
import numpy as np
import librosa


def frames(y, sr, hop=256, win=0.032):
    fl = int(win * sr)
    fr = librosa.util.frame(np.pad(y, (fl // 2, fl // 2)), frame_length=fl, hop_length=hop).T
    lo, hi = int(sr / 400), int(sr / 60)
    per = np.zeros(len(fr))
    for i, x in enumerate(fr):
        x = x - x.mean()
        e = float(np.dot(x, x))
        if e > 1e-6:
            per[i] = (np.correlate(x, x, "full")[fl - 1:][lo:hi + 1] / e).max()
    db = 20 * np.log10(np.sqrt((fr ** 2).mean(1)) + 1e-9)
    return per, db - db.max(), np.arange(len(fr)) * hop / sr


def word_voicing(per, db, ft, s, e):
    """Fração dos frames audíveis (> -35 dB) da palavra com periodicidade > 0.5."""
    m = (ft >= s) & (ft < e) & (db > -35)
    return float((per[m] > 0.5).mean()) if m.any() else 1.0
