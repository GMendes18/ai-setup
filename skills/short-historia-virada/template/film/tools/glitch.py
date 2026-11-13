"""Varredura: saltos de imagem fora dos cortes planejados, flicker de 1 quadro, quadros pretos."""
import subprocess, json, sys
import numpy as np
vid, evf = sys.argv[1], sys.argv[2]
w, h = 135, 240
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', vid, '-vf', f'scale={w}:{h}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
F = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3).astype(np.float32)
G = np.concatenate([F[:, :156], F[:, 180:]], 1)  # sem a faixa da legenda
d = np.abs(np.diff(G, axis=0)).mean(axis=(1, 2, 3)); med = np.median(d)
cuts = [e['t'] for e in json.load(open(evf))['EV'] if e['name'].startswith('cut')]
print(f'{len(F)} quadros, diferença mediana {med:.2f}')
bad = [(i + 1) / 30 for i in np.where(d > max(40, 8 * med))[0] if min(abs((i + 1) / 30 - c) for c in cuts) > 0.07]
print('saltos fora de corte:', [(round(t, 2), round(float(d[int(t * 30) - 1]), 1)) for t in bad])
fl = [i for i in range(1, len(G) - 1) if min(np.abs(G[i] - G[i - 1]).mean(), np.abs(G[i] - G[i + 1]).mean()) > 3 * med + 4 and np.abs(G[i - 1] - G[i + 1]).mean() < med + 2]
print('flicker de 1 quadro:', [round(i / 30, 2) for i in fl])
print('quadros quase pretos:', [round(i / 30, 2) for i in np.where(G.mean(axis=(1, 2, 3)) < 12)[0]])
