"""Metas de cor num quadro por segundo, sem a faixa da legenda (y 1250-1440).
Uso: python3 tools/colorcheck.py pasta_de_pngs"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

def srgb_to_lab(rgb):
    c = rgb / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

rows = []
for f in sorted(Path(sys.argv[1]).glob('*.png')):
    a = np.asarray(Image.open(f).convert('RGB').resize((270, 480)), dtype=np.float64)
    a = np.concatenate([a[: int(1250 / 4)], a[int(1440 / 4):]], 0).reshape(-1, 3)
    lab = srgb_to_lab(a)
    L = lab[:, 0]
    p5, p95 = np.percentile(L, 5), np.percentile(L, 95)
    sh = lab[L <= np.percentile(L, 20)]; hi = lab[L >= np.percentile(L, 85)]
    mx, mn = a.max(1), a.min(1); sat = (mx - mn) / np.maximum(mx, 1)
    hue = np.zeros(len(a))
    r, g, b = a[:, 0], a[:, 1], a[:, 2]; d = np.maximum(mx - mn, 1e-6)
    hue = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = sat > 0.25
    blue = ((hue >= 190) & (hue < 300) & s).sum() / max(1, s.sum())
    rows.append((f.stem, L.mean(), p5, p95, sh[:, 1].mean(), sh[:, 2].mean(), hi[:, 1].mean(), blue))
A = np.array([r[1:] for r in rows])
names = ['L médio (43-57)', 'p5 escuros (5-18)', 'p95 claros (88-99)', 'sombra a (+7..+19)', 'sombra b (0..-19)', 'luz a (+3..+10)', 'azul/roxo (22-51%)']
lims = [(43, 57), (5, 18), (88, 99), (7, 19), (-19, 0), (3, 10), (0.22, 0.51)]
print(f"{len(rows)} quadros")
for i, n in enumerate(names):
    v = A[:, i].mean(); lo, hi_ = lims[i]
    print(f"{'OK ' if lo <= v <= hi_ else 'FORA'} {n:22} média {v:7.2f}   min {A[:, i].min():7.2f} max {A[:, i].max():7.2f}")
print("\npiores quadros por L médio:")
for r in sorted(rows, key=lambda r: r[1])[:5]: print(f"  {r[0]}  L={r[1]:.1f} p5={r[2]:.1f} p95={r[3]:.1f}")
for r in sorted(rows, key=lambda r: -r[1])[:3]: print(f"  {r[0]}  L={r[1]:.1f} p5={r[2]:.1f} p95={r[3]:.1f}")
