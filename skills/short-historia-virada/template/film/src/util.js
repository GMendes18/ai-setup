// Utilidades puras: tudo determinístico, para que cada quadro seja função só de t.

export function rng(seed = 1) {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
export const invlerp = (a, b, x) => clamp((x - a) / (b - a));
export const smoothstep = (a, b, x) => { const k = invlerp(a, b, x); return k * k * (3 - 2 * k); };
export const smootherstep = (k) => { k = clamp(k); return k * k * k * (k * (k * 6 - 15) + 10); };
export const easeOutCubic = (k) => 1 - Math.pow(1 - clamp(k), 3);
export const easeInOut = (k) => { k = clamp(k); return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; };
// snap com pequeno overshoot (pose-to-pose)
export const backOut = (k, s = 1.9) => { k = clamp(k) - 1; return k * k * ((s + 1) * k + s) + 1; };

// 0..1 dentro de [a,b], 0 antes, 1 depois
export const win = (t, a, b) => invlerp(a, b, t);

// pulso 0→1→0 entre a e b com rampa r
export const pulse = (t, a, b, r = 0.2) => Math.min(invlerp(a, a + r, t), 1 - invlerp(b - r, b, t));

export function hex(c) {
  if (Array.isArray(c)) return c;
  const n = parseInt(c.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const css = (c, a = 1) => {
  const [r, g, b] = hex(c);
  return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
};
export const mixHex = (a, b, k) => lerp3(hex(a), hex(b), k);
