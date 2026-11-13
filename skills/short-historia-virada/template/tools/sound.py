"""Som do filme, todo sintetizado (licença nossa): efeitos nos eventos do story.js,
ambiente por cenário, trilha pentatônica com seções presas às falas, ducking sob a voz.
Uso: python3 tools/sound.py   ->  out/audio/{sfx,amb,music,voice,mix}.wav
"""
import json
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'out' / 'audio'; OUT.mkdir(parents=True, exist_ok=True)
SR = 48000
D = json.load(open(ROOT / 'out' / 'events.json'))
TL = json.load(open(ROOT / 'film' / 'data' / 'timeline.json'))
END = D['END']
N = int(END * SR) + SR // 2
rng = np.random.default_rng(7)

LINE = {i + 1: (l['t0'], l['t1']) for i, l in enumerate(TL['lines'])}
def word(line, w, n=1):
    k = 0
    for x in TL['words']:
        if x['line'] == line and x['w'].strip('",.!?').lower() == w.lower():
            k += 1
            if k == n: return x['s']
    raise KeyError((line, w))

# ---------------------------------------------------------------- utilidades
def t_(d): return np.arange(int(d * SR)) / SR
def noise(d): return rng.standard_normal(int(d * SR))
def bp(x, lo, hi, o=2): return signal.sosfilt(signal.butter(o, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, o=2): return signal.sosfilt(signal.butter(o, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, o=2): return signal.sosfilt(signal.butter(o, f, 'highpass', fs=SR, output='sos'), x)
def env(d, a, r, shape=1.0):
    t = t_(d); e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / max(r, 1e-4))
    return e ** shape
def db(x): return 10 ** (x / 20)
def norm(x, peak=1.0): return x / (np.abs(x).max() + 1e-9) * peak
def put(buf, x, t, g=0.0):
    i = int(t * SR)
    if i < 0: x = x[-i:]; i = 0
    j = min(len(buf), i + len(x))
    if j > i: buf[i:j] += x[: j - i] * db(g)
def sweep_noise(d, f0, f1, q=3.0):
    """ruído com filtro passa-banda varrendo f0->f1 (em blocos)"""
    x = noise(d); y = np.zeros_like(x); B = 512
    for k in range(0, len(x), B):
        f = f0 * (f1 / f0) ** (k / len(x))
        lo, hi = f / (1 + 1 / q), min(f * (1 + 1 / q), SR / 2 - 100)
        y[k:k + B] = signal.sosfilt(signal.butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x[max(0, k - 2048):k + B])[-len(x[k:k + B]):]
    return y
def reverb(x, d=1.2, mix=0.25):
    ir = noise(d) * np.exp(-t_(d) * 6.0 / d); ir = lp(ir, 5000)
    w = signal.fftconvolve(x, ir)[: len(x)]
    return x + norm(w, np.abs(x).max()) * mix
def pluck(f, d=1.2, bright=0.6):
    """Karplus-Strong com leve queda de afinação no ataque (cara de guzheng)"""
    n = int(d * SR); p = max(2, int(SR / f)); buf = rng.uniform(-1, 1, p) * 0.8
    buf = lp(buf, 1500 + 6000 * bright) if p > 20 else buf
    y = np.zeros(n); dec = 0.996 if f < 300 else 0.994
    for i in range(n):
        y[i] = buf[i % p]
        buf[i % p] = dec * 0.5 * (buf[i % p] + buf[(i + 1) % p])
    bend = 1 + 0.012 * np.exp(-t_(d) * 30)
    idx = np.clip(np.cumsum(bend), 0, n - 1)
    return np.interp(idx, np.arange(n), y) * env(d, 0.002, d * 0.5)

# ---------------------------------------------------------------- banco de efeitos
def s_whoosh(big=False):
    d = 0.85 if big else 0.5
    x = sweep_noise(d, 300 if big else 700, 2200 if big else 3500, 2.0)
    e = np.sin(np.pi * np.clip(t_(d) / d, 0, 1)) ** 2
    if big: x = x + lp(noise(d), 180) * 0.6
    return norm(x * e, 0.5 if big else 0.35)
def boom(d=1.6, f0=110, f1=38, click=0.5):
    t = t_(d); ph = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 18)) / SR
    x = np.sin(ph) * np.exp(-t * 3.2) + lp(noise(d), 900) * np.exp(-t * 30) * click
    return norm(x)
def s_gate():
    x = boom(1.2, 140, 45, 0.9) * 0.9
    clack = bp(noise(0.08), 900, 3000) * env(0.08, 0.001, 0.02); x[:len(clack)] += norm(clack, 0.6)
    return norm(reverb(x, 1.4, 0.35), 0.9)
def s_pop():
    t = t_(0.09); f = 900 * np.exp(-t * 18) + 250
    return norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * env(0.09, 0.002, 0.03), 0.5)
def s_ding():
    d = 2.2; t = t_(d); f = 1320
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in [(1, 1, 2.2), (2.76, 0.5, 4), (5.4, 0.25, 7), (8.9, 0.1, 11)])
    return norm(reverb(x * env(d, 0.001, 9), 1.5, 0.2), 0.55)
def s_cheer():
    d = 1.6; x = np.zeros(int(d * SR))
    for _ in range(40):  # muitas vozes: ruído com formantes, cada uma com sua janela
        st, ln = rng.uniform(0, 0.5), rng.uniform(0.4, 1.1); f = rng.uniform(350, 900)
        v = bp(noise(ln), f, f * 2.6) * np.sin(np.pi * t_(ln) / ln) ** 0.7 * (1 + 0.4 * np.sin(2 * np.pi * rng.uniform(4, 8) * t_(ln)))
        put(x, v, st)
    return norm(x * env(d, 0.12, 0.7), 0.5)
def hoof():
    return bp(noise(0.05), 250, 1400) * env(0.05, 0.001, 0.012) + np.sin(2 * np.pi * 180 * t_(0.05)) * env(0.05, 0.001, 0.02) * 0.6
def s_gallop(d=2.4, horses=6):
    x = np.zeros(int(d * SR))
    for h in range(horses):
        off = rng.uniform(0, 0.36); per = 0.36 * rng.uniform(0.96, 1.04)
        k = 0
        while off + k * per < d - 0.1:
            for j, dt in enumerate([0, 0.075, 0.15]):
                put(x, hoof() * rng.uniform(0.5, 1), off + k * per + dt + rng.normal(0, 0.006))
            k += 1
    return norm(lp(x, 4000) * env(d, 0.3, d * 0.5), 0.55)
def s_trombone():
    x = []
    for i, (f, d) in enumerate([(233, 0.32), (220, 0.32), (208, 0.32), (196, 1.1)]):
        t = t_(d); vib = 1 + (0.03 * np.sin(2 * np.pi * 6 * t) if i == 3 else 0)
        saw = signal.sawtooth(2 * np.pi * np.cumsum(f * vib) / SR)
        x.append(lp(saw, 1400) * env(d, 0.03, d * 0.6, 0.6))
    return norm(np.concatenate(x), 0.4)
def s_rip():
    d = 0.7; x = hp(noise(d), 1500) * (rng.random(int(d * SR)) < 0.08) * 3 + bp(noise(d), 600, 3000) * 0.5
    return norm(x * env(d, 0.05, 0.25), 0.4)
def s_brush():
    d = 0.5; return norm(bp(noise(d), 2000, 7000) * np.sin(np.pi * t_(d) / d) ** 2, 0.18)
def s_reveal():
    d = 1.8; t = t_(d)
    sh = sum(np.sin(2 * np.pi * f * t * (1 + 0.15 * t / d)) for f in [880, 1320, 1760]) * (t / d) ** 2
    return norm(boom(d, 90, 40, 0.2) * 0.8 + norm(sh, 0.3) * np.exp(-np.maximum(0, t - d + 0.3) * 8), 0.6)
def s_torch():
    d = 1.4; t = t_(d)
    w = sweep_noise(0.5, 400, 2500, 1.5) * np.sin(np.pi * t_(0.5) / 0.5)
    cr = hp(noise(d), 2000) * (rng.random(len(t)) < 0.01) * 4 * np.exp(-t * 2)
    x = cr; x[:len(w)] += norm(w, 0.8)
    return norm(x, 0.6)
def s_freeze():
    x = boom(2.2, 70, 32, 0.3) * 0.9
    x += norm(hp(noise(2.2), 3000) * np.exp(-t_(2.2) * 5), 0.25)
    return norm(reverb(x, 2.0, 0.35), 0.85)
def s_ratchet():
    d = 0.6; x = np.zeros(int(d * SR))
    for k in range(9): put(x, bp(noise(0.02), 1500, 5000) * env(0.02, 0.0005, 0.004), k * 0.06)
    return norm(x, 0.35)
def s_volley(d=2.2):
    x = np.zeros(int(d * SR))
    for _ in range(36):  # assobios de flecha: arcos de altura de varredura curta
        st = rng.uniform(0, 1.1); ln = rng.uniform(0.6, 1.0)
        a = sweep_noise(ln, rng.uniform(3500, 5000), rng.uniform(1500, 2400), 8)
        put(x, a * np.sin(np.pi * t_(ln) / ln) ** 2 * rng.uniform(0.3, 1), st)
    for _ in range(14):  # impactos na madeira e no chão, chegando ~1.3-2.0 s
        put(x, norm(bp(noise(0.06), 300, 1800) * env(0.06, 0.001, 0.015), 0.6), rng.uniform(1.35, 1.95))
    return norm(x, 0.6)
def s_impact():
    d = 3.0; x = boom(d, 120, 30, 1.0)
    x += norm(hp(noise(d), 1200) * np.exp(-t_(d) * 1.6), 0.45)
    return norm(reverb(x, 2.5, 0.4), 0.95)
def s_cut(soft=False):
    return norm(boom(0.25, 90, 50, 0.1), 0.18 if soft else 0.3)
def s_sting():  # risada do zombador: três notas cômicas descendo
    x = np.zeros(int(0.7 * SR))
    for k, f in enumerate([587, 494, 392]): put(x, pluck(f, 0.4, 0.9), k * 0.11)
    return norm(x, 0.3)

BANK = {
    'whoosh': lambda: s_whoosh(False), 'whoosh_big': lambda: s_whoosh(True), 'cut': s_cut, 'cut_soft': lambda: s_cut(True),
    'laugh_evil': s_sting, 'gate_slam': s_gate, 'pop': s_pop, 'crowd_cheer': s_cheer, 'gallop': s_gallop,
    'sad_trombone': s_trombone, 'bark_rip': s_rip, 'brush': s_brush, 'reveal': s_reveal, 'ding': s_ding,
    'torch_ignite': s_torch, 'freeze_hit': s_freeze, 'crossbow_ready': s_ratchet, 'arrows_volley': s_volley, 'impact_big': s_impact,
}
# deslocamento: quanto antes do evento o som começa (whoosh tem pico no meio da viagem)
LEAD = {'whoosh': 0.05, 'whoosh_big': 0.1, 'gallop': 0.2}

sfx = np.zeros(N); sfx_bed = np.zeros(N)  # acentos ficam por cima; transições abaixam sob a voz
ACCENT = {'gate_slam', 'ding', 'freeze_hit', 'impact_big', 'torch_ignite', 'pop', 'arrows_volley'}
for e in D['EV']:
    x = BANK[e['name']]()  # cada ocorrência é uma variação nova (ruído diferente)
    put(sfx if e['name'] in ACCENT else sfx_bed, x, e['t'] - LEAD.get(e['name'], 0), e.get('gain', 0) - 6)

# ---------------------------------------------------------------- ambientes
amb = np.zeros(N)
def seg(a, b, x, g):
    d = b - a; n = int(d * SR); y = x(d)[:n]
    f = min(0.12, d / 4); e = np.minimum(1, np.minimum(t_(d)[:n] / f, (d - t_(d)[:n]) / f))
    put(amb, y * e, a, g)
def crickets(d):
    t = t_(d); x = np.zeros(len(t))
    for f, r in [(4400, 2.1), (4900, 2.7), (4150, 3.3)]:
        gate = (np.sin(2 * np.pi * r * t + rng.uniform(0, 6)) > 0.55) * (np.sin(2 * np.pi * 38 * t) > 0)
        x += np.sin(2 * np.pi * f * t) * lp(gate.astype(float), 300)
    return norm(x, 0.08) + norm(lp(noise(d), 300), 0.05)
def wind(d):
    t = t_(d); m = 0.6 + 0.4 * np.sin(2 * np.pi * 0.17 * t + 1) * np.sin(2 * np.pi * 0.05 * t)
    return norm(bp(noise(d), 150, 900) * m, 0.12)
def crackle(d):
    x = hp(noise(d), 1500) * (rng.random(int(d * SR)) < 0.0025) * 6
    x = lp(x, 7000) + norm(lp(noise(d), 200), 0.06)
    return norm(x, 0.22)
def room(d):
    babble = sum(bp(noise(d), f, f * 2.2) * (1 + np.sin(2 * np.pi * rng.uniform(2, 5) * t_(d))) for f in [300, 500, 800])
    x = norm(babble, 0.06) + norm(lp(noise(d), 150), 0.04)
    for k in range(3): put(x, s_ding()[: SR // 2] * 0.25, rng.uniform(0.3, d - 0.6))  # talheres
    return x
L = LINE
cuts = [0, D['holds'][2]['t0']]  # pátio começa no 1º corte
night_spans = [(0, 3.93), (22.0, 23.95), (40.83, 43.57), (47.27, END)]
for a, b in night_spans: seg(a, b, crickets, -6)
for a, b in [(0, 3.93), (22.0, 23.95), (40.83, 43.57), (47.27, 48.13)]: seg(a, b, crackle, -4)
seg(3.93, 8.4, wind, -10)
for a, b in [(8.4, 22.0), (23.95, 40.83)]: seg(a, b, wind, -6)
seg(43.57, 47.27, room, -2)
seg(56.95, END, crackle, -6)  # a tocha

# ---------------------------------------------------------------- trilha
BPM = 100; BEAT = 60 / BPM
music = np.zeros(N)
SCALE = [146.83, 174.61, 196.0, 220.0, 261.63]  # ré menor pentatônica
def note(deg, octv=0):
    return SCALE[deg % 5] * 2 ** (deg // 5 + octv)
def taiko(g=0, d=0.5):
    return boom(d, 150, 55, 0.4) * db(g)
def shaker():
    return hp(noise(0.05), 5000) * env(0.05, 0.004, 0.015) * 0.25
def pad(d, freqs, g=0):
    t = t_(d); x = sum(signal.sawtooth(2 * np.pi * f * (1 + dt) * t) for f in freqs for dt in (-0.004, 0.004))
    return lp(x, 900) * np.minimum(1, t / 0.8) * np.minimum(1, (d - t) / 0.5) * db(g) * 0.08
OST = [0, 2, 4, 2, 5, 4, 2, 1]  # ostinato
def groove(a, b, drums=1.0, plucks=1.0, shake=1.0, octv=0, dens=1):
    k0 = int(np.ceil(a / (BEAT / 2))); k1 = int(b / (BEAT / 2))
    for k in range(k0, k1):
        t = k * BEAT / 2; beat = k % 8
        if drums and beat in (0, 4): put(music, taiko(), t, -4 + 20 * np.log10(drums))
        if drums and dens > 1 and beat in (3, 7): put(music, taiko(d=0.3), t, -10)
        if shake and k % 1 == 0: put(music, shaker(), t, -8 + (0 if k % 2 else -4))
        if plucks and (k % 2 == 0 or dens > 1): put(music, pluck(note(OST[k % 8], octv), 0.7), t, -8 + 20 * np.log10(plucks))
LE = lambda n: L[n][1]
groove(0.0, 3.9, drums=1, plucks=0.8, shake=0.6)
for k in range(int(3.95 / BEAT * 2), int(8.3 / BEAT * 2), 2): put(music, pluck(note([4, 2, 1, 0][(k // 2) % 4], 1), 1.4, 0.4), k * BEAT / 2, -10)
put(music, pad(4.4, [146.83, 174.61, 220.0]), 3.95, -2)
groove(8.35, L[5][0] - 0.05, drums=1, plucks=1, shake=1)
for k, f in enumerate([5, 4, 5, 4, 2]):  # zombaria: pizzicato cômico
    put(music, pluck(note(f, 1), 0.3, 1.0), L[5][0] + 0.1 + k * BEAT / 2, -10)
put(music, pad(2.3, [196.0, 246.94, 293.66]), L[6][0], -4)  # "Fewer tomorrow" — acorde suspenso
groove(L[7][0], L[10][0], drums=1, plucks=1, shake=1, dens=2)
groove(L[10][0], L[11][0] - 0.1, drums=1.2, plucks=1, shake=1, dens=2, octv=1)
put(music, pad(L[14][0] - L[11][0], [146.83, 220.0, 293.66]), L[11][0], -2)  # "You see": só pad + notas soltas
for k, tt in enumerate(np.arange(L[11][0] + 0.4, L[14][0] - 0.3, BEAT * 2)):
    put(music, pluck(note([0, 2, 4, 3][k % 4], 1), 1.6, 0.3), tt, -12)
# desfecho: drone + coração que acelera até o "die"
tdie = word(15, 'die')
put(music, pad(tdie - L[14][0], [73.42, 110.0, 146.83], 2), L[14][0], 0)
tt = L[14][0]; per = 0.8
while tt < tdie - 0.2:
    put(music, taiko(-6, 0.25), tt); put(music, taiko(-10, 0.25), tt + 0.16)
    tt += per; per = max(0.42, per * 0.94)
# silêncio no "die" (só o freeze_hit) e então a rolagem para o disparo
tshoot = word(16, 'shoot'); tsig = [e['t'] for e in D['EV'] if e['name'] == 'impact_big'][0]
put(music, pad(tsig - tdie - 0.5, [73.42, 77.78], 0), tdie + 0.5, -4)  # semitom: tensão
tt = tshoot; per = 0.3
while tt < tsig - 0.05:
    put(music, taiko(-12 + 8 * (tt - tshoot) / (tsig - tshoot), 0.2), tt); tt += per; per = max(0.07, per * 0.9)
put(music, pad(END - tsig, [73.42, 110.0, 146.83, 220.0], 4), tsig, 0)
music = lp(music, 9000)

# ---------------------------------------------------------------- voz + ducking
v, vsr = sf.read(ROOT / 'voice' / 'voice.wav')
if v.ndim > 1: v = v.mean(1)
v = signal.resample_poly(v, SR, vsr)
voice = np.zeros(N); voice[: len(v)] = v[:N]
rms = np.sqrt(lp(voice ** 2, 30) .clip(0))
lev = (rms > 0.01).astype(float)
# ataque 15 ms, soltura 300 ms
duck = np.zeros(N); a1, r1 = np.exp(-1 / (0.015 * SR)), np.exp(-1 / (0.3 * SR)); s = 0.0
for i in range(0, N, 48):  # blocos de 1 ms
    x = lev[i]; c = a1 ** 48 if x > s else r1 ** 48; s = x + (s - x) * c; duck[i:i + 48] = s
gduck = db(-9 * duck)

def rmsdb(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
vref = rmsdb(voice[np.abs(voice) > 0.003])
music *= db(vref - 4 - rmsdb(music[np.abs(music) > 1e-4]))
amb *= db(vref - 18 - rmsdb(amb[np.abs(amb) > 1e-4]))
k = db(vref - 9 - rmsdb((sfx + sfx_bed)[np.abs(sfx + sfx_bed) > 1e-3])); sfx *= k; sfx_bed *= k
sfx = sfx + sfx_bed * db(-8 * duck)
mix = voice + music * gduck + amb * (0.6 + 0.4 * (1 - duck)) + sfx
# fim: fade curto para o loop
f = int(0.25 * SR); end = int(END * SR); mix = mix[:end]; mix[-f:] *= np.linspace(1, 0, f) ** 2
for name, x in [('voice', voice), ('music', music * gduck), ('amb', amb), ('sfx', sfx), ('mix', mix)]:
    sf.write(OUT / f'{name}.wav', x[:end].astype(np.float32), SR, subtype='FLOAT')
print('ok', f'{END:.2f} s', 'pico mix', f'{20 * np.log10(np.abs(mix).max()):.1f} dBFS')
