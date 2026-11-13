// Presets de céu + luz. Esquema de cada um: chave quente contra sombra fria.
import { hex, lerp, lerp3, clamp, smootherstep } from './util.js';

export const LOOKS = {
  day: {
    skyTop: '#2f5fc4', skyHorizon: '#ffc07e', skyBottom: '#8a7ac0',
    fog: '#f2c49c', fogDensity: 0.0021,
    sun: '#ffc27a', sunStrength: 2.7, sunElev: 13, sunAzim: 205,
    hemiSky: '#7a74e0', hemiGround: '#d89a68', hemiStrength: 1.15,
    ground: '#ffd890', exposure: 1.32, stars: 0, moon: 0, sunGlow: 1,
    cAmb: '#b8b0e8', cLit: '#ffe2b0', cShade: '#8c7cc8', cRim: '#ffd27a',
  },
  dawn: {
    skyTop: '#3448aa', skyHorizon: '#ff9a72', skyBottom: '#9a78b8',
    fog: '#e9a590', fogDensity: 0.0026,
    sun: '#ffb070', sunStrength: 2.5, sunElev: 7, sunAzim: 75,
    hemiSky: '#7c6ee0', hemiGround: '#d08a6a', hemiStrength: 1.1,
    ground: '#ffc890', exposure: 1.32, stars: 0.15, moon: 0, sunGlow: 1.3,
    cAmb: '#b4a2e0', cLit: '#ffcf98', cShade: '#8270c0', cRim: '#ffc060',
  },
  dusk: {
    skyTop: '#26308c', skyHorizon: '#ff8466', skyBottom: '#6c5aa8',
    fog: '#b8789c', fogDensity: 0.003,
    sun: '#ff9a62', sunStrength: 2.1, sunElev: 3.5, sunAzim: 60,
    hemiSky: '#6c5ad8', hemiGround: '#b87a70', hemiStrength: 1.05,
    ground: '#f0b088', exposure: 1.32, stars: 0.35, moon: 0.3, sunGlow: 1.4,
    cAmb: '#a490d8', cLit: '#ffb88a', cShade: '#6a5ab8', cRim: '#ff9a60',
  },
  night: {
    skyTop: '#081038', skyHorizon: '#24307a', skyBottom: '#141c50',
    fog: '#18225a', fogDensity: 0.0036,
    sun: '#8ea2ff', sunStrength: 1.5, sunElev: 38, sunAzim: -120,
    hemiSky: '#5a5ae0', hemiGround: '#283060', hemiStrength: 1.9,
    ground: '#9aa0d8', exposure: 1.32, stars: 1, moon: 1, sunGlow: 0,
    cAmb: '#7078d8', cLit: '#ffb070', cShade: '#3a3c98', cRim: '#7ab0ff',
  },
  canyonNight: { // noite no cânion: lua forte, para os cavaleiros lerem
    skyTop: '#0c1648', skyHorizon: '#34449a', skyBottom: '#1a2460',
    fog: '#22306e', fogDensity: 0.003,
    sun: '#9ab0ff', sunStrength: 2.6, sunElev: 62, sunAzim: 185,
    hemiSky: '#6a6af0', hemiGround: '#343c78', hemiStrength: 3.2,
    ground: '#b0b4e8', exposure: 1.32, stars: 1, moon: 1, sunGlow: 0,
    cAmb: '#8088e0', cLit: '#ffb070', cShade: '#4a4ca8', cRim: '#8ac0ff',
  },
  canyon: { // dia dourado, sol alto o bastante para entrar no desfiladeiro
    skyTop: '#2f5fc4', skyHorizon: '#ffb47a', skyBottom: '#8a7ac0',
    fog: '#e8a890', fogDensity: 0.0024,
    sun: '#ffc07a', sunStrength: 2.6, sunElev: 52, sunAzim: 172,
    hemiSky: '#7a74e0', hemiGround: '#d89a68', hemiStrength: 1.6,
    ground: '#ffd890', exposure: 1.32, stars: 0, moon: 0, sunGlow: 0.8,
    cAmb: '#b8b0e8', cLit: '#ffe0a8', cShade: '#8c7cc8', cRim: '#ffd27a',
  },
  interior: {
    skyTop: '#26308c', skyHorizon: '#ff8466', skyBottom: '#6c5aa8',
    fog: '#3a2c5a', fogDensity: 0.0,
    sun: '#ffd0a0', sunStrength: 0.0, sunElev: 40, sunAzim: 0,
    hemiSky: '#8a7ae0', hemiGround: '#a06a50', hemiStrength: 1.15,
    ground: '#ffffff', exposure: 1.25, stars: 0, moon: 0, sunGlow: 0,
    cAmb: '#a898e8', cLit: '#ffd6a0', cShade: '#6c5cc0', cRim: '#ffcc80',
  },
};

const COLOR_KEYS = ['skyTop', 'skyHorizon', 'skyBottom', 'fog', 'sun', 'hemiSky', 'hemiGround', 'ground', 'cAmb', 'cLit', 'cShade', 'cRim'];
const NUM_KEYS = ['fogDensity', 'sunStrength', 'sunElev', 'sunAzim', 'hemiStrength', 'exposure', 'stars', 'moon', 'sunGlow'];

export function mixLook(a, b, k) {
  const A = LOOKS[a], B = LOOKS[b], o = {};
  for (const c of COLOR_KEYS) o[c] = lerp3(hex(A[c]), hex(B[c]), k);
  for (const n of NUM_KEYS) o[n] = lerp(A[n], B[n], k);
  // azimute do sol pelo caminho curto
  return o;
}

/** keys: [[t, 'night'], [t2, 'dawn', blend]] — blend = segundos de transição que TERMINAM em t2 */
export function lookAt(keys, t) {
  let cur = keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [tk, name, blend = 0] = keys[i];
    if (t < tk - blend) break;
    if (t < tk) return mixLook(cur, name, smootherstep((t - (tk - blend)) / Math.max(blend, 1e-3)));
    cur = name;
  }
  return mixLook(cur, cur, 0);
}

// as cores dos presets são sRGB; o THREE trabalha em linear
export const toTHREE = (THREE, c, target = new THREE.Color()) => target.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
export { clamp };
